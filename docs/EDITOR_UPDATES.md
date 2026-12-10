# Standalone editor updates

Non-Store builds query only the public Pajic-LLC/Chomp GitHub releases. Stable sees stable; Beta sees beta/RC/stable; Alpha sees all channels. Selection is semantic-version ordered, newer-only, exact platform and distribution, with size and SHA-256 checked against published assets. No legacy migration or converter discovery. Alpha installs migrate the old stub preference once. Store installs never perform external checks.

Installed macOS builds stage the verified ZIP, verify us.pajic.chomp identity, architecture and code signature, then replace with rollback backup. Non-writable locations require normal installation rather than elevation. Installed Windows NSIS launches its verified installer on explicit request. Portable/ZIP Windows builds save their matching verified artifact to Downloads; they are not silently converted to NSIS. Existing Alpha 1/2 users must install an updater-enabled release manually once. Current release assets already carry GitHub SHA-256 digests; a separate legacy update manifest is unnecessary for this service. This is a testing channel, not Developer ID notarization or Windows Authenticode assurance.

Before release: verify packaged macOS replacement and rollback on both architectures, Windows NSIS in-place update/restart and portable/ZIP behavior, Store isolation, dirty documents, channels and settings on real systems.

Starting with Alpha 3, the editor publishes only the Windows NSIS installer. Previous Windows portable and ZIP assets are historical distributions; users must install the current editor. macOS ZIPs remain required for the native updater. No converter distribution changes.
