# Notices

`loom-wasm` is an independent WebAssembly distribution of LOOM. It is not an official University of Freiburg project and is not endorsed by the University of Freiburg or the original LOOM authors.

LOOM is developed by the University of Freiburg, Chair of Algorithms and Data Structures, and is distributed under the GNU General Public License version 3. The exact upstream source revision used by each `loom-wasm` build is recorded in the package metadata and release provenance.

`loom-wasm` modifies the build of LOOM for WebAssembly. The release source bundle includes the exact upstream source tree, submodules and applied compatibility patches. The current compatibility changes are limited to WebAssembly module output, a single-threaded Emscripten link path and a C++ narrowing conversion required by current Clang.

This software is provided without warranty under the terms of the GNU General Public License version 3.
