#!/bin/bash
# Installs the app on the emulator, runs the on-device tests and collects screenshots.
set -o pipefail
command -v convert >/dev/null || (sudo apt-get update -qq && sudo apt-get install -y -qq imagemagick) >/dev/null 2>&1
gradle --no-daemon -q installDebug installDebugAndroidTest || exit 1
adb logcat -c
adb shell am instrument -w store.dworld.fit.test/androidx.test.runner.AndroidJUnitRunner | tee result.txt
adb logcat -d | grep -E "FIT |FATAL EXCEPTION|AndroidRuntime: " | tail -40
adb pull /sdcard/Android/data/store.dworld.fit/files/shots shots || true
grep -q "^OK (" result.txt
status=$?
# small copies in the log, so the screens can be reviewed without downloading the artifact
for f in shots/*.png; do convert "$f" -resize 300x -quality 55 /tmp/s.jpg 2>/dev/null && echo "SHOT $(basename "$f" .png) $(base64 -w0 /tmp/s.jpg)"; done
exit $status
