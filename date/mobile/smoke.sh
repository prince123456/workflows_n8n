# Opens the app on a virtual phone, takes a picture, and fails only if the app is not running.
adb install -r chitthi-test.apk || exit 1
adb logcat -c || true
adb shell am start -W -n store.dworld.date/.MainActivity
sleep 60
adb exec-out screencap -p > chitthi-screen.png
adb logcat -d | grep -iE "FATAL|AndroidRuntime|chromium.*(ERR|Uncaught)" | tail -40 || true
if adb shell pidof store.dworld.date; then echo "app is running"; else echo "app is not running"; exit 1; fi
