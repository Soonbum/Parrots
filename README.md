# 따라쟁이 앵무새

현생 앵무새 393종을 3D로 불러내고, 마이크에 대고 한 말을 그 새의 음색으로 따라 하게 하는 웹 앱입니다.

바로 실행: https://soonbum.github.io/Parrots/ (PC·모바일 브라우저, 설치 없음)

## 안드로이드 앱(APK)

내려받기: https://github.com/Soonbum/Parrots/releases/latest/download/Parrots.apk

휴대폰에서 위 주소를 열어 설치합니다. 안드로이드 7.0 이상에서 인터넷 없이 실행됩니다. `main`에 올릴 때마다 GitHub Actions가 APK를 만들고, 가상 기기 점검을 통과하면 이 파일을 새 버전으로 바꿉니다.

웹 화면을 Capacitor로 감싼 앱입니다. 서명 열쇠 `android/app/sideload.keystore`는 직접 설치용으로 공개된 것이니, 스토어에 올릴 때는 새 열쇠를 만들어 저장소 밖에 보관하세요.

## 쓰는 법

1. `새 고르기`에서 새를 누르면 가지에 앉습니다. 다섯 마리까지 함께 둘 수 있습니다.
2. 초록색 마이크 버튼을 누르고 말을 겁니다. 말을 마치면 새들이 따라 합니다.
3. 새를 누르면 울음소리를 내고, 화면을 끌면 둘러볼 수 있습니다.

녹음한 소리는 브라우저 안에서만 처리하며 서버로 보내지 않습니다.

## 만든 방식

| 부분 | 파일 | 내용 |
| --- | --- | --- |
| 새 자료 | `tools/species.src.txt`, `src/data/` | 종별 이름, 몸길이, 부위별 깃털 색 약호, 체형 |
| 3D 모델 | `src/three/parrot.js` | 자료를 읽어 몸통, 날개, 부리, 볏, 꼬리를 코드로 생성 |
| 깃털 | `src/three/feathers.js` | 깃털 조각 수천 장을 표면 결을 따라 겹쳐 덮음 |
| 음색 | `src/audio/dsp.js` | PSOLA로 음높이와 성도 길이를 따로 바꾸고 거칠기와 울림을 더함 |
| 마이크 | `src/audio/engine.js` | 말의 시작과 끝을 알아채고 새들이 차례로 재생 |

깃털 색은 부위(`f` 이마, `c` 정수리, `k` 뺨, `r` 가슴, `w` 날개 …)와 색(`G` 초록, `R` 빨강 …) 두 글자로 적습니다. 자세한 표는 `src/data/parse.js`에 있습니다.

## 자료에 대해

- 종 목록은 BirdNET+ Taxonomy(AviList 2026 분류), 영어 이름은 OpenFauna를 따랐습니다(CC BY-SA 4.0). 멸종한 종은 넣지 않았습니다.
- 한국어 이름은 정해진 이름이 없는 종이 많아, 영어 이름과 특징을 옮겨 붙인 것이 있습니다.
- 깃털 색과 몸길이는 종의 특징을 단순하게 옮긴 근삿값입니다.
- 음색은 실제 녹음이 아니라 계통과 몸집으로 추정한 값입니다.

## 개발

```bash
npm install
npm run dev     # 개발 서버
npm test        # 자료와 음성 변환 점검
npm run build   # dist/ 생성
```

`main`에 올리면 GitHub Actions가 점검한 뒤 GitHub Pages에 배포합니다. 저장소 Settings → Pages → Source가 `GitHub Actions`여야 합니다.
