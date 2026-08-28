SHELL := /usr/bin/env bash
.DEFAULT_GOAL := build

.PHONY: build check unit test package-test benchmark demo view vite browser ci debug release-artifacts clean doctor

build: .build/complete

.build/complete: toolchain.lock build/compile.sh scripts/package.mjs src/index.mjs src/direct.mjs src/raw.mjs src/runtime.mjs src/client.mjs src/worker-runtime.mjs src/options.mjs src/errors.mjs src/constants.mjs src/index.d.ts $(wildcard build/patches/*.patch) test/differential-build.mjs test/native-sanitize.sh
	@./build/compile.sh
	@touch .build/complete

check:
	@node scripts/check-repo.mjs

unit:
	@node --test test/unit/*.test.mjs

test: build
	@rm -rf test-output
	@node test/aio.mjs

package-test: build
	@node test/package-consumer.mjs

benchmark: build
	@node test/benchmark.mjs

demo: test
	@node scripts/demo-build.mjs

view: demo
	@node scripts/serve.mjs

vite: build
	@node test/vite-consumer.mjs

browser: demo
	@./scripts/browser-test.sh

ci:
	@$(MAKE) clean
	@$(MAKE) check unit
	@LOOM_REQUIRE_IMAGE_DIGEST=1 LOOM_SANITIZERS=1 $(MAKE) build
	@$(MAKE) test package-test benchmark demo

debug:
	@$(MAKE) clean
	@LOOM_ASSERTIONS=1 LOOM_SANITIZERS=1 $(MAKE) build
	@$(MAKE) test package-test benchmark demo

release-artifacts: test package-test demo
	@./scripts/release.sh

doctor:
	@command -v git >/dev/null && git --version
	@command -v node >/dev/null && node --version
	@command -v make >/dev/null && make --version | head -n 1
	@if command -v podman >/dev/null 2>&1; then podman --version; elif command -v docker >/dev/null 2>&1; then docker --version; else echo 'Docker or Podman is required' >&2; exit 1; fi

clean:
	@rm -rf .build package release site test-output
