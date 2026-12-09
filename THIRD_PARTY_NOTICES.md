# Third-party notices

Chomp is an independent application, not affiliated with Google or the Squoosh team.

Image codecs are distributed through jSquash (Apache-2.0), derived from GoogleChromeLabs/Squoosh (Apache-2.0), Copyright Google Inc. and respective contributors.

- https://github.com/GoogleChromeLabs/squoosh
- https://github.com/jamsinclair/jSquash

Bundled image codecs include MozJPEG, libwebp, OxiPNG, and libavif/libaom (AVIF). The corresponding licenses and libaom patent terms are included in `licenses/`. libavif also uses libsharpyuv from libwebp, covered by `licenses/webp.md`.

Electron and its Chromium/Node.js dependencies carry their own notices. Electron's LICENSE and LICENSES.chromium.html ship beside the packaged executable. Development dependencies and runtime dependencies retain their licenses in their respective packages.

## Standalone document conversion helper

The separate file-oriented document CLI uses MuPDF.js 1.28.6 and wghostscript 0.2.0, both under AGPL-3.0-or-later. See `document-runtime/SOURCE.md` and the notices shipped with the independent helper for source/build instructions and upstream licensing. Chomp does not import these libraries into its application process.

## Legacy Chomp source and editor alpha

The editor incorporates previously released Apache-2.0 Chomp source, including the original copyright attribution to jamsinclair and subsequent contributors. The complete historical license is reproduced in `licenses/legacy-chomp-apache-2.0.txt`. New Pajić LLC-owned proprietary changes are governed prospectively by the root `LICENSE`; existing license grants remain intact. Modified source files and their history must retain applicable attribution and modification notices.

Photoshop parsing uses ag-psd 34.2.4 (MIT), base64-js and pako; retain their license notices before distribution. The legacy AGPL PDF/EPS utility is a separately staged development runtime; do not distribute commercial packages until license review and corresponding-source obligations are resolved. FFmpeg is not bundled in the editor.
