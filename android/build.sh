#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sdk=${ANDROID_HOME:?Set ANDROID_HOME}
tools="$sdk/build-tools/35.0.0"
platform="$sdk/platforms/android-35/android.jar"
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
mkdir -p "$build"/{res/xml,res/values,classes,generated,dex} out
url=${PORTAL_URL:-https://localhost:8443/}
[[ "$url" =~ ^https://[a-zA-Z0-9.-]+(:[0-9]+)?/$ ]] || exit 2
printf '<resources><string name="portal_url">%s</string></resources>' "$url" > "$build/res/values/config.xml"
cp AndroidManifest.xml "$build/AndroidManifest.xml"
anchors='<certificates src="system"/>'
if [[ -n "${STAGING_CA:-}" ]]; then
    [[ "$url" == 'https://localhost:8443/' || "$url" == 'https://localhost:18443/' ]] || exit 2
    mkdir "$build/res/raw"
    cp "$STAGING_CA" "$build/res/raw/staging_ca.crt"
    anchors='<certificates src="@raw/staging_ca"/>'
    sed -i 's/<application /<application android:debuggable="true" /' "$build/AndroidManifest.xml"
fi
printf '<network-security-config><base-config cleartextTrafficPermitted="false"><trust-anchors>%s</trust-anchors></base-config></network-security-config>' "$anchors" > "$build/res/xml/network_security.xml"
"$tools/aapt2" compile --dir "$build/res" -o "$build/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest "$build/AndroidManifest.xml" --java "$build/generated" -o "$build/base.apk" "$build/resources.zip"
javac --release 8 -classpath "$platform" -d "$build/classes" src/qa/anydoor/operator/*.java "$build/generated"/qa/anydoor/operator/*.java
jar cf "$build/classes.jar" -C "$build/classes" .
"$tools/d8" --min-api 30 --lib "$platform" --output "$build/dex" "$build/classes.jar"
jar uf "$build/base.apk" -C "$build/dex" classes.dex
"$tools/zipalign" -f 4 "$build/base.apk" "$build/aligned.apk"
if [[ -n "${STAGING_CA:-}" ]]; then
    key="$HOME/.android/anydoor-staging.jks"
    mkdir -p "$HOME/.android"
    [[ -f "$key" ]] || keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias staging -keyalg RSA -validity 365 -dname CN=AnyDoor-Staging
    "$tools/apksigner" sign --ks "$key" --ks-pass pass:android --out out/anydoor-staging.apk "$build/aligned.apk"
    "$tools/apksigner" verify out/anydoor-staging.apk
else
    cp "$build/aligned.apk" out/anydoor-unsigned.apk
fi
