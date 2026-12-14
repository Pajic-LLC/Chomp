# Chomp 3.0 public beta — release readiness

Target: December 13, 2026. Feature freeze; fixes, QA and commercial readiness only. Scope: Apple Silicon macOS and Windows x64; Chomp Convert unchanged.

Base: published Beta 9, 05a582a48c033bdde75d69cd33047db07a69559c. The [distribution run](https://github.com/Pajic-LLC/Chomp/actions/runs/48901764576) passed its unit, browser regression, native subject, relighting and installer gates, including the previously failing geometry UI regression. Browser inference is mocked; real-machine QA is still required.

## Required gates
- [x] Beta 9 candidate build and published prerelease verified.
- [x] Full browser regression passed on Beta 9 release commit; prior geometry capability failure fixed.
- [x] Nonpublishing stabilization preflight passed at `14473add048976f14024f84265b53064f41fd89a` ([run 48977871155](https://github.com/Pajic-LLC/Chomp/actions/runs/48977871155)): eight build/regression jobs successful; draft-release skipped as intended. This does not certify production signatures or physical-machine QA.
- [ ] Apple Developer ID signing credentials available; notarization and Gatekeeper verification on a clean Mac.
- [ ] Windows production signing credentials available; verify Authenticode for app, helper and installer on clean Windows.
- [ ] Signed artifacts generated on the same approved commit, hashes and license archive verified.
- [ ] Fresh installation, existing licensed-user update migration, offline restart, invalid/revoked license rejection, and activation recovery tested on both physical platforms.
- [ ] Save/reopen CXD, force quit recovery, export, paste, layers, live adjustments and relight on representative real artwork.
- [ ] Production $12.99 USD purchase (authorized real transaction), payment webhook signature and replay/idempotency handling, permanent entitlement issuance, account recovery, download and activation verified end-to-end.
- [ ] Refund/revocation, duplicate purchase prevention, tax handling, customer support, EULA/privacy/refund terms, stable 3.0 upgrade promise and real screenshots reviewed.
- [ ] Explicit go/no-go approval before enabling public sales.

## Release controls
The stabilization branch may run nonpublishing regression jobs. Signed candidates require deliberate promotion to `release-signing/3.0-public-beta` (or manual dispatch once available on the default branch) and the production environment; no automatic release or updater promotion. No signing keys or private license material in the repository. Do not replace published Beta 9 assets or reuse the same version for materially different installers; approve a new candidate version before official distribution. If any commercial gate remains unresolved, keep sales disabled.

Retail client candidate uses separate `deeds-account` profile, exact reviewed retail endpoint in packaged config, temporary native install/verify only, and explicit separate private beta sign-in. AWS CloudShell provisioning succeeded December 12; operator-supplied public.json matches the existing pinned root and issuer. The distinct retail endpoint is now pinned in config/deeds-production.json; packaging checks live mode, asset and issuer. Beta endpoint unchanged. Retail activation and commercial signing remain unverified. The current client requires renewed ID sign-in after lease expiration; no persistent bearer token. Physical tests and renewal UX remain gates.

Commercial candidates require reviewed independent Ed25519 update verification keys, Apple Team ID, Windows signer certificate pins, and a pinned retail issuer. `scripts/sign-editor-update.mjs` produces a per-asset detached signed manifest from final signed bytes using an independently held private key. The updater rejects missing/invalid commercial manifests and mismatched publishers. macOS candidate helper stages then waits for a readiness acknowledgment before retaining the new bundle, rolls back on failed startup; real signed cross-version swap, power-loss recovery and Windows installation rollback remain physical test gates. Do not populate trust pins with placeholder values.

Toolbar regression: test now waits for the ruler to match the board after the simulated platform/viewport change before recording its baseline, and asserts both board alignment and unchanged ruler position after each orientation switch. The original 2px tolerance is retained. Verify on real Mac as well.

DADE shipping provider backport 01e129f54f560093bb505c84dcddfafeb796d74c passed macOS/Windows/Python CI and is now pinned in both workflows. Stabilization branch now builds evaluation-only packaged installers (never publishes), to exercise the actual native gate and Mac swap. Paid account users can renew from About without closing editor; pre-expiry prompt requires user confirmation, and failed network renewal preserves still-valid local access. No bearer token stored. EULA aligns with proposed purchase terms; review before commercial distribution. A 24-hour lease requires explicit user renewal; automatic persistent refresh is deliberately not introduced.

## Staggered distribution decision — December 12
Direct macOS first after Apple approval; Windows Store MSIX first, separate workstream, no signing subscription. Direct Windows certificate deferred. Signed direct candidate workflow now defaults to macOS only, with explicit Windows/both choices for later direct distribution. Commercial manifest validation requires independent Ed25519 trust and the target platform's actual publisher pin, not unrelated platform credentials. Missing/invalid target trust still fails closed. Existing public sales and physical QA gates remain; no unsigned commercial release. Store adaptation and platform-specific public availability must be validated before any sales activation.

## Consolidated Beta 11 candidate — December 13

Combines the commercial readiness branch with Beta 10 editor fixes (tracing, vector display, recovery and updater status layout). Version 3.0.0-beta.11 is a nonpublishing candidate, not a released installer. Evaluation workflow builds and exercises the integrated tree without a draft or release publication job. Signing, notarization, trust pins, physical activation/update QA, authorized real payment/refund and terms approval remain required. Mac direct distribution is first; Windows Store remains a separate workstream.

## Hardened DADE beta integration — December 14
Pinned merged DADE revision `d1006611d9d9630fc39fd18050fb961ff43b543b`, Verify run 49242683797 and Security run 49242683694 (both passed). Native builds use the committed Cargo lockfile and stage source/lock/binary provenance. The native activation ABI, pinned production issuer, permanent and temporary ownership stores remain unchanged. No independent provider downloader, state reset, or legacy verifier fallback is introduced. Beta 11 and later require the existing independently signed application update contract. Older installed beta builds do not enforce the new signature floor themselves; the initial distribution must be independently signed and platform-authenticated. Empty publisher/key pins block signed promotion. Physical device migration, offline launch, lease expiry, signed cross-version update and notarization remain required before distribution.

### Local release trust provisioning
Run `bash scripts/setup-editor-signing-key.sh` on the release owner's Mac. It creates an encrypted Ed25519 key outside the checkout and writes only the public pin to `electron/editor-update-trust.json`. Review the diff; never upload the private key or passphrase. After Apple enrollment and Developer ID Application certificate issuance, run the same command with the actual 10-character Team ID as its argument. The existing key is reused. CI requires the actual pinned publisher on app and DADE helpers. Keep private-key signing on the release workstation using `scripts/sign-editor-update.mjs`; publish only independently signed, platform-verified artifacts after migration QA. This initial authenticated installation must be manually verified because Beta 10 does not have the new independent release key pinned.

### Licensed Beta 11 testing distribution — December 14
Owner explicitly approved the ordinary `beta` updater channel, not paid `public-beta`. For this testing prerelease only, retain the pre-existing GitHub release origin and SHA-256 updater contract and platform ad-hoc packaging, without claiming independent signatures or notarization. The earlier proposed beta.11 independent-signature floor is deferred; commercial/public-beta/RC/stable signature requirements remain unchanged. The dedicated release branch publishes only after all integrated validation jobs and artifact digest checks succeed. Native DADE verification and protected state remain unchanged. This is not DADE production certification; no commercial sales or physical migration approval is implied. Do not downgrade the hardened runtime.
