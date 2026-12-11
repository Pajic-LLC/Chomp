# Third-party notices

Chomp is an independent application, not affiliated with Google or the Squoosh team.

Image codecs are distributed through jSquash (Apache-2.0), derived from GoogleChromeLabs/Squoosh (Apache-2.0), Copyright Google Inc. and respective contributors.

- https://github.com/GoogleChromeLabs/squoosh
- https://github.com/jamsinclair/jSquash

Bundled image codecs include MozJPEG, libwebp, OxiPNG, and libavif/libaom (AVIF). The corresponding licenses and libaom patent terms are included in `licenses/`. libavif also uses libsharpyuv from libwebp, covered by `licenses/webp.md`.

Electron and its Chromium/Node.js dependencies carry their own notices. Electron's LICENSE and LICENSES.chromium.html ship beside the packaged executable. Development dependencies and runtime dependencies retain their licenses in their respective packages.

## Historical document helper

MuPDF.js and Ghostscript WASM are no longer bundled or invoked by the editor. The historical standalone AGPL helper and its original licensing remain unchanged.

## Legacy Chomp source and editor alpha

The editor incorporates previously released Apache-2.0 Chomp source, including the original copyright attribution to jamsinclair and subsequent contributors. The complete historical license is reproduced in `licenses/legacy-chomp-apache-2.0.txt`. New Pajic LLC-owned proprietary changes are governed prospectively by the root `LICENSE`; existing license grants remain intact. Modified source files and their history must retain applicable attribution and modification notices.

Photoshop parsing uses ag-psd 34.2.4 (MIT), base64-js and pako; retain their license notices before distribution. The editor now uses its own limited document importer; complete licensing review remains a release gate. FFmpeg is not bundled in the editor.

## Neural relighting

Chomp uses Depth Anything V2 Small by Lihe Yang and contributors (Apache-2.0), the Apache-2.0 ONNX conversion from ONNX Community, and Microsoft ONNX Runtime (MIT). The Small model is selected deliberately; other model sizes have different licensing. The model's SHA-256 is pinned in electron/relight-model.cjs. Model and runtime notices accompany the staged resources. Inference is local and does not send artwork to a network service.

- https://huggingface.co/depth-anything/Depth-Anything-V2-Small
- https://huggingface.co/onnx-community/depth-anything-v2-small
- https://github.com/microsoft/onnxruntime
