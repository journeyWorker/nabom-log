# 0015. 관측, 비용, 개인 자료

상태: 제안(2026-11-25에 고침). 근거: 원칙은 지정("개인 자료는 수집하지 않는다, 자동으로 바뀌는 것은 없다". Main이 전달한 journey의 원칙). 방법은 제안.

## 맥락

나봄로그가 담는 것은 전부 개인 자료다: 일기, 감정, 사진, 무엇을 계획하고 무엇을 하지 않았는지.

운영자는 journey 한 사람이다. 장애가 나면 "무슨 일이 있었나"를 혼자 찾아야 한다. 찾는 데 필요한 것과 남기지 않을 것 사이에 선을 그어야 한다.

비용은 0원에 가깝게 시작한다. Cloudflare 무료 요금제의 한도 `[확인: 2026-11-24]`.

| 자원 | 무료 한도 | 출처 |
|---|---|---|
| Worker | 하루 100,000 요청, 호출당 CPU 10 ms, subrequest 50개 | https://developers.cloudflare.com/workers/platform/limits/ |
| D1 | 하루 읽기 500만 행, 쓰기 10만 행(index도 행으로 센다), DB당 500 MB, 호출당 query 50개 | https://developers.cloudflare.com/d1/platform/limits/ , https://developers.cloudflare.com/d1/platform/pricing/ |
| R2 | 10 GB-월, class A 100만, class B 1,000만, egress 무료 | https://developers.cloudflare.com/r2/pricing/ |
| Workflows | 하루 3,000 step, step당 CPU 10 ms, 상태 보존 3일 | https://developers.cloudflare.com/workflows/reference/limits/ |
| Workers Logs | 2026-11-30까지 하루 200,000건, 보존 3일. 2026-12-01부터 하루 0.5 GB 수집, 보존 7일. 한도에 닿으면 그날의 수집이 멈춘다 | https://developers.cloudflare.com/workers/observability/logs/workers-logs/ , https://developers.cloudflare.com/observability/pricing/ |

2026-12-01부터 Workers Logs와 Workers Traces가 수집 한도 하나를 나눠 쓴다(https://developers.cloudflare.com/observability/pricing/). Cloudflare가 자동으로 남기는 invocation log는 fetch 요청의 method와 URL을 담는다(https://developers.cloudflare.com/workers/observability/logs/workers-logs/).

## 결정

1. **로그는 요청마다 한 줄 JSON이다.** Workers Logs에 남는다. port wrapper가 쓴다. module 코드는 로그를 직접 쓰지 않는다. Cloudflare의 invocation log는 끈다(`observability.logs.invocation_logs: false`). 요청 URL의 경로(`/v1/days/2026-11-25`의 날짜, item의 id)가 로그에 남지 않게 하기 위해서다. 읽기의 조건은 QUERY의 body에 있어 URL에 실리지 않는다([0003](0003-one-declaration-three-surfaces.md)).

| 남기는 것 | 남기지 않는 것 |
|---|---|
| request id, operation 이름, 표면(http, mcp), 사람의 해시, 결과(ok, failure code), journal `seq`, 걸린 시간, CPU 시간, 앱 build | 입력과 출력의 내용, `where`의 값, 제목, 일기, 한 줄, 감정, 사진 key, 이메일, cookie, token, IP |

2. **로그의 Schema에 자유 글 필드가 없다.** 값은 열거형, 숫자, id뿐이다. defect의 원인은 error의 이름과 stack만 남기고 message를 남기지 않는다(message에 입력이 섞일 수 있다).
3. **사람의 해시**는 user id를 secret `LOG_HASH_KEY`로 HMAC한 앞 8자다. 로그만으로 사람을 알 수 없고, journey는 한 사람의 요청을 이어 볼 수 있다. 이 키는 다른 데 쓰지 않는다.
4. **trace 내보내기는 끈다.** span 이름은 붙인다(`<port>.<method>`). 켜면 OpenTelemetry backend로 간다.
5. **밖으로 나가는 호출은 둘이다.** Google(로그인)과 GitHub(제보). 분석 도구, 오류 수집 SaaS, 광고, 외부 font와 CDN을 넣지 않는다. font는 같은 출처에서 내보낸다.
6. **기기에서 모으는 것.** 최근 failure 5개의 code와 request id를 기기 안에만 둔다. 제보에 붙일 때 또뚱이가 본다([0013](0013-feedback-to-github.md)).
7. **재는 것은 셋이다.** 대표 operation 세 개의 CPU 시간(로그에서), 기기의 올리지 못한 기록 수와 가장 오래된 것의 나이(제보 첨부로만), 제보가 issue가 되기까지의 시간(`feedback` 행에서). 사용 빈도, 머문 시간, 화면 흐름을 재지 않는다.
8. **운영자는 내용을 읽지 않는다.** 다른 사람의 기록을 읽는 method가 없다. D1을 직접 여는 것은 장애 때뿐이고, 그것은 약속이지 장치가 아니다(journey는 DB의 주인이다).
9. **무료 요금제로 시작한다.** 증분 0에서 CPU 시간을 잰다. 대표 operation의 p99가 7 ms를 넘으면 유료(월 $5)로 간다. 유료도 쓰지 않기로 하면 Vercel Hobby로 옮긴다. 그 조건과 바뀌는 것은 [0016](0016-runtime-and-alternatives.md)에 있다.
10. **자동으로 바뀌는 것은 없다.** Cron과 Workflow는 또뚱이의 journal에 event를 쓰지 않는다([0012](0012-durable-execution.md)).
11. **계정 삭제.** 또뚱이가 요청하면 `PurgeAccount`가 그 사람의 projection·운영 표·`auth_*` 행, R2 객체, journal 행을 지운다. journal의 append-only trigger는 `purges` 표식이 있는 owner의 삭제만 통과시킨다([0004](0004-journal-and-projections.md)). 남는 것은 `purges`의 user id와 시각뿐이다. 주간 백업의 사본은 8주 안에 사라진다.

예상 사용량(두 사람으로 시작할 때). 사람 수는 구조의 제한이 아니라 이 표의 입력이다.

| 자원 | 예상 | 한도 대비 |
|---|---|---|
| Worker 요청 | 하루 약 1,000 | 1% |
| D1 쓰기 | command 400개 × 약 15행(index 포함) = 하루 6,000행 | 6% |
| D1 크기 | 사람당 연 약 70 MB(index와 projection 포함 추정) × 2명 = 연 140 MB | 약 3.5년에 한도 |
| R2 | 한 사람이 하루 3장이면 연 2.6 GB. 1장이면 0.9 GB, 10장이면 8.8 GB([0010](0010-photo-pipeline.md)) | 3장이면 약 4년에 한도 |
| Workers Logs | 하루 1,000건, 약 0.5 MB | 0.5% (12월부터 0.1%) |

사람이 늘면: 10명이면 첫 해에 D1(연 0.7 GB)과 R2(연 13 GB)의 무료 한도를 넘는다. Workers Paid(월 $5)에서 D1은 DB당 10 GB, R2는 GB-월 $0.015다 `[확인: 2026-11-25. https://developers.cloudflare.com/d1/platform/limits/ , https://developers.cloudflare.com/r2/pricing/]`. 100명이면 D1 DB 하나의 10 GB에 1–2년이고 그때 저장을 사람별로 나눈다([0007](0007-d1-drizzle-storage.md)). 사진 장수에는 한도가 없다. 무료를 넘는 사진은 100 GB에 월 $1.35다.

## 받치는 기능

모든 기능의 "개인 자료는 수집하지 않는다". feedback-report의 자동 첨부.

## 버린 옵션

| 옵션 | 지금 | 이유와 근거 | 다시 볼 조건 |
|---|---|---|---|
| Sentry 같은 오류 수집 SaaS | 안 씀 | 화면과 입력의 조각이 제3자에게 간다 | — |
| 사용 분석(page view, event) | 안 씀 | 수집하지 않는다(원칙) | — |
| 요청과 응답의 body를 로그에 | 안 씀 | 내용이 전부 개인 자료다 | — |
| trace 내보내기 | 안 씀 | 2026-12-01부터 로그와 수집 한도를 나눠 쓴다. eevee의 Worker도 URL에 자격 증명이 섞인다는 이유로 껐다(`eevee/packages/deploy/workers/asc-review-webhook/wrangler.jsonc`) | 로그만으로 원인을 못 찾는 장애가 난다 |
| Logpush로 R2에 오래 보관 | 지금은 안 씀 | 유료 기능이다 `[기억]`. 보존 기간(12월부터 7일)이면 제보를 받고 찾기에 충분하다 `[INFERENCE]` | 보존 기간이 지난 일을 찾아야 했다 |
| Analytics Engine에 지표 쌓기 | 지금은 안 씀 | 재는 것이 셋이고 로그에서 나온다 | 추세를 봐야 한다 |
| 처음부터 유료 요금제 | 열려 있음 | 재 보지 않았다. 월 $5는 작지만 필요한지 모른다 | 증분 0의 측정([0016](0016-runtime-and-alternatives.md)) |
| 기기에서 암호화해 서버가 내용을 못 읽게(E2EE) | 지금은 안 씀 | 서버 use case가 판정한다는 구도와 맞지 않는다(완료율, 옮김 chain을 서버가 계산한다). 키를 잃으면 기록을 잃는다 | 또뚱이가 journey도 읽지 못하기를 원한다 |

## 결과

- 좋아지는 것: 로그와 제보가 새도 또뚱이의 기록은 새지 않는다. 비용이 0원에서 시작한다.
- 치르는 것: 장애 때 "무슨 내용이었나"를 로그에서 알 수 없다. request id와 code, `seq`로 찾고, 모자라면 또뚱이에게 묻는다.
- 치르는 것: 로그 보존이 짧다(11월까지 3일, 12월부터 7일).
- 한계: journey는 D1과 R2의 주인이라 기술로는 읽을 수 있다. "운영자는 읽지 않는다"는 method가 없다는 것과 journey의 약속으로 지킨다.

## journey가 정할 것

- 무료로 시작할 것인가, 유료로 시작할 것인가. CPU가 넘으면 월 $5를 쓸 것인가, Vercel로 옮길 것인가. 무료로 시작하고 넘으면 $5를 제안한다.
- 운영자가 다른 사람의 기록을 읽는 method를 두지 않는 것에 동의하는가.

## 확인하지 못한 것

- Effect 4, better-auth, drizzle을 올린 Worker가 요청 하나에 쓰는 CPU 시간. 가장 큰 위험이다. 증분 0에서 가장 먼저 잰다.
- `invocation_logs: false`로 끈 뒤에도 uncaught exception의 log에 요청 URL이 실리는지. 증분 0에서 dev Worker의 로그를 열어 확인한다.
