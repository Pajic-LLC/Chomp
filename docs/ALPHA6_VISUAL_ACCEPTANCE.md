# Alpha 6 acceptance checklist — user screenshot regressions

This is cumulative, not a list of new requests. Alpha 5 remains the published baseline. PR #7 contains the corrective release candidate. Do not infer native visual quality from Chromium screenshots alone.

| Area | Required behavior before publication |
|---|---|
| Brand | Chomp teal for primary actions (Create, Export, Install etc.), not for neutral tool selection; Pajic LLC without diacritics. |
| Tool rail | Exactly one native glass surface; borderless tool glyphs; exactly one solid, neutral circular selection indicator; no glass circles inside glass rail. |
| Toolbar and bottom zoom | Single material per group, no nested bubbles, equal icon dimensions, stable title slot with no overlap, readable 100% and Full canvas; no unnecessary titlebar Settings or PXD shortcuts. |
| Layers | Layer properties live with Layers; full headings, selected layer is obvious, no unexplained single-letter disclosure labels, balance list/properties height, consistent compact action groups, no clipped Reset rotation and flips. |
| Inspector | Dedicated tools and adjustments; compact native sliders, full adjustment headings, evenly spaced controls; readable photo presets and background removal; no redundant glass on each grouped command. |
| Tabs | One distinct active capsule; inactive titles centered on shared strip; reserved close targets, horizontally scrollable and reorderable; hidden when one document; no conflict with title bar. |
| New Document | Full aspect-ratio preset previews, no circular native flattening, readable category and details, actual selected pop-up values, orientation shapes, visible teal Create action of normal width. |
| Settings | One coherent native glass sidebar over neutral sheet substrate, no document-image leakage or independent glass on every navigation row; consistent row density, text, full labels, selected states and native form controls. |
| Mac controls | Native AppKit sliders, switches, checks, popups and fields where appropriate; native control type must preserve semantics. Composite tiles, navigation rows, labeled disclosures, drag targets and custom artwork widgets retain their structure; no generic button flattening. |
| Dragging | No visible Mac grips; side panels remain movable, toolbar groups stationary, tabs reorder horizontally. |
| Updater | Non-Store update check and notification, persistent indicator, Alpha/Beta/Stable, verified install and restart with normal unsaved-work warning and cancel preserving download. Store untouched. |
| Platforms | Windows unaffected; no portable editor artifacts; older macOS/reduced transparency use readable fallback. |

Automated tests cover material role classification, actual packaged desktop geometry, selected tool state, preset structure, tab geometry, settings navigation and updater checks. Capture full OS window screenshots in both appearances at multiple window sizes and with bright/dark artwork, plus New Document and Settings. Review these manually because native overlays are not captured by Chromium screenshots. Do not mark visual acceptance complete until actual Mac screenshots and interaction are verified.
