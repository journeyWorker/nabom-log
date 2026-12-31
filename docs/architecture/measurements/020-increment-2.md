# 증분 2(제보)의 실측

대상은 dev Worker와 진짜 GitHub다.

제보를 진짜 Cloudflare와 진짜 GitHub에서 한 번 돌려 본 결과다. 해석과 결정은 [0013](../adr/0013-feedback-to-github.md)에 있다.

## 무엇을 어디서 돌렸나

- Worker `nabom-log-dev`(workers.dev, 버전 `01412fad`(처음)과 `1fb0498e`(filing을 세 step으로 나눈 뒤)), D1 `nabom-log-dev`, Workflow `nabom-log-jobs-dev`. wrangler 4.164.0. 2026-11-26에 한국에서 요청했다.
- GitHub는 App `nabom-log-feedback`(설치 하나, `journeyWorker/nabom-log-private`, 권한 issues 쓰기와 metadata 읽기)다. 저장소는 private이다. 자격은 dev Worker의 secret 세 개(`GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY`)와 var 하나(`GITHUB_REPOSITORY`)다. 키는 PKCS#8이다.
- 로그인은 `tools/dev-session.ts`가 만든 세션이고, 확인은 `tools/dev-feedback.ts`가 HTTP로 한다. 보내는 글은 모두 `[test]`로 시작하고, 만들어진 issue는 `gh`로 닫았다(제목은 `제안: [test] 제보 실측 …`, 저장소의 #24–#27. #24는 첫 시도가 GitHub 목록의 지연 때문에 issue를 못 찾고 끝나서 손으로 닫았다).
- CPU와 wall은 `wrangler tail --format json`의 `cpuTime`과 `wallTime`(ms)이다.

## 확인 결과

| 항목 | 결과 |
|---|---|
| 로그인 없는 `POST /v1/feedback-reports` | 401 |
| 글이 공백뿐인 제보 | 400 `INPUT_INVALID` |
| 제보를 보냄 | 200 `sent`. 같은 key로 다시, 다른 key로 같은 id를 보내도 200이고 같은 제보다 |
| Workflow가 issue를 만듦 | 통과. 제보에서 목록의 `delivered`까지 1.6–5.2초(2초마다 물었다) |
| issue 하나 | 같은 제보의 표식(`<!-- nabom-feedback:fbk_… -->`)이 든 issue가 하나다. bot(`app/nabom-log-feedback`)이 만들었다 |
| label | `from-app`, `kind:idea`. 저장소에 없던 label이라 issue를 만들면서 GitHub가 만들었다 |
| 본문 | 글, 화면 pattern, 앱·기기, 올리지 못한 기록 수, 최근 실패, `사용자 A`, 표식. 이메일과 이름과 계정 id가 없다 |
| issue를 닫음 | 목록이 `done`으로 읽는다(닫은 직후 한 번에) |

## 시간과 CPU

처음 배포(`01412fad`, filing이 step 하나):

| 요청 | CPU ms | wall ms |
|---|---|---|
| `POST /v1/feedback-reports`(받기) | 17–27 | 1140–2391 |
| 같은 제보를 다시 받기 | 17–18 | 1140–1665 |
| `GET /v1/feedback-reports`(issue를 읽음) | 11–32 | 755–1397 |
| Workflow의 filing(RPC) | 52 | 1868 |

filing을 세 step으로 나눈 뒤(`1fb0498e`): step 1 `authorize`(JWT 서명과 installation token을 isolate의 메모리에 둠, 결과 없음), step 2 `file the issue`(표식 찾기와 issue 만들기, 결과 `{ number }`), step 3 `keep the issue`(D1에 번호 쓰기). token은 step의 결과로 남기지 않는다(Workflow의 상태는 저장된다).

| 요청 | CPU ms | wall ms |
|---|---|---|
| `POST /v1/feedback-reports`(받기, 갓 배포한 isolate) | 20–47 | 1073–2229 |
| `GET /v1/feedback-reports`(issue를 읽음) | 18–26 | 1244–1308 |
| Workflow의 `run` 전체(세 step) | 26 | 1698 |

- 받기의 wall이 1–2초인 것은 D1 호출이 대륙을 건너기 때문이다([increment-9](030-increment-9.md)와 같다). CPU는 다른 쓰기와 같은 크기다. 배포 직후의 첫 요청들이라 처음 표보다 크다.
- `wrangler tail`은 CPU를 Workflow의 `run` 한 번에 하나로만 알려 준다. 세 step은 한 `run`에서 이어 돌았고, Worker 안에서는 CPU를 잴 시계가 없다. 그래서 step마다의 CPU는 읽지 못한다. `run` 전체는 26 ms로, step 하나였을 때의 52 ms보다 작다. 둘 다 표본이 하나이고 isolate의 상태(차가운지)가 같다는 보장이 없어서 "나눈 효과"라고 말할 수는 없다.
- Free 플랜의 step당 CPU 한도(10 ms)에 각 step이 드는지는 확인하지 못했다. 세 step의 합이 26 ms이므로 RSA 서명이 든 step이 가장 크다고 추정할 뿐이다. 두 번 모두 `outcome: ok`였다.

## 확인하지 못한 것

- Android에 설치한 앱에서 보낸 제보가 issue로 뜨는 것(사람 손이 필요하다).
- GitHub가 끊긴 때와 끝내 실패한 때는 진짜 GitHub로 보지 못했다(메모리 속 GitHub로 테스트한다. `apps/api/test/feedback.test.ts`).
- Workflow의 재시도 간격(30초부터 두 배씩, 5번)이 실제로 도는 것. step 사이에서 isolate가 바뀌어도 token이 다시 발급되는 것(메모리에 없으면 step 2가 직접 받는다. 테스트하지 않았다).
- Cron이 `failed` 제보를 하루 뒤 다시 시작하는 것(테스트는 시계를 옮긴다).
- 표식 찾기는 GitHub의 검색 API가 아니라 `from-app` label의 issue 목록(`since`부터)이다. 방금 만든 issue가 `gh issue list`에는 몇 초 늦게 나왔다. 같은 지연이 API의 목록에도 있는지 재지 않았다. 있다면 응답을 잃은 직후의 재시도가 issue를 못 찾고 하나 더 만들 수 있다.
