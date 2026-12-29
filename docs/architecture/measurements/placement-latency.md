# 운영 나봄로그가 느린 이유: Worker와 D1의 자리, 첫 화면의 500 ms

사용자의 요청(2026-12-20): 사이트 로딩이 느린 원인을 찾는다. 그래서 운영(`nabom.chorok.day`)을 쟀다. 숫자는 운영 Workers Logs와 Workers Traces(보관 7일, 2026-12-13~12-20), PostHog `$web_vitals`(45일), 이 맥의 한국 회선(`loc=KR`)에서 보낸 `curl`에서 읽었다.

## 결론

1. **운영 API 요청 하나에 서버 안에서만 0.4~0.6초가 든다.** 그중 대부분은 D1 왕복이다. D1 문장 자체는 0.06~0.3 ms인데 D1 호출 span은 중앙값 약 0.11초이고, 로그인한 요청은 D1을 4~6번 차례로 부른다.
2. **운영 Worker는 SIN에서 돌고 운영 D1 primary는 SIN에 없다.** `placement.region`이 `aws:ap-southeast-1`이어서 응답마다 `cf-placement: remote-SIN`이 붙는다. 운영 D1 span의 `served_by_colo`는 2026-12-15 16:22 UTC까지 ICN, 그 뒤로 KIX다. 보관된 7일 동안 SIN은 한 번도 없다. 이 설정은 dev D1(SIN)을 기준으로 정했다(`insights-latency.md`). 운영 D1도 SIN이라고 가정했던 것으로 본다[INFERENCE: 설정 커밋에 운영 D1 위치를 잰 기록이 없다].
3. **이 맥의 요청은 한국이 아닌 미국 서부 colo로 들어온다.** 이 맥의 한국 회선은 SEA(가끔 LAX)로 들어온다. Android를 쓰는 사용자의 기기도 SEA로 들어왔다는 것은 앞 세션이 운영 Workers Logs에서 읽은 것이고 원자료 경로를 남기지 않았다[INFERENCE]. iPhone을 쓰는 사용자의 기기는 재지 않았다. 그래서 이 맥의 요청은 한국에서 SEA, SEA에서 SIN, SIN에서 KIX를 차례로 거친다.
4. **고친 것 하나(서버):** 운영 `env.production.placement.region`을 `aws:ap-northeast-3`(오사카, KIX 근처)로 바꿨다(#115). dev는 D1이 SIN이므로 그대로 둔다. 코드에서 바꿨고 운영에는 아직 없다(2026-12-21 확인: 운영 응답이 아직 `remote-SIN`). 서버 답이 오는 시각, 처음 여는 열기, 31일 뒤 열기를 당길 것으로 본다[INFERENCE]. 따뜻한 다시 열기의 첫 그림은 서버를 기다리지 않으므로(아래 "첫 화면") 이 변경과 상관없다. 배포 뒤 다시 재기 전에는 줄어든 양을 모른다.
5. **고친 것 둘(첫 화면):** 앱을 열 때마다 첫 화면의 틀이 0.5초 더 머물렀다. `/_app` 라우트는 `pendingMs: 0`으로 기다림 화면(`AppPending`)을 바로 그린다. 그런데 TanStack Router는 한 번 그린 기다림 화면을 `defaultPendingMinMs`(500 ms) 동안 붙잡는다. 기기에 남은 읽기로 사람을 바로 알아도 목록은 그 뒤에 그려진다. `pendingMinMs: 0`을 주어 사람을 읽는 즉시 화면이 바뀌게 고쳤다(#118, D143). 이 설정은 처음 커밋(2026-11-28)부터 있었다. 매일 하는 따뜻한 다시 열기에서 줄어드는 것은 이 0.5초다. 이것도 운영에는 아직 없다(2026-12-21 확인).
6. **고친 것 셋(처음 여는 열기의 빈 화면):** 앱의 스타일시트가 첫 그림을 붙잡아 Fast 3G에서 처음 열면 흰 화면이 수 초 섰다. 종이색을 첫 바이트부터 칠하고 스타일시트가 첫 그림을 막지 않게 했다(PR 120, D143). 쓸 수 있는 화면이 오는 시각은 그대로이고 빈 화면만 정리한다. 운영에는 아직 없다.
7. **느린 로딩이 다 풀린 것은 아니다.** 아래 "남은 것"이 그대로 있다. 배포 뒤 `cf-placement: remote-KIX`와 Android 따뜻한 열기의 LCP 중앙값을 다시 재서 판정한다. 기준은 12-06 이전 중앙값 0.5~0.85초다.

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

같은 trace에서 `sql_duration_ms`는 0.06~0.28 ms였다. 그래서 D1 span 시간의 대부분은 SIN과 ICN 또는 KIX 사이의 네트워크 왕복으로 본다[INFERENCE: span에서 SQL 시간을 뺀 나머지를 왕복으로 읽었다]. 앞선 dev 측정(`insights-latency.md`)에서는 Worker와 D1이 같은 SIN에 있을 때 D1 한 번이 약 10 ms였다.

### edge (Workers Traces의 `time_to_first_byte_ms`, `QUERY` 요청)

| 구간 | 중앙값 ms | p90 ms |
|---|---|---|
| D1 ICN 기간 | 483 | 1231 |
| D1 KIX 기간 | 480 | 1348 |

D1이 ICN에서 KIX로 옮긴 뒤에도 중앙값은 같다. 그래서 최근 일주일 안의 서버 지연 변화는 크지 않다. 느린 원인은 처음부터 있던 자리 설정으로 본다[INFERENCE: 자리 설정 전의 운영 기록은 보관 기간 밖이다].

### 클라이언트

- 이 맥의 한국 회선(`loc=KR`)에서 `curl https://nabom.chorok.day/v1/status`(D1 없음)는 3번 모두 0.92~1.30초였다. `cdn-cgi/trace`는 `loc=KR`, `colo=SEA`였다.
- 첫 HTML은 Cloudflare 캐시 HIT이고 TTFB가 0.42~0.55초다. 서비스 워커가 설치된 기기에서는 HTML과 JS를 기기 캐시에서 읽는다(precache 135개, 2.4 MB, 그중 `libheif` wasm 0.47 MB, `ui` 묶음 0.35 MB br).
- PostHog `$web_vitals`(Android, `app_build`별 중앙값)에서 LCP는 12-06 이전 빌드에서 0.5~0.85초, `f82497b8`(12-06) 이후 빌드에서 1.5~1.8초다(`41d20c92`: 표본 29, LCP 1540, FCP 852). 느린 경우의 LCP 요소는 하루 목록의 항목 글(`span.line-clamp-2.text-body`)이고, `timeToFirstByte`는 0.1초 안팎, `elementRenderDelay`가 1.1~1.7초다. 문서는 빨리 받았지만 목록이 늦게 그려진다는 뜻이다.
- 목록 항목이 LCP인 열기만 보면 12-06 전후 모두 중앙값 1.6~1.9초이고, 머리 제목(`h2`)이 LCP인 열기는 0.6~0.7초다. 목록 항목이 LCP인 열기가 31번 중 6번에서 52번 중 29번으로 늘어서 전체 중앙값이 올랐다. 그래서 오름의 대부분은 LCP 요소가 바뀐 데서 온 것으로 보인다. 하루에 적은 일이 많아져 항목 글이 가장 큰 요소가 된 날이 늘었다는 해석은 항목 수 자료 없이 한 추정이다[INFERENCE]. 12-05~12-06의 화면 전환 커밋(1a42bb2c, 1be5761a)도 같은 때 들어왔다. 다만 앱을 처음 그릴 때는 전환을 쓰지 않는다(13d092ca 이후 `fromLocation === undefined`이면 `false`, 운영 태그 2026.12.06-5부터 모두 그렇다). 전환이 LCP에 준 영향은 따로 재지 않았다.

### 첫 화면 (dev Worker와 mock 개발 서버, WebKit, 2026-12-20)

dev Worker에 QA 사람(`perf242a`, 페르소나 `user-a`)을 시드하고 `/`를 열어 머리 제목(`h2.text-title`)과 첫 목록 항목이 DOM에 생기는 시각, `/v1` 요청의 시작과 끝을 쟀다.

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

같은 빌드를 Android 에뮬레이터(Chrome 411×651, `VITE_MOCK=1` 프로덕션 번들)에서 qa-owner가 다시 열기 6번으로 쟀다(#118 QA 리뷰 6430353880). 제목에서 첫 항목까지 115~181 ms(중앙값 136 ms)였다. CLS는 6번 모두 0이었다. 다만 틀(`AppPending`)에서 화면(`AppShell`)으로 넘어갈 때는 컴포넌트가 통째로 다시 마운트되어 `layout-shift`가 기록되지 않으므로, CLS만으로는 밀림을 알 수 없다.

디자인 리뷰 1라운드(390·1280, 라이트·다크, 168회)는 두 가지를 찾았다. 첫째, `/growth`와 `/settings` 틀의 카드 스켈레톤이 72회 중 20회 150 ms 안에 사라져 깜빡였다. 이전에는 라우터가 틀을 0.5초 붙잡아 가려졌던 문제다. 둘째, 스켈레톤 높이가 실제 카드와 달라 바뀔 때 카드가 `/settings`에서 최대 102 px, `/growth`에서 38 px 밀렸고, 1280의 `/settings`는 틀이 칼럼이고 화면이 다이얼로그라 제목이 68 px 움직였다. 둘째는 이번 변경 전부터 있었다. 그래서 틀에서 카드 스켈레톤을 빼고 머리와 탭만 그리며, 다이얼로그로 서는 화면은 틀도 다이얼로그로 그린다.

고친 뒤(2라운드, 원자료는 비공개 자료 `projects/nabom-log/2026-12-20-pr118-design-review/2-*.json`과 #118 QA 리뷰 6431251561):

| 측정 | 고치기 전 | 고친 뒤 |
|---|---|---|
| 다시 열 때 본문이 뜨기까지(디자인 critic, mock 프로덕션 번들) | 563~624 ms | 80~109 ms |
| 틀에서 화면으로 넘어갈 때 제목·날짜·탭 이동(186회) | 최대 102 px | 0 px |
| 틀의 스켈레톤(Android 에뮬레이터 7경로 16회) | 있음 | 0개 |
| 1280 `/settings` 제목 이동 | 68 px | 0 px |

처음 여는 열기(PR 120, 실제 CDP Fast 3G와 CPU 4배 감속, 캐시 없음, PR 120 QA 리뷰 6432382430):

| 기기 | 첫 그림 | 첫 그림의 배경 | 정적 회전 표시 |
|---|---|---|---|
| 데스크톱 Chrome 390×844 라이트 | 952 ms | 종이색 | 1749 ms |
| 데스크톱 Chrome 390×844 다크 | 1988 ms | 다크 종이색 | 2786 ms |
| Android 에뮬레이터 411×651 | 1252 ms | 종이색 | 2051 ms |

고치기 전에는 스타일시트가 올 때까지 브라우저의 흰 바탕(다크는 검은 바탕)이 섰다(디자인 확인 judge, Fast 3G 첫 방문 14번 모두 약 4.2초).

## 앱 파일의 자리 (2026-12-29) {#files}

`placement.region`은 Worker의 코드가 도는 자리를 정한다. Cloudflare 문서는 정적 파일이 늘 요청에서 가까운 곳에서 나온다고 적지만, 잰 것은 다르다. 운영의 `/assets/*`는 캐시 HIT인데도 `cf-placement: remote-KIX`가 붙고 그 지역을 거친 만큼 늦었다. 맥의 한국 회선에서 한 연결로, 두 구성을 번갈아 요청해 첫 바이트까지의 시간을 쟀다.

운영 주소(`nabom.chorok.day`, 입구 SEA). 자리를 정하지 않은 Worker를 쓰이지 않는 경로에 잠깐 두고 같은 파일 30개를 여덟 번씩 받았다.

| 구성 | 건수 | 중앙값 ms | p90 ms |
|---|---|---|---|
| 지금(`nabom-log`, KIX) | 240 | 371 | 407 |
| 자리를 정하지 않은 Worker | 240 | 136 | 265 |

dev(입구 LAX). 앞의 Worker가 파일을 주고 나머지를 service binding으로 `nabom-log-dev`(SIN)에 넘기는 구성도 쟀다.

| 요청 | 건수 | 지금 중앙값/p90 ms | 나눈 뒤 중앙값/p90 ms |
|---|---|---|---|
| 앱 파일 | 240 | 506/529 | 147/157 |
| `GET /v1/whoami` | 24 | 539/561 | 533/561 |
| `QUERY /v1/plan-items` | 24 | 544/572 | 546/567 |
| `QUERY /v1/days` | 24 | 550/582 | 539/582 |
| `QUERY /v1/stickers` | 24 | 537/560 | 536/579 |

- API는 앞을 거쳐도 느려지지 않았다. 그래도 경로 하나만 떼어 낸다([0016](../adr/0016-runtime-and-alternatives.md)).
- 빨라지는 것은 앱을 처음 여는 열기와 새 버전을 받는 일이다. 설치된 앱은 파일을 기기에서 읽는다.
- 코드 없이 파일만 둔 Worker는 없는 파일의 404에도 `_headers`의 `immutable`을 붙였다. 기기가 그 404를 1년 동안 갖고 있을 수 있어, 없는 파일은 `nabom-log`에 묻는다(404, `no-store`).
- 폰의 회선에서는 재지 않았다.

## 남은 것

- **따뜻한 다시 열기에서 제목이 그려지기까지 0.64~0.85초.** 맥 데스크톱 WebKit에서 dev Worker로 잰 값이다. 이 구간은 서버를 기다리지 않는다. 기기 부팅, 사전 캐시한 JS(2.4 MB) 실행, 읽기 복원, 라우터 첫 로드 중 어디서 드는지 아직 가르지 않았다. 기기가 달라 현장 Android FCP와는 견줄 수 없다. Android에서 trace로 가르는 일이 남았다.
- **`QUERY /v1/weather-days` 중앙값 1.27초.** 서버 표에서 가장 느리다. 하루 화면의 날씨 줄이 쓰고, 이번 변경은 다루지 않았다.
- **입구 colo가 SEA다.** 한국 회선의 요청이 SEA로 들어오는 경로는 그대로다. D1 없는 `/v1/status`도 0.92~1.30초다.
- **고친 뒤의 LCP 예상.** 현장 목록 항목 LCP 1.5~1.8초에서 첫 화면 0.5초를 빼면 약 1.0~1.3초가 남는다[INFERENCE]. 12-06 이전 중앙값(0.5~0.85초)보다 길다. 배포 뒤 PostHog `$web_vitals`로 다시 잰다.
- **서버 쪽 효과.** 배포 뒤 `cf-placement: remote-KIX`, `d1_all` span, 요청 `duration_ms`를 다시 잰다.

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
- 첫 화면은 dev Worker에 `bun run dev:seed-qa --run <id> --only user-a`로 사람을 만들고 `POST /api/qa/login` 뒤 `/`를 다시 열며, 제목과 목록 항목이 DOM에 생기는 시각을 `MutationObserver`로 잰다.
