#!/bin/bash
# Installs the app on the emulator, runs the on-device tests and collects screenshots.
set -o pipefail
gradle --no-daemon -q installDebug installDebugAndroidTest || exit 1
adb logcat -c
adb shell am instrument -w store.dworld.fit.test/androidx.test.runner.AndroidJUnitRunner | tee result.txt
adb logcat -d | grep -E "FIT |FATAL EXCEPTION|AndroidRuntime: " | tail -40
adb pull /sdcard/Android/data/store.dworld.fit/files/shots shots || true
grep -q "^OK (" result.txt
