# Chomp platform distribution — approved direction, December 12, 2026

Owner direction: direct notarized macOS first, Microsoft Store MSIX first for Windows, Mac App Store later, native iPad App Store later. No Azure Artifact Signing subscription. Purchase a Windows direct-distribution certificate only when separately approved and affordable. No unsigned commercial website installers. Do not publish or accept payments before the appropriate platform gates pass.

## Product and ownership
One shared editor codebase. Website edition uses existing ID/Stripe/DADE and independent signed update manifests. Microsoft Store edition uses Store package signing and servicing, with our own secure commerce for this non-game app subject to certification. Store listing is free to install with clearly disclosed purchase required for editing; do not misrepresent availability. Mac App Store edition uses Apple purchase APIs and Store servicing; validate Apple transactions server-side, map verified purchase IDs to entitlements idempotently, support restore/refund/revocation and prevent duplicate purchase. Review eligibility of existing cross-platform entitlements under applicable Apple rules before shipping; do not assume external license unlock or checkout is permitted. Do not weaken device trust or duplicate permanent Deed ownership. Native iPad edition is later work.

## Windows MSIX workstream
- Reserve identity in Partner Center; use exact package identity/publisher values, not invented production values.
- Build an isolated MSIX packaging lane for x64 with actual native DADE helper and licensed assets. Validate restricted capabilities, file associations, packaged paths and writable application data.
- Store manages installation and updates; remove independent downloader/installer paths in the Store edition at both UI and IPC/backend boundaries. Maintain direct distribution behavior separately.
- Test packaged browser loopback OAuth, native license storage and device identity, offline leases, signed update migration, CXD association and files, existing unpackaged user migration and clean removal. Run Windows App Certification Kit and a private flight before public availability.
- Microsoft signs certified MSIX submissions; no third-party certificate purchase or subscription authorized for this workstream. Do not distribute development-signed or unsigned packages outside the Store.

## macOS workstream
- Developer Program enrollment is submitted and awaiting Apple. Direct edition requires Developer ID Application signing, hardened runtime, notarization, stapling and physical Gatekeeper test, including native helpers.
- App Store variant requires separate sandbox/entitlement review, StoreKit purchase/restore and receipt validation, security-scoped file access, and migration/activation QA. App Store handles updates. No independent update executable or unapproved outside purchase flow.
- Do not create a separate editor fork. Implement explicit immutable build-channel policy with regression tests; separate packaging and commerce adapters only.
- Later iPad version is separate native product work, not part of public beta.

## Release gates and sequencing
Keep the current feature-freeze release branch isolated. The existing commercial trust validator currently requires both macOS and Windows direct publisher pins: before a staggered release, redesign validation to use the actual target platform while requiring independently signed manifests for all direct commercial updates. Never satisfy validation with fake pins. Update tests for absence of required target pins, wrong platform, cross-channel installs, Store-managed update rejection, and valid single-platform direct release. No paid launch until its actual installer, purchase/activation, refund/recovery, physical QA, legal review and explicit sales approval pass. Website must not advertise unavailable platform downloads as available. Windows Store acceptance and Apple membership are external dependencies; no assumption of a December 13 signed launch.

## Official references (reviewed December 12)
- https://learn.microsoft.com/en-us/windows/apps/distribute-through-store/how-to-distribute-your-win32-app-through-microsoft-store
- https://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options
- https://learn.microsoft.com/en-us/windows/apps/publish/store-policies-and-code-of-conduct
- https://developer.apple.com/macos/distribution/
- https://developer.apple.com/app-store/review/guidelines/
