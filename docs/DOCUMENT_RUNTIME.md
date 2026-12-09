# Chomp document import

The editor uses its own bounded PDF artwork parser in a disposable worker. No MuPDF or Ghostscript is packaged or invoked. Supported: classic and compressed cross-reference tables, compressed objects, Flate/PNG predictors, page hierarchy, simple filled and stroked paths. Unsupported PDF features are explicitly rejected. PDF-compatible Illustrator files use the same parser; native AI and legacy EPS/PostScript require conversion in Chomp Convert. Full PDF/AI parity remains a release gate.
