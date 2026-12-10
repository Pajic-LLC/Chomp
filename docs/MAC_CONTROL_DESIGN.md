# macOS control design

Standalone Chomp uses a single macOS-scoped control stylesheet. The supplied Pixelmator references inform the compact pill tracks, vertical slider thumbs, switches, segmented selection and compact menus. Chomp retains its teal brand; Windows is unchanged.

Real DOM controls remain responsible for keyboard navigation, pointer input, form semantics and accessibility. The slider track derives its fill from the actual numeric range and refreshes after programmatic value changes, presets, undo, document switches, keyboard edits, and reset. Dynamically added controls are discovered without frame-by-frame polling. Settings switches remain distinct from ordinary checkbox and radio options. Reduced-motion and forced-colors preferences are supported. Native AppKit glass panel materials are separate from these HTML controls; the control shapes are not AppKit NSControl instances.

Reference: https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass

Native desktop acceptance: inspect dark/light modes, brush sliders, adjustment sliders, export quality, settings switches, pop-up menus and disabled/focused controls. Confirm thumb motion, value changes and reset behavior against the existing editor bindings.
