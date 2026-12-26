# Opens the app on a virtual phone, takes a picture, and fails only if the app is not running.
adb install -r chitthi-test.apk || exit 1
adb logcat -c || true
adb shell am start -W -n store.dworld.date/.MainActivity
for i in 1 2 3 4 5 6; do sleep 8; adb shell pidof store.dworld.date || echo "gone after $((i*8))s"; done
adb exec-out screencap -p > chitthi-screen.png
adb logcat -d | grep -iE "FATAL|dworld|chromium|lowmemorykiller|crash_dump|DEBUG  *:|Capacitor" | grep -viE "gms|PackageManager|dex2oat" | cut -c1-260 | tail -70 || true
if adb shell pidof store.dworld.date; then echo "app is running"; else echo "app is not running"; exit 1; fi
