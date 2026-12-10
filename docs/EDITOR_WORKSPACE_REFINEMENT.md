# Chomp 3 editor workspace visual gate

This change is isolated to the standalone editor. Native AppKit glass remains underneath the controls; the renderer applies a theme-specific bounded tint because DOM controls cannot participate in AppKit vibrancy. Native artwork transparency uses a theme-neutral sample, and appearance/checker changes invalidate its mirror. The Windows renderer uses opaque panel materials. Existing floating panel geometry and keyboard interactions are retained.

Before shipping, inspect the actual macOS 26 application with a blank document, dark and white photographs, and highly saturated artwork in both appearances. Check clear/tinted glass, Reduce Transparency, panel dragging/overlap, custom toolbars, high zoom, and canvas-only mode. Compare against Pixelmator at equivalent document size and zoom. The automated screenshots include blank and populated workspaces, not just canvas-only. Do not treat successful compilation as visual approval.

Known remaining work: AppKit artwork mirroring is still downsampled and rate-limited; complete native control integration, native material performance profiling, and hand-tuned adjustment controls require real macOS validation. No release publication is part of this change.

## Rulers

The measurement overlay uses a 20-point joined corner and tracks with theme-aware translucent material, tapered ends and three distinct label/tick weights. Tick marks outside the artwork remain visible but quieter; partially clipped labels are omitted. Theme changes redraw the canvas-rendered ticks. Verify rulers during panel movement, both themes, high zoom, fractional zoom and guide dragging. Pixelmator Pro 4.3 reference: https://support.apple.com/lt-lt/guide/pixelmator-pro/s783je260z13/4.3/mac/26 . Existing guide semantics and units remain unchanged.
