#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sdk=${ANDROID_HOME:?Set ANDROID_HOME}
adb="$sdk/platform-tools/adb"
serial=emulator-5568
avd=AnyDoor_API35
image='system-images;android-35;default;x86_64'
if ! "$sdk/cmdline-tools/latest/bin/avdmanager" list avd | grep -q "Name: $avd"; then
    echo no | "$sdk/cmdline-tools/latest/bin/avdmanager" create avd --name "$avd" --package "$image" --device pixel_4
fi
if ! "$adb" -s "$serial" get-state >/dev/null 2>&1; then
    nohup "$sdk/emulator/emulator" -avd "$avd" -port 5568 -no-window -no-audio -no-boot-anim -no-snapshot -gpu "${ANYDOOR_EMULATOR_GPU:-swiftshader_indirect}" -cores 2 -memory 1280 > /tmp/anydoor-emulator.log 2>&1 </dev/null &
fi
timeout 240 "$adb" -s "$serial" wait-for-device
boot_completed() {
    [[ $(timeout 6 "$adb" -s "$serial" shell getprop sys.boot_completed | tr -d '\r') == 1 ]]
}
for ((i=0;i<120;i++)); do
    boot_completed && break
    sleep 2
done
if ! boot_completed; then
    printf 'Android did not finish booting. See /tmp/anydoor-emulator.log.\n' >&2
    exit 1
fi
"$adb" -s "$serial" reverse tcp:8443 tcp:8443
"$adb" -s "$serial" install --no-incremental -r out/anydoor-staging.apk
"$adb" -s "$serial" shell am start -W -n qa.anydoor.operator/.OperatorActivity
pid=$("$adb" -s "$serial" shell pidof qa.anydoor.operator | tr -d '\r')
"$adb" -s "$serial" forward tcp:9228 "localabstract:webview_devtools_remote_$pid"
curl --fail --retry 8 --retry-all-errors --retry-delay 1 http://localhost:9228/json/list
