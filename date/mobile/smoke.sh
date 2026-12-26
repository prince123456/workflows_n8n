set -e
adb install -r chitthi-test.apk
adb shell am start -W -n store.dworld.date/.MainActivity
sleep 60
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/ui.xml | grep -o 'text="[^"]\+"' | head -20 || true
adb exec-out screencap -p > chitthi-screen.png
adb shell pidof store.dworld.date
