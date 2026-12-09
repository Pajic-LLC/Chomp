# Commercial readiness — Chomp editor

Target: one-time purchase, proprietary editor; Chomp Convert remains free/open source and is not relicensed by this repository.

## License boundary
- Root terms are prospective for Pajić LLC-owned new material only. Preserve Apache 2.0 grants already made, all required license texts, attribution and modification notices; review contributor rights and third-party code provenance before release.
- Public GitHub visibility is retained temporarily for authorized runner access; this is source-visible proprietary development, not secret source. Move future development to private infrastructure as soon as feasible. Existing forks and previously granted rights cannot be recalled.
- Final commercial EULA, purchase entitlement terms, contributor agreements, transitive dependency/asset and patent audit require review before sale.

## Document engine migration
Decision proposal: retain the editor's PDF and PDF-compatible AI import, and PDF-based native clipboard paste. Do not write a PDF interpreter or unrestricted PostScript interpreter from scratch. Prototype permissively licensed PDFium (BSD-style; audit selected build and bundled dependencies), or PDF.js (Apache-2.0; audit fonts and WASM dependencies) if it better fits the Electron pipeline. Implement a Chomp-owned mapping from document objects into editable raster/vector/text/gradient structures and CXD; compare rendered appearance and disclose unsupported constructs. Use the same backend for PDF paste and direct PDF/AI open. A PDF-compatible AI stream is not the full native Illustrator object graph.
- Legacy EPS/PostScript and non-PDF AI: keep supported in Convert; allow user-mediated import of the resulting SVG into Chomp while evaluating a permissive or commercial PostScript backend. No silent flattening.
- PSD/PSB ag-psd, PXD, SVG, CXD, image codecs and in-house tracing are separate and should not be removed.
- Current MuPDF.js/Ghostscript WASM helper remains in development packaging solely while migration is evaluated. Its AGPL obligations are unchanged. No commercial installer, release or public binary distribution until removal or a reviewed commercial agreement / compliant arrangement.
- Before commercial release verify packaged resources, dependency inventory and source provenance; check absence of unapproved copyleft document engines; test PDF/AI, clipboard vector paste, gradients, masks, text, artboards and raster fallback on Mac/Windows. Do not claim full native AI support from PDF parsing alone.

## Independent importer alpha
The editor now packages no MuPDF/Ghostscript runtime. Chomp's own bounded PDF parser supports classic cross-reference tables, unencrypted non-incremental pages, Flate streams, paths and basic fills/round-join strokes, transforms and page trees. Unsupported operators fail explicitly, including text, images, clipping, gradients, transparency, XRef streams and object streams; AI requires a compatible PDF stream. EPS stays in Convert. This is intentionally a limited first implementation, not a replacement of full former fidelity. Restore broader feature coverage before commercial release. Legacy AGPL source in history retains its license.
