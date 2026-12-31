#!/usr/bin/env bash
# Signs an APK with the RSA key (PEM text) in $SIGNING_KEY. Usage: sign.sh in.apk out.apk
# The certificate is built from the key alone, with fixed dates and number, so it is the same every time.
# Android accepts an update only when the certificate has not changed.
set -euo pipefail
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

printf '%s\n' "$SIGNING_KEY" | tr -d '\r' > "$work/key.pem"
openssl pkcs8 -topk8 -nocrypt -in "$work/key.pem" -outform DER -out "$work/key.pk8"
openssl req -new -key "$work/key.pem" -subj /CN=TrackDive -out "$work/request.pem"
touch "$work/index"
echo 01 > "$work/serial"
cat > "$work/ca.conf" <<CONF
[ca]
default_ca = main
[main]
database = $work/index
serial = $work/serial
new_certs_dir = $work
default_md = sha256
policy = names
[names]
commonName = supplied
CONF
openssl ca -config "$work/ca.conf" -selfsign -batch -notext -keyfile "$work/key.pem" -in "$work/request.pem" \
  -startdate 20260101000000Z -enddate 20560101000000Z -out "$work/cert.pem" 2> "$work/log" || { cat "$work/log"; exit 1; }
"${ANDROID_HOME:?}/build-tools/36.0.0/apksigner" sign --key "$work/key.pk8" --cert "$work/cert.pem" --v4-signing-enabled false --out "$2" "$1"
