# Chomp 3.0 Beta 1 activation staging

This branch starts from editor Alpha 8. It does not publish a release or updater
entry. Every editor launch is gated by a native DADE temporary entitlement.
The key screen has no pajID or mobile-app dependency. The local beta identity
uses separate hardware-backed anchor, controller and device keys, so it is
not a portable permanent ownership identity. The main process handles the
activation network requests and only signed public credentials pass to the
native bridge. The code is not retained. No test-profile environment override.

Build native dade-beta from the reviewed DADE revision (currently
4b5c9e7e7687331c415bb9a6ab58e526d3be3cb6) for each shipping architecture. Stage
build/deeds/dade-beta (or .exe on Windows) and build/deeds/config.json containing
issuer (32 hex characters from trusted issuer root), root (hex-encoded PEM
public root), endpoint (approved HTTPS issuer origin). Never include private
signing material. Packaging fails without those resources. Sign the app,
native helper and Windows installer; verify Mac entitlements/notarization.
Use test-only roots for internal staging and never distribute those builds.

The online renewal cadence is 24h; the native verifier checks the signed
expiry and OS credential-store high-water marks. Offline revocation is bounded
by the lease; do not advertise instant revocation. The current session allows
saving on expiry; full renderer read-only enforcement after expiry still needs
validation. The initial gate prevents editor loading without local verified access.

Outstanding: production issuance endpoint and credentials, pajID optional
activation/linking, independent security and license review, physical hardware
enrollment and expired/revoked/offline/update QA, recovery from hardware loss,
signed installer build, publishing and updater verification. The previous
alpha updater is unchanged and can still use its earlier alpha.

Invitation keys contain only 43 case-sensitive base64url characters (256 random bits). The service resolves the internal grant ID from the key hash and authenticated application asset, not from a product prefix. No additional app or account required.

Three activation routes: Sign in with ID uses the system browser and PKCE S256, exact registered redirect http://127.0.0.1:49231/id/callback, and ephemeral access token checked by the issuer; set id_client_id in the shipping configuration and matching DEEDS_ID_CLIENT_ID server-side. Activate with a deed imports a raw .ddc with supporting public credential files from its folder, or already installed credentials, and requires an authorized native device key. A public device request export is provided for interim manual owner authorization. Permanent local access has a separate profile and no online renewal. Invitation keys remain account-free. Paid checkout fulfillment, real ID client registration and Deeds wallet approval are not yet operational.

CI now also builds an isolated locked application fixture and verifies that all three routes and updates are reachable without loading the editor. It never publishes those binaries. The real package requires matching issuer pin/public root and registered ID client. Signing, hardware tests and production configuration are separate gates.

## ID branding

The activation screen uses the official blue third-party ID sign-in button styles and white logo from the ID website at leonpajicc/pjic revision 55d1c07164ca6389a8f1408046304564a917b3c9 (src/assets/id.css and src/assets/id-logo-white.svg). These resources are bundled locally for offline availability; the button retains the existing secure system-browser sign-in flow. Update the vendored assets from the upstream brand source when it changes.

## Signed beta candidate workflow

The manual workflow editor-beta-signed-candidates.yml requires a protected GitHub environment chomp-beta-production, production public configuration (DEEDS_PRODUCTION_CONFIG), a Windows signing credential (currently base64 PFX path; adapt to approved HSM/cloud signing if necessary), Developer ID certificate and notarization credentials. It fails if those prerequisites or native/app signatures are absent. It creates candidates, not a release. The physical test checklist must be completed before publication: invitation creation, offline restart and reinstall, expiry, renewal, revoked device, wrong product, copied credentials, ID sign-in on two devices and cap enforcement, permanent deed on a specifically authorized device, updater from prior alpha and saving during expiry. Confirm macOS hardware and Windows TPM availability. Never publish fixture roots, unsigned artifacts, or release from a failed check.

## Production public issuer configuration

The AWS issuer was provisioned by the operator in us-east-1, with health reported available. The independently checked public P-256 root and its issuer pin are committed in config/deeds-production.json; these are not secrets. Production packaging uses that reviewed file and rejects divergent overrides. The private admin token remains outside Git. Health alone does not establish successful redemption or ID activation. Real signed activation, Cloudflare integration, database migrations and physical-device testing remain required.

## Local private Mac evaluation

The operator can run `bash scripts/build-private-mac-beta.sh` on their Mac with Node 24+, Rust and Xcode 26 SDK. It builds a local ad-hoc signed application using the reviewed live issuer pin; it neither publishes nor installs over an existing application. The app uses the existing Chomp Editor 3 user-data directory. Close other Chomp instances and back up existing work before launching. Developer ID notarization and real hardware tests remain release gates. This script does not disable Gatekeeper or create a shipping artifact.

## Private evaluation candidate release

The editor-beta-evaluation.yml workflow builds the production-pinned installers for all three supported platforms and checks the locked UI. It stages short-retention Actions artifacts and a GitHub draft prerelease for owner evaluation, never a public release or updater entry. The Mac candidates are ad hoc signed (not notarized), and the Windows candidate is unsigned. These are not commercial distribution packages. The separate signed-candidate workflow and physical hardware validation remain release gates.

## Beta 2 Mac activation repair

Beta 1 ad hoc signing is incompatible with the restricted data-protection Keychain enrollment path on some Macs. Beta 2 uses a separate native CryptoKit Secure Enclave helper and locally stores only the encrypted device-bound representation; no software-key fallback. Existing locator formats remain supported. The OS protected-state checks remain in place. The activation window now uses the editor's actual app icon, neutral surfaces, system type and pill controls, retaining official ID branding. New diagnostics distinguish issuer rejection, network, hardware enrollment, protected state and local verification. A physical Mac must still validate enrollment, signing, renewal and restart before release.
