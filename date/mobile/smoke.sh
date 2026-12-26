set -e
sudo udevadm control --reload-rules 2>/dev/null || true
adb install -r chitthi-test.apk
adb shell am start -W -n store.dworld.date/.MainActivity
sleep 45
adb exec-out screencap -p > chitthi-screen.png
adb shell pidof store.dworld.date
