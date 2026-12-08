# 페르소나 QA: dev Worker의 테스트 계정

dev Worker(`https://nabom-log-dev.<subdomain>.workers.dev`)에서 또뚱이처럼 앱을 써 보는 방법이다. 운영(`nabom.chorok.day`)에는 이 길이 없다.

화면과 모션은 [QA 표준 1.2.0](https://github.com/KantoRegion/oshiz-qa/tree/qa-standard/v1.2.0/docs/qa-standard)에 따라 원격 Android 에뮬레이터에서 검증한다.

## 페르소나 플레이

체크리스트를 확인하는 일과 다르다. QA하는 에이전트는 또뚱이(비공개 자료 `06-persona-ttottungi`)가 되어 그 사람의 하루와 한 주를 앱으로 산다.

- 그 사람의 목표에서 시작한다. 예: 이번 달 독서 모임 날짜를 잡는다, 승상 생일 여행을 준비한다, 오늘 할 일을 다 끝내고 하루를 돌아본다, 월급날 통장을 나누는 일을 반복으로 건다.
- 지시나 시나리오 표가 알려 주지 않은 길도 그 사람이라면 해 볼 일이면 해 본다. 막히거나 망설인 곳, 기대와 다른 반응, 느린 곳, 문구가 어색한 곳을 그 사람의 말로 적는다.
- 시간을 흘린다. 아침 계획, 낮의 체크, 저녁 회고, 다음 날, 다음 주, 다음 달 순서로 쓴다(시드 날짜와 `x-qa-now`를 쓴다).
- adb로 탭·스와이프·텍스트 입력을 하고, 느리거나 끊긴 연결에서도 써 본다. 기기 페이지를 보는 동안 중계기에서 자동으로 녹화한다. 별도 녹화를 시작하지 않는다.
- 흐름별 결과에 리플레이 시각 링크를 붙인다. `oqa motion check`로 정밀 판정할 때는 저장된 클립을 사용한다(QA-M1). `motion.json`, `motion-<n>.png`, `frame-times.txt`, 조작 시각과 기기·빌드 정보는 `forca-storage`의 `projects/nabom-log/<YYYY-MM-DD-topic>/<flow>/`에 둔다(QA-E1).
- 화면이 통과했다고 말하려면 Android 에뮬레이터에서 테스트 계정으로 로그인하고, 기록이 찬 상태로 흐름을 끝까지 돌려야 한다. 돌려 보지 못한 것은 결과에 적는다.
- 화면 QA는 팀의 QA 담당에게 handoff로 맡길 수 있다. 맡긴 QA의 지적은 이 저장소의 이슈로 돌아온다.
- 시나리오 표(`docs/design/service-v2/04-persona-qa.md`)와 지난 지적은 놓친 곳이 없는지 마지막에 대조하는 목록으로만 쓴다.
- 결과는 그 사람의 하루 일지와 문제 목록(우선순위, 위치, 재현, 증거)으로 남긴다. 고치지 않는다.

## 계정

로그인 화면(`/login`)의 `테스트 계정으로 들어가기`에 세 버튼이 있다. Google 없이 들어간다. 서버는 better-auth의 이메일 로그인으로 세션을 발급하므로 이 세션은 다른 세션과 같다(초대·운영자 판정도 그대로 탄다).

| 버튼 | 주소 | 역할 |
|---|---|---|
| 또뚱이 | `qa-ttottungi@qa.nabom.test` | 독서 모임을 여는 사람. 루틴 5개, 스티커 수십 개, 감정과 일기, 월 반복 일정 둘, 미룸 체인, 언젠가 5개가 3주치 있다. 기준은 비공개 자료 `06-persona-ttottungi` |
| 승상 | `qa-journey@qa.nabom.test` | 운영자(초대 메뉴가 보인다). 10일치 기록이 조금 있다 |
| 빈 계정 | `qa-empty@qa.nabom.test` | 아무것도 없는 처음 쓰는 사람 |

터미널에서는 `curl -s -c jar -X POST $URL/api/qa/login -H 'content-type: application/json' -d '{"persona":"ttottungi"}'`가 쿠키를 `jar`에 둔다. 계정 목록은 `GET /api/qa/personas`다.

## 기록 채우기와 다시 시작

```
bun run dev:seed-qa                  # 세 계정을 모두 새로 시작하고 채운다(약 3–4분)
bun run dev:seed-qa --only ttottungi # 하나만
```

- 계정마다 먼저 `POST /api/qa/reset`으로 새 시작을 한다: 옛 계정은 주소가 `…+retired-<시각>@…`로 바뀌고 세션과 초대가 지워진다. journal은 append-only(trigger)라서 옛 기록은 옛 계정 id 밑에 남지만 아무도 그 계정으로 들어가지 않는다. 다음 로그인이 빈 새 계정을 만든다. 이미 로그인한 기기는 로그아웃된 것으로 보인다.
- 기록은 **돌린 날 기준**이다(오늘, 오늘-20일 …). 며칠 지나면 "오늘" 근처가 비니 QA 전에 다시 돌린다.
- 기록은 앱의 일반 operation으로만 쓴다. 서버는 요청 헤더 `x-qa-now: <epoch ms>`가 있으면 그 시각의 요청으로 답한다(루틴은 만든 날부터, 스티커는 온 날에만 붙으므로 3주를 살려면 필요하다). 헤더는 dev Worker만 읽는다.
- QA 계정에는 사진이 없다. `packages/adapters/src/account-better-auth/qa.ts`의 테스트 비밀번호는 가짜 자료를 사용하는 dev Worker에서만 쓴다.

## 배포

`bun run deploy:dev`가 웹(`VITE_QA_LOGIN=1`, `apps/web/dist-qa`)과 dev 진입(`apps/api/src/main-qa.ts`)을 올린다. 운영은 `deploy:prod`가 다른 진입(`main.ts`)과 다른 웹 빌드를 올린다.

운영에 없다는 것은 두 겹으로 막는다.

- 구조: arch 규칙 `qa-only-at-qa-entry`(`bun run check:arch`, 시드는 `check:seeded`)가 테스트 로그인 코드를 `main-qa.ts`와 로그인 화면의 빌드 스위치만 import하게 한다.
- 결과: `tools/test/qa-absent.test.ts`가 운영 Worker와 운영 웹을 `deploy:prod`처럼 묶어서 테스트 로그인의 경로·계정 도메인·헤더·화면 문구가 하나도 없음을 확인한다(dev 묶음에서는 찾아서 검색이 헛돌지 않음을 보인다).

## Android 에뮬레이터(Chrome)에서

```
forca emulator list --shared            # 팀 장치와 상태
forca emulator start --shared <이름>    # adb connect 주소와 console 주소를 보여 준다
forca emulator view --shared <이름>     # 기기 페이지에서 중계기의 라이브 화면을 연다
forca emulator lock <이름> --label nabom-qa -- bash
```

다른 사용자가 표시된 공용 기기는 잠그거나 조작하지 않는다. 잠금을 잡은 셸에서 adb를 연결하고 Chrome을 연다.

```bash
adb connect <주소>
adb -s <주소> shell am start -a android.intent.action.VIEW \
  -d https://nabom-log-dev.<subdomain>.workers.dev/login com.android.chrome
```

- Chrome을 처음 열면 알림 안내가 뜬다. `No thanks`를 눌러야 한다(`adb shell input tap`). 번역 안내도 뜰 수 있다.
- 버튼을 누르면 `/`로 가고 달력이 열린다. 홈 화면에 설치한 앱(PWA)의 모습은 Chrome 메뉴의 `홈 화면에 추가`로 본다. 설치한 앱의 쿠키는 Chrome과 같은 저장소를 쓴다.
- 검증이 끝나면 잠금을 잡은 셸을 닫는다.
- 검증을 마치면 기기 페이지의 `리플레이` 탭(`?panel=replay`)에서 해당 순간을 찾는다. `이 순간 링크 복사`로 얻은 `?t=<시각>` 링크를 결과에 붙인다. 중계기 녹화는 NAS에 자동으로 남는다.
- 리플레이 보관 기간이 지난 뒤에도 남겨야 할 클립만 `forca emulator record <이름> --shared --format mp4`로 저장한다. 녹화기의 기본 저장 위치는 `forca-storage/users/<본인>/recordings/`다. 팀 증거가 필요하면 저장이 끝난 클립을 `projects/nabom-log/<폴더>/recordings/`로 복사한다. 녹화기에는 프로젝트 경로를 직접 넘기지 않는다. [중계기와 리플레이 운영 안내](https://github.com/KantoRegion/forca/blob/main/docs/operator.md)를 참고한다.
