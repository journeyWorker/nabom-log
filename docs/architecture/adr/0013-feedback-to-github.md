# 0013. 제보를 GitHub issue로

상태: 제안(2026-11-25에 고침, 2026-11-26에 구현을 반영). 근거: 지정. journey가 앱 안의 제보가 GitHub issue로 가게 하라고 했다. 인증 방식과 세부는 제안.

## 맥락

또뚱이가 쓰다가 불편한 것을 바로 말하고, journey가 바로 고친다. journey는 GitHub issue에서 일한다. 또뚱이는 GitHub 계정이 없어도 된다.

제보는 앱에서 유일하게 또뚱이의 글이 Cloudflare 밖으로 나가는 길이다. 개인 자료 원칙("개인 자료는 수집하지 않는다")이 여기서 가장 조심스럽다.

내부 선례: oqa에 GitHub port와 HTTP adapter가 있다(`oqa/packages/application/src/ports/github.ts`, `oqa/packages/adapters/src/github-http/`). issue를 만들기 전에 같은 것이 있는지 확인한다.

GitHub의 사실 `[확인: 2026-11-24]`.

- issue 생성 API에는 idempotency key가 없다.
- GitHub 문서가 오래 가는 연동에는 personal access token이 아니라 GitHub App을 권한다. https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens
- installation token은 1시간 뒤 끝난다. https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-as-a-github-app-installation

## 결정

1. **제보는 `app` plugin의 command다.** collection은 `feedback-reports`다. 기기는 `POST /v1/feedback-reports`를 부른다(operation `feedback-reports.create`. 스크린샷이 있으면 multipart다). GitHub의 자격 증명은 Worker의 secret에만 있다.
2. **받기와 올리기를 나눈다.** command는 `feedback` 행을 쓰고 `Jobs.start(FileFeedback)`을 부른 뒤 `pending`으로 답한다. 올리는 일은 Workflow가 한다([0012](0012-durable-execution.md)).
3. **port는 `app/IssueTracker` 하나다.** method는 marker로 찾기, 만들기, 상태 읽기. adapter는 `app-issues-github`이다. application은 GitHub를 모른다.
4. **인증은 GitHub App이다(제안).** 권한은 저장소 하나의 Issues 읽기와 쓰기뿐이다. Worker가 private key로 JWT를 만들고(WebCrypto) installation token을 받는다.
5. **중복 방지.** issue 본문에 `<!-- nabom-feedback:<id> -->`를 넣는다. 만들기 전에 그 marker의 issue를 찾는다.
6. **들어가는 것과 들어가지 않는 것.**

| | 들어가는 것 | 들어가지 않는 것 |
|---|---|---|
| 또뚱이가 쓰는 것 | 종류(제안, 불편), 글, 직접 고른 스크린샷 | — |
| 자동 첨부 | 보던 화면의 경로, 앱 build와 계약 버전, OS와 그 버전(iOS, Android), 설치한 앱인지, 저장소가 영속인지(`navigator.storage.persisted()`), 화면 크기, 언어, 시간대, 올리지 못한 기록 수, 최근 failure 5개의 code와 request id | 일정 제목, 일기, 한 줄, 감정, 사진, 이메일, 이름 |

7. **자동 첨부의 Schema에 자유 글 필드가 없다.** 화면의 경로는 route의 pattern이다(`/day/$date`). 날짜 같은 값은 넣지 않는다.
8. **보내기 전에 보인다.** 기본 화면에는 함께 가는 정보의 종류와 개수만 보인다. `보낼 내용 보기`를 펼치면 서버로 가는 내용이 그대로 보인다(`docs/design/decisions.md`의 "제안·불편 보내기의 함께 가는 정보" 결정). 펼쳐 보이는 것과 보내는 것은 같은 값이다. failure code 같은 내부 이름은 펼치기 전의 화면에 나오지 않는다.
9. **issue의 모양.** 제목은 종류와 글의 첫 줄. label은 `from-app`과 `kind:idea` 또는 `kind:bug`. 본문은 코드의 template 하나에서 만든다. 누가 보냈는지는 앱 안의 표시 이름이 아니라 "사용자 A" 같은 고정 별칭이다.
10. **스크린샷.** 사진과 같은 길을 지난다([0010](0010-photo-pipeline.md)): 기기가 다시 인코딩하고, 서버는 올라온 bytes에 EXIF가 있으면 `PHOTO_INVALID`로 거절한다. iOS와 Android 어느 쪽의 사진첩에서 고른 사진도 위치 정보 없이 올라간다. R2에 두고 issue에는 서명한 기한 있는 link(Worker가 내보냄, 30일)를 넣는다. GitHub에 파일을 올리지 않는다.
11. **저장소는 private이다.** 또뚱이의 글이 들어간다.
12. **상태.** 또뚱이는 "내가 보낸 제안"(`GET /v1/feedback-reports`)에서 보냄, 전달됨, 반영됨을 본다. 반영됨은 issue가 닫혔는지를 목록을 열 때 읽어서 안다.
13. **한도.** 또뚱이에게 보이는 한도는 없다(2026-11-25의 UX 결정. Main이 전달). 앞 판의 하루 20건은 없앴다. 서버에 안전장치 하나만 둔다: 한 사람이 하루에 100건을 넘겨 보내면 거절한다. 버그로 도는 client가 issue 저장소를 채우는 일을 막는다.
    - 하루는 그 사람 프로필 시간대의 달력 하루이고 자정에 바뀐다(승인된 brief `.canon/changes/feedback-report/brief.md`의 "한도"). 화면의 문구가 "오늘은 더 보낼 수 없어요. 내일 다시 보내 주세요."라서 지난 24시간으로 세면 말과 어긋난다. 시간대는 [0005](0005-time-and-metrics.md)의 프로필 시간대(기본 `Asia/Seoul`)다.
    - 이 하루는 서버가 정한다. use case가 `Clock`의 시각을 프로필 시간대의 날짜로 바꿔 그날 받은 제보를 센다. 기기가 보낸 "오늘"을 쓰지 않는다. 막으려는 것이 잘못 도는 client이기 때문이다. [0005](0005-time-and-metrics.md)가 서버에서 "오늘"을 정하지 않는 것은 기록의 날짜 이야기이고, 제보에는 달력 날짜가 없다. domain은 여기서도 시계를 읽지 않는다. 날짜를 입력으로 받는다.
    - code는 `FEEDBACK_COUNT_TOO_LARGE`다. condition이 atip의 `TOO_LARGE`(선언한 한도를 넘는 크기·수·비용. exit 2, retryable 아님)다. 처음 전달받은 이름은 `FEEDBACK_LIMIT_REACHED`였다. 그 이름은 atip의 code 문법에 맞지 않는다. `REACHED`는 condition이 아니고 `defineError`가 module load 때 거절한다(`atip/spec/atip-1.md` 7.2.1, `atip/approaches/typescript.md`의 "Code names") `[확인]`. 그래서 뜻이 같은 문법 안의 이름으로 바꿨고 brief도 이 이름으로 다시 승인됐다.
    - HTTP status는 429다. `Retry-After`를 싣지 않는다. outbox는 status가 아니라 envelope의 `retryable`로 가른다. `retryable: false`라 다시 보내지 않고 "반영하지 못한 기록"으로 옮긴다. 글은 거기 남는다. 다시 보내는 command로 두면 순서대로 하나씩 나가는 outbox의 맨 앞을 막아 뒤의 기록이 올라가지 못한다([0008](0008-sync-outbox-pwa.md)).
    - `FEEDBACK_UNAVAILABLE`(503, `Retry-After: 60`, retryable)은 제보를 지금 받을 수 없는 일시 장애에만 쓴다. 한도에는 쓰지 않는다. 받기는 GitHub를 부르지 않으므로 GitHub가 죽어도 이 코드가 나가지 않는다. 서버에 GitHub App의 자격이 없을 때만 나간다(제보를 받아 두고 올리지 못하는 일을 만들지 않는다).
14. **실패.** Workflow가 백오프로 다시 한다. 끝내 실패하면 행에 실패로 남고 Cron이 하루 뒤 다시 시작한다. 또뚱이에게는 "보냄"으로 보인다. 제보는 잃지 않는다.

## 받치는 기능

feedback-report.

## 버린 옵션

| 옵션 | 지금 | 이유와 근거 | 다시 볼 조건 |
|---|---|---|---|
| 기기가 GitHub를 바로 부름 | 안 씀 | token이 기기에 있게 된다 | — |
| fine-grained personal access token | 안 씀 | journey 개인에 묶이고 만료마다 바꿔야 한다. issue가 journey의 이름으로 올라온다. GitHub 문서가 App을 권한다 | App 설치가 저장소 정책에 막힌다 |
| App과 token을 둘 다 받는 설정 | 안 씀 | 같은 일에 두 길을 두지 않는다 | — |
| 요청 안에서 issue를 만들고 답하기 | 안 씀 | GitHub가 죽으면 제보를 못 받는다 | — |
| webhook으로 상태 받기 | 지금은 안 씀 | endpoint와 secret이 하나씩 는다. 목록을 열 때 읽으면 된다 | 상태를 즉시 알려야 한다 |
| 스크린샷을 GitHub에 올리기 | 안 씀 | App에 Contents 쓰기 권한이 필요하다. 권한을 Issues 하나로 둔다 | — |
| 화면을 자동으로 캡처해 첨부 | 안 씀 | 화면에 일기와 제목이 있다. 개인 자료 원칙에 어긋난다 | — |
| 오류 수집 SaaS(Sentry) | 안 씀 | 개인 자료가 제3자에게 간다. 밖으로 나가는 곳은 Google과 GitHub 둘뿐이다 | — |
| 공개 저장소의 issue | 안 씀 | 또뚱이의 글이 공개된다 | — |

## 결과

- 좋아지는 것: 또뚱이의 말이 journey가 일하는 곳에 바로 닿는다. GitHub가 죽어도 받는다. 무엇이 나가는지 또뚱이가 본다.
- 치르는 것: GitHub App을 만들고 설치하는 일이 한 번 든다. secret이 셋이다(App id, installation id, private key).
- 치르는 것: 자동 첨부에 내용이 없어서 "어느 일정에서 그랬나"를 journey가 물어야 할 때가 있다. request id로 서버 로그를 찾는다(로그에도 내용은 없다).

## journey가 정할 것

- GitHub App으로 할 것인가.
- "내가 보낸 제안"에 journey의 답글을 보일 것인가. 상태만 보이는 것을 제안한다. 답글을 보이려면 issue의 댓글을 읽어 또뚱이에게 내는 method가 는다.
- issue 저장소(이 레포인가 다른 private 저장소인가).

## 확인한 것(2026-11-26, [increment-2](../measurements/increment-2.md))

- GitHub App의 JWT(RS256)를 workerd의 WebCrypto로 서명해 installation token을 받고 issue를 만들었다. WebCrypto는 PKCS#8만 읽는다. GitHub가 주는 PKCS#1(`BEGIN RSA PRIVATE KEY`)은 읽지 못하므로(Bun에서 `Invalid keyData`) `openssl pkcs8 -topk8 -nocrypt`로 바꾼 PKCS#8을 secret으로 둔다. 어댑터는 PKCS#1을 이름을 대며 거절하고 바꿔 읽지 않는다.
- 표식 찾기는 `from-app` label의 issue 목록을 그 제보를 받은 시각(`since`)부터 page로 읽어 본문에서 찾는다. 검색 API는 색인이 늦을 수 있어 쓰지 않는다.
- 한 사람이 `반영됨`을 보는 길: 목록을 열 때 닫히지 않은 issue를 최대 10개 읽는다. 읽지 못하면 마지막 상태와 이유(`unreachable`, `refused`)를 낸다.
- Workflow는 filing을 세 step으로 한다: `authorize`(token을 메모리에 둔다. step의 결과로 남기지 않는다), `file the issue`(표식 찾기와 만들기. 결과는 issue 번호이고 Workflow가 저장해서 다시 해도 issue를 또 만들지 않는다), `keep the issue`(D1에 번호). 앞의 둘은 30초부터 두 배씩 5번 다시 하고, 그래도 안 되면 행을 `failed`로 두고 Cron이 12시간 지난 `failed`와 1시간 지난 `received`를 다시 시작한다.

## 확인하지 못한 것

- GitHub의 issue 목록이 새 issue를 얼마나 늦게 보여 주는지(`gh issue list`는 몇 초 늦었다). 늦으면 응답을 잃은 직후의 재시도가 issue를 하나 더 만들 수 있다.
- Free 플랜의 step당 CPU 한도(10 ms)에서 각 step이 도는지(`wrangler tail`은 `run` 하나의 CPU만 알려 준다: step 하나일 때 52 ms, 세 step일 때 26 ms, 둘 다 `outcome: ok`).
