#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:?Set ANDROID_HOME}"
export PATH="$sdk/build-tools/35.0.0:$PATH"
jarfile="$sdk/platforms/android-35/android.jar"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp"/{classes,dex,res/drawable-nodpi}
node scripts/build.mjs
# Reject missing base or responsive styles before packaging the pilot.
for selector in ':root' '.shell' '.grid' '.tabs' '[hidden]' '@media' '#wardChoices'; do
  grep -Fq "$selector" dist/styles.css || { echo "Missing CSS: $selector" >&2; exit 1; }
done
! grep -q '^undefined' dist/styles.css || exit 1
cp dist/icons/awari-512.png "$tmp/res/drawable-nodpi/awari.png"
aapt2 compile --dir "$tmp/res" -o "$tmp/res.zip"
aapt2 link -I "$jarfile" -A dist --manifest android/AndroidManifest.xml -o "$tmp/base.apk" "$tmp/res.zip"
javac --release 8 -classpath "$jarfile" -d "$tmp/classes" android/MainActivity.java
d8 --lib "$jarfile" --min-api 28 --output "$tmp/dex" "$tmp"/classes/pg/awari/voters/pilot/*.class
(cd "$tmp/dex"; zip -q "$tmp/base.apk" classes.dex)
zipalign -f 4 "$tmp/base.apk" "$tmp/aligned.apk"
export PILOT_PASS=$(openssl rand -hex 24)
keytool -genkeypair -keystore "$tmp/test.p12" -storepass:env PILOT_PASS -alias pilot -keyalg RSA -keysize 3072 -validity 365 -dname "CN=Awari Pilot"
apksigner sign --ks "$tmp/test.p12" --ks-pass env:PILOT_PASS --out AwariVoters.apk "$tmp/aligned.apk"
apksigner verify --verbose --print-certs AwariVoters.apk
aapt dump badging AwariVoters.apk > "$tmp/badging"
grep "launchable-activity: name='pg.awari.voters.pilot.MainActivity'" "$tmp/badging"
sha256sum AwariVoters.apk > AwariVoters.apk.sha256
