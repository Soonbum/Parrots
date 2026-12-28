#!/usr/bin/env bash
# 가상 기기에 APK를 설치하고 켠 뒤, 화면 글자를 읽어 첫 화면·마이크 권한 창·듣기 상태를 확인한다
set -u
P=io.github.soonbum.parrots
FAIL=0
mkdir -p shots
# 화면에 보이는 글자와 패키지를 한 줄로 모은다
texts() { adb shell rm -f /sdcard/ui.xml; adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb exec-out cat /sdcard/ui.xml > "shots/$1.xml"; adb exec-out screencap -p > "shots/$1.png"; grep -oE '(text|content-desc|package)="[^"]+"' "shots/$1.xml" | sort -u | tr '\n' ' '; }
# want 이름 찾을글자 제한횟수
want() {
  local t=''
  for _ in $(seq 1 "$3"); do t=$(texts "$1"); if grep -qE "$2" <<< "$t"; then echo "::notice title=$1::통과 ($2)"; return 0; fi; sleep 5; done
  echo "::error title=$1::'$2' 없음. 화면: ${t:0:900}"; FAIL=1; return 1
}
tapmic() { # 마이크 버튼의 실제 위치를 화면 정보에서 찾아 누른다
  local b; b=$(grep -oE '<node[^>]*(text|content-desc)="마이크 켜기"[^>]*>' "shots/$1.xml" | grep -oE 'bounds="[^"]+"' | head -1 | grep -oE '[0-9]+' | tr '\n' ' ')
  read -r x1 y1 x2 y2 <<< "$b"
  echo "::notice title=마이크 버튼::$b"
  adb shell input tap $(((x1 + x2) / 2)) $(((y1 + y2) / 2))
}
# 느린 가상 기기에서 다른 앱의 "응답 없음" 창이 화면을 가리지 않게 한다
adb shell settings put global hide_error_dialogs 1
adb shell input keyevent KEYCODE_HOME; sleep 40
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1
adb install Parrots.apk || exit 1
adb logcat -c
adb shell am start -W -n $P/.MainActivity
want 1-start '마이크 켜기' 24 && tapmic 1-start
want 2-permission 'permissioncontroller' 12
adb shell am force-stop $P
adb shell pm grant $P android.permission.RECORD_AUDIO
adb shell am start -W -n $P/.MainActivity
want 3-restart '마이크 켜기' 24 && tapmic 3-restart
# 듣는 동안에는 화면이 계속 움직여 글자를 읽기 어렵다. 시스템의 녹음 목록으로 확인한다
R=''; for _ in $(seq 1 12); do R=$(adb shell dumpsys audio | grep -F "$P" | grep -iE 'rec (start|update)|riid|session' | tail -2 | tr '\n' ' '); [ -n "$R" ] && break; sleep 5; done
adb exec-out screencap -p > shots/4-listening.png
if [ -n "$R" ]; then echo "::notice title=4-listening::녹음 중 ${R:0:400}"; else echo "::error title=4-listening::녹음 기록 없음. $(adb shell dumpsys audio | grep -iA12 'RecordActivityMonitor' | head -14 | tr '\n' ' ')"; FAIL=1; fi
# 다시 눌러 끄면 처음 상태로 돌아와야 한다(화면이 멈추지 않았다는 뜻)
sleep 3; tapmic 3-restart
want 5-stopped '마이크 켜기' 24
adb logcat -d > shots/logcat.txt
if grep -E "FATAL EXCEPTION|Capacitor/Console.*(Error|Uncaught)" shots/logcat.txt; then echo "::error title=오류 기록::$(grep -E 'FATAL EXCEPTION|Capacitor/Console.*(Error|Uncaught)' shots/logcat.txt | head -3 | tr '\n' ' ')"; FAIL=1; fi
adb shell pidof $P >/dev/null || { echo "::error::앱이 꺼졌음"; FAIL=1; }
exit $FAIL
