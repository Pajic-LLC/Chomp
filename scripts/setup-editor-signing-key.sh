#!/usr/bin/env bash
# Run on the release owner's Mac. No private key enters the checkout or CI.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
umask 077
keydir="$HOME/.chomp-release-signing"
if [[ -L "$keydir" ]]; then echo 'Refusing symlinked signing directory.' >&2; exit 1; fi
mkdir -p "$keydir"
chmod 700 "$keydir"
private="$keydir/editor-release-private.pem"
public="$keydir/editor-release-public.pem"
if [[ -e "$private" || -L "$private" ]]; then
  [[ -f "$private" && ! -L "$private" && -f "$public" && ! -L "$public" ]] || { echo 'Existing signing files require manual review.' >&2; exit 1; }
else
  [[ ! -e "$public" && ! -L "$public" ]] || { echo 'Existing public key requires manual review.' >&2; exit 1; }
  [[ -t 0 ]] || { echo 'Run interactively in Terminal.' >&2; exit 1; }
  read -r -s -p 'New private-key passphrase (at least 16 characters): ' first; printf '\n'
  read -r -s -p 'Confirm passphrase: ' second; printf '\n'
  [[ "$first" == "$second" && ${#first} -ge 16 ]] || { echo 'Passphrase mismatch or too short.' >&2; exit 1; }
  printf '%s' "$first" | node --input-type=module -e '
    import crypto from "node:crypto"; import fs from "node:fs";
    const [priv,pub]=process.argv.slice(1),passphrase=fs.readFileSync(0);
    try {
      const pair=crypto.generateKeyPairSync("ed25519",{privateKeyEncoding:{type:"pkcs8",format:"pem",cipher:"aes-256-cbc",passphrase},publicKeyEncoding:{type:"spki",format:"pem"}});
      fs.writeFileSync(priv,pair.privateKey,{mode:0o600,flag:"wx"});
      fs.writeFileSync(pub,pair.publicKey,{mode:0o600,flag:"wx"});
    } finally {passphrase.fill(0);}
  ' "$private" "$public"
  unset first second
fi
node scripts/pin-editor-update-key.mjs "$public" "$@"
echo "Encrypted private key: $private (keep offline; back up securely)."
echo "Public pin ready for review; no release or credentials were uploaded."
