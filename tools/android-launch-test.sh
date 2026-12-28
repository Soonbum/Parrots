#!/usr/bin/env bash
# 가상 기기에 APK를 설치해 켜고, 마이크 권한 창과 녹음 시작·정지를 안드로이드 시스템 상태로 확인한다.
# (새들이 계속 움직여 화면 글자를 읽는 방식은 자주 실패한다)
set -u
P=io.github.soonbum.parrots
FAIL=0
mkdir -p shots
recording() { adb shell dumpsys audio | grep -qE "^ *session:.*pack:$P"; }
silent() { ! recording; }
asking() { adb shell dumpsys window | grep mCurrentFocus | grep -qi permissioncontroller; }
front() { adb shell dumpsys window | grep mCurrentFocus | grep -q "$P/"; }
shot() { adb exec-out screencap -p > "shots/$1.png"; }
read -r W H <<< "$(adb shell wm size | tail -1 | sed 's/.*: //; s/x/ /' | tr -d '\r')"
tapmic() { adb shell input tap $((W / 2)) $((H * 855 / 1000)); } # 마이크 버튼: 1080x2400에서 (540, 2053)
# check 이름 조건 [다시 누를 동작]: 최대 3분 기다린다
check() {
  for i in $(seq 1 36); do
    if $2; then shot "$1"; echo "::notice title=$1::통과"; return; fi
    [ -n "${3:-}" ] && [ $((i % 9)) = 0 ] && $3
    sleep 5
  done
  shot "$1"; echo "::error title=$1::실패. $(adb shell dumpsys window | grep mCurrentFocus)"; FAIL=1
}
# 느린 가상 기기에서 다른 앱의 "응답 없음" 창이 화면을 가리지 않게 한다
adb shell settings put global hide_error_dialogs 1
adb shell input keyevent KEYCODE_HOME
sleep 40
adb install Parrots.apk || exit 1
adb logcat -c
adb shell am start -W -n $P/.MainActivity
check 1-start front
sleep 45; shot 1-start; tapmic
check 2-permission asking tapmic
adb shell am force-stop $P
adb shell pm grant $P android.permission.RECORD_AUDIO
adb shell am start -W -n $P/.MainActivity
sleep 45; tapmic
check 3-listening recording tapmic
sleep 5; tapmic
check 4-mic-off silent
sleep 5; tapmic
check 5-listening-again recording tapmic
adb shell input keyevent KEYCODE_HOME
check 6-background-mic-off silent
adb logcat -d > shots/logcat.txt
E='FATAL EXCEPTION|Capacitor/Console.*(Error|Uncaught)'
if grep -qE "$E" shots/logcat.txt; then echo "::error title=오류 기록::$(grep -E "$E" shots/logcat.txt | head -3 | tr '\n' ' ')"; FAIL=1; fi
adb shell pidof $P >/dev/null || { echo "::error::앱이 꺼졌음"; FAIL=1; }
exit $FAIL
