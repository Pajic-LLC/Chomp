# Native macOS control audit — Alpha 5 candidate

Scope: standalone editor at Alpha 4 plus the Alpha 5 redesign. Source inventory is based on actual static markup and createElement calls; dynamic controls are discovered at runtime, so counts are declarations rather than simultaneous screen elements.

| Surface | Inventory / native implementation |
|---|---|
| studio.js | 142 button declarations (+20 createElement sites), 34 range sliders, 31 selects, 30 numeric inputs, 17 checkboxes, 5 color inputs, 3 text and 1 search input, 2 textareas, 6 summaries, 1 progress |
| extras.js | 6 buttons (+2 dynamic sites), 5 selects, 2 sliders, 3 checkboxes, search, text, email, textarea; dynamic preferences |
| studio-new-dialog.js | 10 buttons (+2 dynamic), 2 selects, 3 numeric inputs, search, 2 text inputs, color |
| metadata-form.js | 4 buttons, 3 selects, 15 text inputs, textarea, summary |
| updates, About, project metadata, metadata editor | buttons, selects, progress, disclosure sections |
| layer/context menus, custom tools | dynamic buttons, native application menu already exists; custom rich/drag surfaces require separate interaction design |

Native conversion is runtime-discovered, Mac-only and uses public AppKit classes. Standard controls use NSButton (glass bezel and capsule/circle), NSSwitch, native checkbox/radio button types, NSPopUpButton, NSSegmentedControl for eligible text groups, NSTextField/NSSearchField, NSTextView in NSScrollView, NSColorWell, NSProgressIndicator, disclosure NSButton and existing NSSlider. Native color is teal where public APIs permit; some system controls retain user accent. Native side panel glass remains NSGlassEffectView. The document model and HTML keyboard/accessibility semantics remain shared with Windows.

Not yet a full AppKit rewrite: layer hierarchy/tree, draggable document tabs, custom context menus, tool flyouts with special interaction, specialized color/gradient/curve/canvas widgets, rich text on the artwork, file input trigger, and complex custom editors remain custom. Standard controls use DOM fallback when clipped/obscured, keyboard-focused editable fields, unsupported OS, reduced transparency or bridge failure. Numeric fields use native text editing but not a dedicated NSStepper yet. Native text entry and menu tracking, accessibility, custom interactions and actual glass appearance require real Mac validation. No claim of full conversion until tested.

References: Apple AppKit updates (https://developer.apple.com/documentation/updates/appkit), NSButton.BezelStyle.glass, NSControl.BorderShape, NSSegmentedControl. The Mac SDK bridge is compiled with Xcode 26. CI now signs only disposable PR fixture if necessary (ad hoc), preserving production updater integrity checks.
