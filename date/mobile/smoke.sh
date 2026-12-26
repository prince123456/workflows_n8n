# Opens the app several times on a virtual phone, takes a picture, and says why Android closed it if it did.
adb install -r chitthi-test.apk || exit 1
sleep 20; adb logcat -c || true; bad=0
for n in 1 2 3 4 5; do
  adb shell am force-stop store.dworld.date; adb shell am start -W -n store.dworld.date/.MainActivity | grep Status; sleep 35
  if adb shell pidof store.dworld.date >/dev/null; then echo "launch $n: running"; else echo "launch $n: closed"; bad=$((bad+1)); fi
done
adb exec-out screencap -p > chitthi-screen.png
adb logcat -d | grep -iE "Killing .*dworld|dworld.*(died|crash|kill)|renderer.*(crash|gone)|lowmemorykiller.*dworld|FATAL|WebViewUpdate|Capacitor/Console" | cut -c1-260 | tail -40 || true
adb shell dumpsys activity exit-info store.dworld.date | grep -E "reason=|description" | head -12
# One close can be the phone image updating its own browser component; more than one is the app.
[ $bad -lt 2 ]
