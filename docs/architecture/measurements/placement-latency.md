# 운영 API가 느린 이유: Worker와 D1의 자리

2026-12-20에 "요새 사이트 로딩이 느리다"는 지적(지시 242항)을 받고 운영(`nabom.chorok.day`)을 쟀다. 숫자는 운영 Workers Logs와 Workers Traces(보관 7일, 2026-12-13~12-20), PostHog `$web_vitals`(45일), 이 맥의 한국 회선(`loc=KR`)에서 보낸 `curl`에서 읽었다.

## 결론

1. **운영 API 요청 하나에 서버 안에서만 0.4~0.6초가 든다.** 그중 대부분은 D1 왕복이다. D1 문장 자체는 0.06~0.3 ms인데 D1 호출 span은 중앙값 약 0.11초이고, 로그인한 요청은 D1을 4~6번 차례로 부른다.
2. **운영 Worker는 SIN에서 돌고 운영 D1 primary는 SIN에 없다.** `placement.region`이 `aws:ap-southeast-1`이어서 응답마다 `cf-placement: remote-SIN`이 붙는다. 운영 D1 span의 `served_by_colo`는 2026-12-15 16:22 UTC까지 ICN, 그 뒤로 KIX다. 보관된 7일 동안 SIN은 한 번도 없다. 이 설정은 dev D1(SIN)을 기준으로 정했고(`insights-latency.md`), 운영 D1도 SIN이라고 가정했다.
3. **두 사람의 요청은 한국이 아닌 미국 서부 colo로 들어온다.** 또뚱이의 Android(Korea Telecom)와 이 측정의 맥 모두 SEA(가끔 LAX)로 들어온다. 그래서 요청은 한국에서 SEA, SEA에서 SIN, SIN에서 KIX를 차례로 거친다.
4. **고친 것:** 운영 `env.production.placement.region`을 `aws:ap-northeast-3`(오사카, KIX 근처)로 바꿨다. dev는 D1이 SIN이므로 그대로 둔다.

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
- PostHog `$web_vitals`(Android, `app_build`별 중앙값)에서 LCP는 12-06 이전 빌드에서 0.5~0.85초, `f82497b8`(12-06) 이후 빌드에서 1.5~1.8초다(`41d20c92`: 표본 29, LCP 1540, FCP 852). 느린 경우의 LCP 요소는 하루 목록의 항목 글(`span.line-clamp-2.text-body`)이고, `timeToFirstByte`는 0.1초 안팎, `elementRenderDelay`가 1.1~1.7초다. 문서는 빨리 받았지만 목록이 늦게 그려진다는 뜻이다. 목록이 API 응답을 기다리는지 JS 실행을 기다리는지는 기기 trace로 아직 가르지 않았다.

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
