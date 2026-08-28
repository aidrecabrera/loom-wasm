import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const outputDir = path.join(root, "release");
const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const provenance = JSON.parse(await readFile(path.join(root, ".build", "provenance.json"), "utf8"));
await mkdir(outputDir, { recursive: true });
const namespace = `https://spdx.org/spdxdocs/loom-wasm-${pkg.version}-${provenance.loomCommit}`;
const created = provenance.builtAt;
const document = {
  spdxVersion: "SPDX-2.3",
  dataLicense: "CC0-1.0",
  SPDXID: "SPDXRef-DOCUMENT",
  name: `loom-wasm-${pkg.version}`,
  documentNamespace: namespace,
  creationInfo: {
    created,
    creators: ["Tool: loom-wasm/scripts/sbom.mjs"],
  },
  packages: [
    {
      name: "loom-wasm",
      SPDXID: "SPDXRef-Package-loom-wasm",
      versionInfo: pkg.version,
      downloadLocation: "NOASSERTION",
      filesAnalyzed: false,
      licenseConcluded: "GPL-3.0-only",
      licenseDeclared: "GPL-3.0-only",
      copyrightText: "NOASSERTION",
    },
    {
      name: "LOOM",
      SPDXID: "SPDXRef-Package-LOOM",
      versionInfo: provenance.loomCommit,
      downloadLocation: provenance.loomRepository,
      filesAnalyzed: false,
      licenseConcluded: "GPL-3.0-only",
      licenseDeclared: "GPL-3.0-only",
      copyrightText: "NOASSERTION",
    },
    {
      name: "ad-freiburg/util",
      SPDXID: "SPDXRef-Package-util",
      versionInfo: provenance.utilCommit,
      downloadLocation: "https://github.com/ad-freiburg/util",
      filesAnalyzed: false,
      licenseConcluded: "NOASSERTION",
      licenseDeclared: "NOASSERTION",
      copyrightText: "NOASSERTION",
    },
    {
      name: "ad-freiburg/cppgtfs",
      SPDXID: "SPDXRef-Package-cppgtfs",
      versionInfo: provenance.cppgtfsCommit,
      downloadLocation: "https://github.com/ad-freiburg/cppgtfs.git",
      filesAnalyzed: false,
      licenseConcluded: "NOASSERTION",
      licenseDeclared: "NOASSERTION",
      copyrightText: "NOASSERTION",
    },
    {
      name: "Emscripten SDK",
      SPDXID: "SPDXRef-Package-emsdk",
      versionInfo: provenance.emscriptenVersion,
      downloadLocation: provenance.emscriptenImage,
      filesAnalyzed: false,
      licenseConcluded: "NOASSERTION",
      licenseDeclared: "NOASSERTION",
      copyrightText: "NOASSERTION",
    },
  ],
  relationships: [
    {
      spdxElementId: "SPDXRef-DOCUMENT",
      relationshipType: "DESCRIBES",
      relatedSpdxElement: "SPDXRef-Package-loom-wasm",
    },
    {
      spdxElementId: "SPDXRef-Package-loom-wasm",
      relationshipType: "CONTAINS",
      relatedSpdxElement: "SPDXRef-Package-LOOM",
    },
    {
      spdxElementId: "SPDXRef-Package-LOOM",
      relationshipType: "CONTAINS",
      relatedSpdxElement: "SPDXRef-Package-util",
    },
    {
      spdxElementId: "SPDXRef-Package-LOOM",
      relationshipType: "CONTAINS",
      relatedSpdxElement: "SPDXRef-Package-cppgtfs",
    },
    {
      spdxElementId: "SPDXRef-Package-emsdk",
      relationshipType: "BUILD_TOOL_OF",
      relatedSpdxElement: "SPDXRef-Package-loom-wasm",
    },
  ],
};
const output = path.join(outputDir, `loom-wasm-${pkg.version}.spdx.json`);
await writeFile(output, `${JSON.stringify(document, null, 2)}\n`);
console.log(output);
