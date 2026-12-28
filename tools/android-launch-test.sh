#!/usr/bin/env bash
# 가상 기기에 APK를 설치하고 켠 뒤, 화면과 기록을 남기고 비정상 종료를 확인한다
set -eu
P=io.github.soonbum.parrots
mkdir -p shots
adb install Parrots.apk
adb logcat -c
adb shell am start -W -n $P/.MainActivity
sleep 60
adb exec-out screencap -p > shots/1-start.png
# 마이크 버튼은 화면 아래 가운데에 있다. 누르면 권한 창이 떠야 한다
read -r W H <<< "$(adb shell wm size | tail -1 | sed 's/.*: //; s/x/ /' | tr -d '\r')"
adb shell input tap $((W / 2)) $((H * 84 / 100))
sleep 8
adb exec-out screencap -p > shots/2-mic.png
adb shell uiautomator dump /sdcard/ui.xml || true
adb pull /sdcard/ui.xml shots/ui.xml || true
adb shell pm grant $P android.permission.RECORD_AUDIO
adb shell am force-stop $P
adb shell am start -W -n $P/.MainActivity
sleep 45
adb shell input tap $((W / 2)) $((H * 84 / 100))
sleep 10
adb exec-out screencap -p > shots/3-listening.png
adb logcat -d > shots/logcat.txt
grep -E "FATAL EXCEPTION|Capacitor/Console: .*(Error|Uncaught)" shots/logcat.txt && exit 1
adb shell pidof $P
