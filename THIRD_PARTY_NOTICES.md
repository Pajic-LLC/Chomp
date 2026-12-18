# Chomp — Open-source and third-party notices

Chomp is distributed by Pajic LLC. The application includes independently licensed components. Their licenses apply to the corresponding materials and are not limited by the Chomp End User License Agreement.

## Apache-licensed components

Portions of the application are licensed under Apache License 2.0. Copyright 2023 jamsinclair and respective contributors. The applicable license and attribution are reproduced in `licenses/apache-component-notices.txt`. Copyright and attribution notices in covered source files remain in force.

Image codec bindings are distributed through jSquash (Apache-2.0), incorporating material from GoogleChromeLabs/Squoosh (Apache-2.0), Copyright Google Inc. and respective contributors. Chomp is not affiliated with Google or the Squoosh team.

- https://github.com/GoogleChromeLabs/squoosh
- https://github.com/jamsinclair/jSquash

## Image codecs

Bundled image codecs include MozJPEG, libwebp, OxiPNG, and libavif/libaom (AVIF). Their licenses and libaom patent terms are included in `licenses/`. libavif also uses libsharpyuv from libwebp, covered by the WebP license.

## Application runtime

Electron and its Chromium/Node.js dependencies carry their own notices. Electron's LICENSE and LICENSES.chromium.html ship beside the packaged executable. Dependencies retain their applicable licenses and notices.

## Photoshop document parsing

ag-psd 34.2.4 (MIT), base64-js and pako retain their respective licenses and copyright notices.

- https://github.com/Agamnentzar/ag-psd

## Neural relighting

Chomp uses Depth Anything V2 Small by Lihe Yang and contributors (Apache-2.0), the Apache-2.0 ONNX conversion from ONNX Community, and Microsoft ONNX Runtime (MIT). Model and runtime notices accompany the staged resources.

- https://huggingface.co/depth-anything/Depth-Anything-V2-Small
- https://huggingface.co/onnx-community/depth-anything-v2-small
- https://github.com/microsoft/onnxruntime

All trademarks and copyrights belong to their respective holders. Nothing in these notices alters the terms of an applicable component license.

## HEIC/HEIF import

The replaceable, unmodified libheif-js 1.23.7 ESM/WASM module uses libheif
and libde265. Its LGPL terms are in licenses/heif-decoder-LICENSE.txt.
The corresponding decoder, wrapper and upstream build recipe sources are in
licenses/heif-sources/. Their own license and copyright notices apply.
You may modify that library and reverse engineer for debugging such modifications.
The module can be rebuilt with the included upstream repositories and their
scripts/install.js and Emscripten build recipe; use the resulting
libheif-wasm/libheif-bundle.mjs as the standalone dist/assets/libheif-bundle-*.mjs
in a local unpacked editor. The proprietary editor license does not limit these rights.

- https://github.com/catdad-experiments/libheif-js/tree/58e826020e6d52021d9351427a4c037cbc554212
- https://github.com/catdad-experiments/libheif-emscripten/tree/v1.23.7
- https://github.com/strukturag/libheif/tree/12a259a5882dd99d45ec5fc77e296a3b620d1e2e
- https://github.com/strukturag/libde265/tree/v1.0.15
