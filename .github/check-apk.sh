#!/bin/bash
# Проверка готового APK на эмуляторе: песни, бит, переход, работа без окна, виджет.
set -x
P=com.spotifaz.player; O=check; mkdir -p $O
js() { adb shell "am start -n $P/.MainActivity --es js \"$1\"" > /dev/null; }
shot() { adb exec-out screencap -p > $O/$1.png; }
tapon() { adb shell uiautomator dump /sdcard/u.xml > /dev/null; adb pull -q /sdcard/u.xml u.xml; python3 - "$@" <<'P' > xy; [ -s xy ] && adb shell input tap $(cat xy); }
import re,sys
s=open('u.xml',encoding='utf8').read()
for want in sys.argv[1:]:
    for n in re.findall(r'<node [^>]*>',s):
        if re.search(r'(text|content-desc)="[^"]*'+want,n):
            a=list(map(int,re.findall(r'\d+',re.search(r'bounds="([^"]*)"',n).group(1))));print((a[0]+a[2])//2,(a[1]+a[3])//2);sys.exit()
P
adb root; sleep 3; adb wait-for-device
adb shell setprop log.tag.FAZCHECK DEBUG; adb logcat -G 8M; (adb logcat -v time > $O/full.txt) &
adb install -r app.apk || exit 1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb shell am start -W -n $P/.MainActivity; 
wait_text() { for i in $(seq 40); do adb shell uiautomator dump /sdcard/u.xml > /dev/null 2>&1; adb shell cat /sdcard/u.xml | grep -q "$1" && return; sleep 3; done; }
wait_text "Audius"; sleep 20; adb shell am start -W -n $P/.MainActivity; wait_text "Audius"; sleep 3; shot home
js "document.querySelector('.tr[data-key]').click()"; sleep 14; shot play; adb logcat -d -s FAZCHECK | tail -12 > $O/play.txt
echo "== pulse"; js "(()=>{const s=new Set();let m=1;const t=setInterval(()=>{const k=new DOMMatrix(getComputedStyle(bPic).transform).a;m=Math.max(m,k);s.add(k.toFixed(2))},16);setTimeout(()=>{clearInterval(t);console.log('PULSE banner max='+m.toFixed(3)+' steps='+s.size)},9000)})()"; sleep 13
echo "== lyrics"; js "document.getElementById('lyBtn').click()"; sleep 9; shot lyrics
js "(()=>{let m=1;const t=setInterval(()=>{m=Math.max(m,new DOMMatrix(getComputedStyle(cvPic).transform).a)},16);setTimeout(()=>{clearInterval(t);console.log('PULSE panel max='+m.toFixed(3))},8000)})()"; sleep 12
adb shell cmd uimode night yes; sleep 5; shot lyrics-dark; adb shell input keyevent 4; sleep 5; shot dark
js "drawer(true)"; sleep 5; shot drawer; js "drawer(false);go({name:'settings'})"; sleep 6; shot settings; js "go({name:'home'})"; sleep 6; adb shell cmd uimode night no
echo "== mix, screen off"; js "seekTo(length()-23)"; sleep 4; adb logcat -d -s FAZCHECK > $O/before.txt
sleep 6; shot mix1; adb shell input keyevent 223; sleep 22; adb shell input keyevent 224; adb shell wm dismiss-keyguard; sleep 2; shot mix2
echo "== widgets"; js "api.pin(true)"; sleep 4; shot pin; tapon "Add to home" "Add automatically" "ADD AUTOMATICALLY" "Add"; sleep 4
js "api.pin(false)"; sleep 4; tapon "Add to home" "Add automatically" "Add"; sleep 3
adb shell input keyevent 3; sleep 4; shot widgets; adb shell dumpsys appwidget | grep -A3 "$P" | head -40 > $O/widgets.txt
adb shell uiautomator dump /sdcard/u.xml; adb pull /sdcard/u.xml $O/home.xml
echo "== pause from widget"; tapon "Пауза"; sleep 4; shot w-paused; adb logcat -d -s FAZCHECK | tail -2 > $O/w-pause.txt
echo "== program killed, play from widget"; adb shell am force-stop $P; sleep 1; adb shell "ps -A | grep $P" 
# после принудительной остановки Android глушит виджеты, поэтому проверяем и обычное завершение процесса
adb shell monkey -p $P -c android.intent.category.LAUNCHER 1 > /dev/null; sleep 12; adb shell input keyevent 3; sleep 3; adb shell am kill $P; adb shell "kill -9 \$(pidof $P)"; sleep 3; adb shell "pidof $P" > $O/alive.txt
tapon "Играть"; sleep 14; shot w-play; adb logcat -d -s FAZCHECK | tail -4 > $O/w-play.txt
echo "== recent tile"; tapon "Включить:"; sleep 10; shot w-recent; adb logcat -d -s FAZCHECK | tail -2 > $O/w-recent.txt
adb shell cmd statusbar expand-notifications; sleep 3; shot shade; adb shell cmd statusbar collapse
adb logcat -d -s FAZCHECK > $O/after.txt; grep -a PULSE $O/full.txt > $O/pulse.txt; grep -a 'CONSOLE' $O/full.txt | grep -v PULSE | head -30 > $O/console.txt; adb logcat -d -b crash > $O/crash.txt; kill %1; grep -a ' E/\| W/spotiFAZ\|has died\|Killing\|Force stopping' $O/full.txt | grep -i "spotifaz\|AndroidRuntime" | head -60 > $O/errors.txt
exit 0
