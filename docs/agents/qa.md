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

로그인 화면의 `테스트 계정으로 들어가기`에서 시드한 run id를 입력하고 페르소나를 고른다. `/login?run=<run-id>`로 열면 입력란에 미리 채워진다. Google 테스트 계정은 쓰지 않는다.

| 버튼 | 주소 | 시드 |
|---|---|---|
| 또뚱이 | `qa-ttottungi+<run-id>@qa.nabom.test` | 독서 모임, 루틴 5개, 스티커, 감정과 일기, 월 반복 일정 둘, 미룸과 언젠가 등 3주치 기록 |
| 승상 | `qa-journey+<run-id>@qa.nabom.test` | 10일치 기록. 이 페르소나만 운영자다 |
| 빈 계정 | `qa-empty+<run-id>@qa.nabom.test` | 처음 쓰는 사람. 기록은 없다 |

터미널에서는 시드한 run id로 로그인한다. `URL`에는 dev Worker 주소를, `JAR`에는 작업용 쿠키 파일 경로를 넣는다.

```sh
curl -fsS -c "$JAR" -X POST "$URL/api/qa/login" \
  -H 'content-type: application/json' -d '{"runId":"december-reading","persona":"ttottungi"}'
curl -fsS -b "$JAR" "$URL/v1/whoami"
```

## 새 QA run 시작

run마다 새 id를 정한다. 영문, 숫자, `-`를 1~32자 쓸 수 있다. 서버는 영문을 소문자로 바꿔 접수한다.

```sh
bun run dev:seed-qa --run december-reading
bun run dev:seed-qa --run december-routines --only ttottungi,empty
```

`--only`를 빼면 세 페르소나를 모두 준비한다. 결과에는 서버가 정한 id와 가입 주소, 페르소나별 `준비됨` 또는 `실패`가 나온다. 시드를 마친 계정에만 로그인할 수 있다. 같은 id를 다시 쓰거나 뒤늦게 페르소나를 추가할 수 없다. 실패한 run을 다시 시작할 때도 새 id를 쓴다. 앞 run의 계정과 기록은 그대로 남는다.

시드는 실행일을 기준으로 3주치 기록을 순서대로 채운다. 기준일을 바꿔 시험할 때는 `--now`에 시각을 지정한다. `x-qa-now`는 dev Worker만 읽는다.

## run 기록 남기기

QA-E1의 `forca-storage/projects/nabom-log/<YYYY-MM-DD-topic>/<flow>/notes.md`에 run id, 실제 로그인에 쓴 페르소나별 이메일, 준비 결과와 확인하지 못한 항목을 적는다. 같은 로그인 세션으로 `GET /v1/whoami`를 열어 `data.email`이 시드 출력과 일치하는지 대조한다. 한 페르소나라도 시드를 못 마치면 run이 완료되지 않았다고 표시한다. 연계한 oshiz-qa run id는 따로 적고 쿠키나 비밀번호는 적지 않는다.

## 배포

`bun run deploy:dev`는 앱 마이그레이션과 QA 전용 마이그레이션을 dev D1에 적용한 뒤 dev 웹과 Worker를 올린다. `deploy:prod`는 공유 마이그레이션과 운영 빌드만 사용한다.

운영 분리는 세 곳에서 검사한다.

- `qa-only-at-qa-entry`가 QA 모듈의 import를 dev 진입과 로그인 화면의 빌드 스위치로 제한한다.
- `tools/test/qa-absent.test.ts`에서 QA 경로·도메인·테이블 이름·문구가 운영 번들에 없는지 확인한다.
- `tools/test/qa-migrations.test.ts`에서 QA 마이그레이션 대상이 dev D1 하나뿐이고 공유 마이그레이션에 QA 테이블이 없는지 확인한다.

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
  -d 'https://nabom-log-dev.<subdomain>.workers.dev/login?run=december-reading' com.android.chrome
```

- Chrome을 처음 열면 알림 안내가 뜬다. `No thanks`를 눌러야 한다(`adb shell input tap`). 번역 안내도 뜰 수 있다.
- 시드한 run id가 채워져 있는지 확인하고 페르소나 버튼을 누른다. 홈 화면에 설치하려면 Chrome 메뉴의 `홈 화면에 추가`를 쓴다.
- 검증이 끝나면 잠금을 잡은 셸을 닫는다.
- 검증을 마치면 기기 페이지의 `리플레이` 탭(`?panel=replay`)에서 해당 순간을 찾는다. `이 순간 링크 복사`로 얻은 `?t=<시각>` 링크를 결과에 붙인다. 중계기 녹화는 NAS에 자동으로 남는다.
- 리플레이 보관 기간이 지난 뒤에도 남겨야 할 클립만 `forca emulator record <이름> --shared --format mp4`로 저장한다. 녹화기의 기본 저장 위치는 `forca-storage/users/<본인>/recordings/`다. 팀 증거가 필요하면 저장이 끝난 클립을 `projects/nabom-log/<폴더>/recordings/`로 복사한다. 녹화기에는 프로젝트 경로를 직접 넘기지 않는다. [중계기와 리플레이 운영 안내](https://github.com/KantoRegion/forca/blob/main/docs/operator.md)를 참고한다.
