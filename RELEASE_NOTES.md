# Chomp 3.0 Beta 12

Licensed testing prerelease on the existing Beta channel. Chomp Convert is unchanged.

- Windows Setup: About is a discreet, accessible text link.
- macOS Select Subject: separate on-device people and general foreground recognition, fused with confidence-preserving edge refinement.
- Improved semantic mask cleanup removes low-confidence disconnected background haze and retains connected soft edges.
- Proprietary Chomp Subject v3 training, soft-alpha and individual-person benchmarking infrastructure is in development; no untrained proprietary weights are bundled. Windows continues to use the classical fallback unless an approved model is installed.
- Hardened DADE and existing native license enforcement retained.

Not the paid Public Beta or a commercial release. Apple Silicon macOS packages are ad hoc signed and not notarized; Windows x64 setup is not Authenticode signed. Physical platform and activation migration QA remain outstanding. Back up important documents before updating.
