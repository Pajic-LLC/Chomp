# Chomp 3.0 Beta 1 activation staging

This branch starts from editor Alpha 8. It does not publish a release or updater
entry. Every editor launch is gated by a native DADE temporary entitlement.
The key screen has no pajID or mobile-app dependency. The local beta identity
uses separate hardware-backed anchor, controller and device keys, so it is
not a portable permanent ownership identity. The main process handles the
activation network requests and only signed public credentials pass to the
native bridge. The code is not retained. No test-profile environment override.

Build native dade-beta from the reviewed DADE revision (currently
59c261a5fe0a5603c35a63591e3a06227eaf9760) for each shipping architecture. Stage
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
