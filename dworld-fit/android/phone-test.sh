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
# the exact file people download must install and open too
adb uninstall store.dworld.fit.test; adb uninstall store.dworld.fit
adb install dworld-fit.apk || status=1
adb logcat -c; adb shell monkey -p store.dworld.fit -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 15
adb shell pidof store.dworld.fit && echo "FIT download opens" || { echo "FIT download did not open"; adb logcat -d | grep -A12 "FATAL EXCEPTION"; status=1; }
mkdir -p shots; adb exec-out screencap -p > shots/15-download.png
# small copies in the log, so the screens can be reviewed without downloading the artifact
for f in shots/*.png; do convert "$f" -resize 300x -quality 55 /tmp/s.jpg 2>/dev/null && echo "SHOT $(basename "$f" .png) $(base64 -w0 /tmp/s.jpg)"; done
exit $status
