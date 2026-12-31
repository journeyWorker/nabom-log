# 텔레메트리: 무엇이 어디로 가고, 어디서 보는가

네 갈래가 있다. 이벤트·오류·리플레이·웹 분석은 PostHog로, 서버 로그와 트레이스는 Cloudflare(와 로그는 PostHog)로 간다. 이벤트 이름과 속성은 `docs/agents/040-tracking-plan.md`가 정한다.

| 무엇 | 어디서 나가는가 | 어디서 보는가 |
|---|---|---|
| 이벤트(사람이 한 일, 실패) | 웹 앱 → `track.chorok.day`(프록시) → PostHog | PostHog → Product analytics, Activity |
| 화면 바뀜, 방문, 웹 vitals | 웹 앱 `$pageview` | PostHog → Web analytics |
| 앱 오류(잡히지 않은 예외, 화면이 던진 오류, 사진·갱신 실패) | 웹 앱 → 프록시 → PostHog | PostHog → Error tracking |
| 서버 오류(처리하지 못한 예외, `Error` 수준 로그) | Worker → PostHog `/capture`(`$exception`) | PostHog → Error tracking, `source = server` |
| 세션 리플레이 | 웹 앱 → 프록시 → PostHog | PostHog → Session replay |
| 서버 로그(요청마다 한 줄, 로그 JSON) | Worker → Workers Logs, 운영은 OTLP로 PostHog Logs에도 | Cloudflare → Workers & Pages → nabom-log → Observability, PostHog → Logs |
| 서버 트레이스(요청, D1, R2, 바깥 호출의 OpenTelemetry span) | Worker → Workers Traces | Cloudflare Observability → Traces |

PostHog는 OTLP 로그는 받지만 OTLP 트레이스는 받지 않는다(Cloudflare 문서의 PostHog 항목). 그래서 트레이스는 Cloudflare에 남기고, 둘은 `request_id`로 잇는다.

## 웹은 언제 PostHog를 받는가

PostHog(예외 수집 파일까지 압축 약 130 KB)는 첫 화면을 그린 뒤에 받는다. 첫 화면이 받는 파일과 겨루지 않게 하려는 것이다(`apps/web/src/app/telemetry.ts`).

- 받기 전에 일어난 일은 차례대로 기다렸다가 나간다. 이벤트와 `$pageview`의 시각은 일어난 때이고, `$identify`와 `$exception`의 시각은 나간 때다.
- 첫 화면이 그려지지 않아도 10초가 지나면 받는다. 오류가 나면 기다리지 않고 받는다. 받기 전에 아무도 잡지 않은 오류는 앱이 직접 듣고 `failure: uncaught`로 보낸다. 예외 수집 파일(`posthog-js/dist/exception-autocapture`)을 함께 받으므로 PostHog는 시작하는 순간부터 오류를 듣는다. 이 파일만 못 받으면 PostHog는 그대로 시작하고, 예외 수집을 끈 채 앱이 계속 직접 듣는다.
- 받기 전에 나간 요청에는 `X-Nabom-Session`이 없다. 앱을 열 때의 첫 읽기가 그렇다. 그 요청은 세션 id로 찾지 못하므로 `client_build`와 시각으로 찾는다.
- `$web_vitals`의 LCP·FCP·CLS는 늦게 받아도 같은 값이다. web-vitals 6.2.1이 `buffered: true`로 지난 항목을 받고, 값은 그 항목의 시각에서 나온다. INP는 받기 전에 있었던 104 ms 미만의 누름을 세지 못한다(브라우저가 남겨 두는 기준이다). 첫 화면이 그려지기 전에 떠난 방문은 값을 보내지 않는다.

## 사람을 어떻게 아는가

- PostHog의 `distinct_id`는 서버의 내부 사용자 id이고, person 속성에 이메일·표시 이름·운영자 여부가 있다. PostHog → People에서 이메일로 찾는다.
- 이메일과 이름은 person 속성에만 있다. 이벤트·서버 로그·예외에는 없다.
- 사진, 일기·한 줄·제목·메모 같은 글은 어디에도 없다. 리플레이는 입력과 모든 글을 가리고 그림을 막는다.
- 프록시는 사람의 IP를 PostHog에 넘기지 않는다(쿠키도 지운다). PostHog가 보는 주소는 Cloudflare의 것이어서 지역 분석은 거칠다. 사람의 IP는 서버 로그에도 없다.

## 웹과 서버를 잇기

웹은 모든 요청에 헤더를 붙인다.

| 헤더 | 값 | 서버 로그의 필드 |
|---|---|---|
| `X-Nabom-Client` | `<빌드>;<계약>;<standalone\|browser>` | `client_build`, `client_contract`, `client_mode` |
| `X-Request-Id` | 요청마다 새 UUID | `request_id` |
| `X-Nabom-Session` | PostHog 세션 id(PostHog를 받은 뒤부터) | `session_id` |

서버는 응답에 `x-request-id`(= `meta.requestId`)를 싣고, 로그 줄의 `server_request_id`에 적는다. 이어 보는 길:

- 실패한 쓰기 이벤트(`Sync Write Rejected` 등)의 `server_request_id` → Workers Logs에서 같은 값으로 검색 → 그 요청의 줄과, 그 요청 안에서 남긴 로그(`request_id`, `operation`이 붙는다).
- 리플레이의 세션 id → Workers Logs에서 `session_id`로 검색 → 그 방문의 요청들.
- 서버 오류(`$exception`, `source = server`)의 `request_id` → 그 요청의 로그 줄.

### 요청 로그 줄

Worker는 요청마다 한 줄을 남긴다. 개인정보는 없다: IP, 이메일, 쿠키, UA 원문, 쿼리 문자열을 쓰지 않는다(쿼리는 `observability.redactQueryString`으로도 자른다).

```json
{"message":"request","method":"POST","path":"/v1/plan-items","status":200,"duration_ms":41,
 "client_kind":"app","client_build":"a1b2c3d","client_contract":11,"client_mode":"standalone",
 "browser":"safari","os":"ios","request_id":"…","server_request_id":"req_…","session_id":"…"}
```

`status`가 401인 줄에는 `failure_code`(`AUTH_REQUIRED`, `AUTH_EXPIRED`)와 `session_cookie`(요청에 세션 쿠키가 있었는지 `true`/`false`, 값은 남기지 않는다)가 더 붙는다. `client_kind`가 `app`인 줄에서 쿠키 없이 온 401은 기기에서 로그인이 없어진 것이고, 쿠키를 갖고 온 401은 서버의 세션이 끝났거나 없는 것이다. `client_kind`가 `none`인 줄은 이렇게 읽지 않는다. 토큰으로 오는 CLI·MCP의 401은 쿠키가 없는 것이 보통이다.

`browser`는 `edge, opera, samsung, firefox, chrome, safari, other`, `os`는 `ios, android, windows, macos, chromeos, linux, other`이다. 헤더가 없는 요청(curl, CLI, MCP)은 `client_kind: "none"`이다.

## 자주 하는 조회

Cloudflare Workers Observability(대시보드 → Query builder)에서 필터를 `message = request`로 하고:

- 설치한 앱에서만 실패하는가: `status >= 500`을 `client_mode`로 묶어 센다.
- 새 빌드에서 늘었는가: `status >= 500`을 `client_build`로 묶는다.
- 느린 요청: `duration_ms`의 p95를 `path`로 묶는다.
- 옛 앱이 남아 있는가: `status = 422`를 `client_contract`로 묶는다(`CLIENT_UNSUPPORTED`).

터미널에서는 `cf observability tail`을 쓴다(personal 프로필, 운영 Worker 이름 `nabom-log`). 이벤트가 한 줄에 하나씩 나오고, 로그 줄의 필드는 `source`에 있다:

```
node_modules/.bin/cf observability tail --worker nabom-log --profile personal \
  | jq -c '.source | select(type == "object" and .message == "request" and .status >= 500)'
```

PostHog에서는:

- 어떤 일이 얼마나: Product analytics → Insights → 이벤트 `Plan Created` 등, `display_mode`나 `app_build`로 쪼갠다.
- 사람 하나의 하루: People → 이메일로 찾기 → Activity.
- 막힌 곳: Error tracking(서버 것은 `source = server`), 실패 이벤트 `Sync Write Rejected`를 `error_code`로 묶는다.
- 화면 하나가 어땠는지: Session replay에서 `distinct_id`로 거른다.
- 로그: Logs에서 `request_id`로 검색.

## 배포와 설정

값은 PostHog 프로젝트(776077, US)의 공개 값 셋이다: `POSTHOG_KEY`(ingest 키), `POSTHOG_HOST`(`https://us.i.posthog.com`), `POSTHOG_PROXY`(`https://track.chorok.day`). 환경 변수나 레포 루트 `.env`(워크트리에서는 메인 체크아웃의 `.env`)에서 읽는다(`tools/lib/posthog-env.ts`). 키가 없으면 텔레메트리가 꺼진다: 웹 빌드는 아무것도 보내지 않고, Worker는 예외를 보고하지 않는다.

1. 프록시: `bun run deploy:track`이 `track.chorok.day`(custom domain, `apps/track`)에 새 버전을 올린다. 확인: `curl -s -o /dev/null -w '%{http_code}\n' https://track.chorok.day/static/array.js`가 200, `curl -s -X POST 'https://track.chorok.day/flags/?v=2' -d '{"api_key":"<키>","distinct_id":"x"}'`가 PostHog의 JSON을 돌려준다.
2. 로그 목적지(한 번): `bun run setup:posthog-logs`가 Cloudflare Observability 목적지 `posthog-logs`(OTLP, 키는 `Authorization` 헤더)를 만든다. 운영 Worker의 설정(`apps/api/cloudflare.config.ts`)이 이 이름을 쓰므로 `deploy:prod` 전에 있어야 한다.
3. 웹과 Worker: `bun run deploy:dev`, `bun run deploy:prod`. 웹 빌드가 키·프록시 주소·빌드(커밋)를 번들에 넣고, Worker 빌드가 같은 곳에서 읽은 `POSTHOG_KEY`·`POSTHOG_HOST`를 Worker의 변수로 넣는다(`apps/api/cloudflare.config.ts`).

dev Worker의 웹 빌드도 PostHog에 보낸다. 같은 프로젝트에서 `is_dev = true`로 거른다(별도 프로젝트는 만들지 않았다). 로컬 개발 서버(`vp dev`)와 테스트는 보내지 않는다.

롤백: 프록시는 앞 버전에 트래픽을 다시 100% 주거나(`bun run deploy:track`이 올리기 전에 그 명령을 출력하고 `.deploy-bookmarks.log`에 적는다) Worker를 지워서 끈다(앱은 이벤트만 잃고 그대로 돈다). 운영 Worker의 PostHog 로그 전송은 `apps/api/cloudflare.config.ts`의 `logs.destinations`를 지우고 배포한다.

## 확인되지 않은 것

- 로그 목적지(`posthog-logs`)로 로그가 실제로 들어오는지는 보지 못했다.
- Workers Observability의 쿼리 빌더에서 JSON 로그의 필드 이름이 어떻게 보이는지(접두사가 붙는지)는 배포 뒤에 확인한다. 위 조회 예는 필드 이름이 줄의 키 그대로라고 가정한다.
- `cf observability tail`이 내보내는 이벤트의 모양(`source`, `$workers.cpuTimeMs`)은 dev Worker의 요청과 cron에서 받아 보았다(2026-12-22). 운영 Worker에서는 아직 받아 보지 않았다. 위 명령과 `tools/perf/tail-*.py`가 이 모양에 기댄다.
- 서버 예외의 `$exception`이 PostHog Error tracking에서 스택 줄(minify된 번들의 위치)을 어떻게 보여 주는지는 보지 못했다.
