# 운영 나봄로그가 느린 이유: Worker와 D1의 자리, 첫 화면의 500 ms

2026-12-20에 "요새 사이트 로딩이 느리다"는 지적(지시 242항)을 받고 운영(`nabom.chorok.day`)을 쟀다. 숫자는 운영 Workers Logs와 Workers Traces(보관 7일, 2026-12-13~12-20), PostHog `$web_vitals`(45일), 이 맥의 한국 회선(`loc=KR`)에서 보낸 `curl`에서 읽었다.

## 결론

1. **운영 API 요청 하나에 서버 안에서만 0.4~0.6초가 든다.** 그중 대부분은 D1 왕복이다. D1 문장 자체는 0.06~0.3 ms인데 D1 호출 span은 중앙값 약 0.11초이고, 로그인한 요청은 D1을 4~6번 차례로 부른다.
2. **운영 Worker는 SIN에서 돌고 운영 D1 primary는 SIN에 없다.** `placement.region`이 `aws:ap-southeast-1`이어서 응답마다 `cf-placement: remote-SIN`이 붙는다. 운영 D1 span의 `served_by_colo`는 2026-12-15 16:22 UTC까지 ICN, 그 뒤로 KIX다. 보관된 7일 동안 SIN은 한 번도 없다. 이 설정은 dev D1(SIN)을 기준으로 정했고(`insights-latency.md`), 운영 D1도 SIN이라고 가정했다.
3. **두 사람의 요청은 한국이 아닌 미국 서부 colo로 들어온다.** 또뚱이의 Android(Korea Telecom)와 이 측정의 맥 모두 SEA(가끔 LAX)로 들어온다. 그래서 요청은 한국에서 SEA, SEA에서 SIN, SIN에서 KIX를 차례로 거친다.
4. **고친 것:** 운영 `env.production.placement.region`을 `aws:ap-northeast-3`(오사카, KIX 근처)로 바꿨다. dev는 D1이 SIN이므로 그대로 둔다.
5. **앱을 열 때마다 첫 화면의 틀이 0.5초 더 머문다.** `/_app` 라우트는 `pendingMs: 0`으로 기다림 화면(`AppPending`)을 바로 그린다. 그런데 TanStack Router는 한 번 그린 기다림 화면을 `defaultPendingMinMs`(500 ms) 동안 붙잡는다. 기기에 남은 읽기로 사람을 바로 알아도 목록은 그 뒤에 그려진다. `pendingMinMs: 0`을 주어 사람을 읽는 즉시 화면이 바뀌게 고쳤다. 이 설정은 처음 커밋(2026-11-28)부터 있었다.

## 숫자

### 서버 (Workers Logs의 요청 줄 `duration_ms`, 7일)

| 요청 | 건수(표본) | 중앙값 ms | p90 ms |
|---|---|---|---|
| `QUERY /v1/plan-items` | 610 | 398 | 468 |
| `QUERY /v1/plan-series/expand` | 270 | 499 | 669 |
| `QUERY /v1/stickers` | 250 | 438 | 665 |
| `QUERY /v1/days` | 160 | 420 | 588 |
| `GET /v1/whoami` | 70 | 475 | 865 |
| `QUERY /v1/weather-days` | 70 | 1265 | 1446 |

`QUERY /v1/plan-items` 표본 24건의 trace를 열어 D1 span을 셌다.

| 구간 | D1 primary | 요청당 D1 호출 | D1 span 중앙값 ms | 요청 시간 범위 ms |
|---|---|---|---|---|
| 12-13 ~ 12-15 16:22 UTC | ICN | 4~5 | 118 | 462~631 |
| 12-15 16:22 UTC ~ 12-20 | KIX | 4~6 | 107 | 368~843 |

같은 trace에서 `sql_duration_ms`는 0.06~0.28 ms였다. 그래서 D1 span 시간의 대부분은 SIN과 ICN 또는 KIX 사이의 네트워크 왕복이다. 앞선 dev 측정(`insights-latency.md`)에서는 Worker와 D1이 같은 SIN에 있을 때 D1 한 번이 약 10 ms였다.

### edge (Workers Traces의 `time_to_first_byte_ms`, `QUERY` 요청)

| 구간 | 중앙값 ms | p90 ms |
|---|---|---|
| D1 ICN 기간 | 483 | 1231 |
| D1 KIX 기간 | 480 | 1348 |

D1이 ICN에서 KIX로 옮긴 뒤에도 중앙값은 같다. 그래서 최근 일주일 안의 서버 지연 변화는 크지 않다. 느린 원인은 처음부터 있던 자리 설정이다.

### 클라이언트

- 이 맥의 한국 회선(`loc=KR`)에서 `curl https://nabom.chorok.day/v1/status`(D1 없음)는 3번 모두 0.92~1.30초였다. `cdn-cgi/trace`는 `loc=KR`, `colo=SEA`였다.
- 첫 HTML은 Cloudflare 캐시 HIT이고 TTFB가 0.42~0.55초다. 서비스 워커가 설치된 기기에서는 HTML과 JS를 기기 캐시에서 읽는다(precache 135개, 2.4 MB, 그중 `libheif` wasm 0.47 MB, `ui` 묶음 0.35 MB br).
- PostHog `$web_vitals`(Android, `app_build`별 중앙값)에서 LCP는 12-06 이전 빌드에서 0.5~0.85초, `f82497b8`(12-06) 이후 빌드에서 1.5~1.8초다(`41d20c92`: 표본 29, LCP 1540, FCP 852). 느린 경우의 LCP 요소는 하루 목록의 항목 글(`span.line-clamp-2.text-body`)이고, `timeToFirstByte`는 0.1초 안팎, `elementRenderDelay`가 1.1~1.7초다. 문서는 빨리 받았지만 목록이 늦게 그려진다는 뜻이다.
- 이 오름은 빌드 회귀가 아니다. LCP 요소별로 나누면 목록 항목이 LCP인 열기는 12-06 전후 모두 중앙값 1.6~1.9초이고, 머리 제목(`h2`)이 LCP인 열기는 0.6~0.7초다. 목록 항목이 LCP인 열기가 31번 중 6번에서 52번 중 29번으로 늘어서 전체 중앙값이 올랐다. 하루에 적은 일이 많아져 항목 글이 화면에서 가장 큰 요소가 된 날이 늘었다.

### 첫 화면 (dev Worker와 mock 개발 서버, WebKit, 2026-12-20)

dev Worker에 QA 사람(`perf242a`, 또뚱이)을 시드하고 `/`를 열어 머리 제목(`h2.text-title`)과 첫 목록 항목이 DOM에 생기는 시각, `/v1` 요청의 시작과 끝을 쟀다.

| 열기 | 제목 ms | 첫 항목 ms | 첫 `/v1` 요청 시작 ms |
|---|---|---|---|
| 처음(기기에 읽기 없음) | 852 | 2009 | 404 (`whoami`) |
| 다시 열기 1 | 641 | 1270 | 1284 |
| 다시 열기 2 | 749 | 1321 | 1339 |
| 다시 열기 3 | 714 | 1287 | 1309 |

다시 열 때는 항목이 첫 `/v1` 요청보다 먼저 그려진다. 그래서 목록은 네트워크를 기다리지 않는다. 제목과 항목 사이 0.57~0.63초는 앱 안에서 생긴다.

mock 개발 서버(`dev:mock`)에서 `pendingMinMs`만 바꿔 다시 열기를 6번씩 쟀다.

| 설정 | 제목에서 첫 항목까지 ms (6번) | 중앙값 |
|---|---|---|
| 기본(500 ms) | 629, 629, 701, 646, 749, 640 | 643 |
| `pendingMinMs: 0` | 171, 219, 197, 189, 155, 357 | 193 |

## 다시 재는 법

```sh
# 어디서 도는지: remote-KIX 이어야 한다
curl -sD - -o /dev/null https://nabom.chorok.day/v1/status | grep -i cf-placement
# 서버 시간과 D1 왕복: cf o11y telemetry query (레포 루트, personal 프로필)
#   cloudflare-workers 데이터셋, message = request, path별 median(duration_ms)
#   otel 데이터셋, name = d1_all, served_by_colo별 median(durationMS)
```

- D1 span 통계에는 `*/10` cron의 D1 호출도 섞인다. 배치(placement)는 `scheduled()`에 적용되지 않으므로 요청의 D1 왕복은 요청 trace에서 따로 센다.
- D1 primary가 다시 옮겨 가면(`served_by_colo`가 바뀌면) 이 설정도 함께 옮긴다.
- 첫 화면은 dev Worker에 `bun run dev:seed-qa --run <id> --only ttottungi`로 사람을 만들고 `POST /api/qa/login` 뒤 `/`를 다시 열며, 제목과 목록 항목이 DOM에 생기는 시각을 `MutationObserver`로 잰다.
