# Alpha 7: menu and density corrections

Based on published Alpha 6. All previous fixes remain in the parent commit.

- Guide, layer and shape/selection tool menus now use Electron's actual macOS system Menu, including native submenus and checked items; fallback surfaces render a single translucent list rather than independent glass push buttons. Renderer descriptors are bounded and restricted to labels, state and local action IDs. Standard native form pop-ups remain AppKit.
- Guide here, center, thirds and quarters toggle checked coordinates on/off. Shared positions are geometrical, not independently owned by overlapping presets; removing quarters also removes their shared center. Other positions and the perpendicular axis remain untouched. Clear is disabled with no guides.
- Menu rows and draggable guide markers are not eligible for native generic push-button overlay. The application menu remains the system menu on Mac.
- Layer actions and six alignment commands use fixed-count, width-aware square icon grids; rotate/flip form a separate semantic row of three. Photo preset/reset controls fit one row. Section spacing is distinct from within-field spacing, and reset action no longer consumes the full width.
- Verify the actual OS menu appearance, checked state on reopen, native dismissal, layer submenus and pointer/keyboard selection on macOS 26, narrow/wide window sizes and both appearances. The CSS fallback is not claimed to be AppKit Liquid Glass. Tests verify descriptor safety, guide toggle math and packaged editor row geometry. Windows keeps its existing menu layout.
