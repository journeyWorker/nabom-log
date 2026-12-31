# 요청 CPU 진단: 왜 느린가

status 요청도 10 ms, 쓰기는 9–29 ms가 드는 까닭을 찾는다.

[030-increment-9.md](030-increment-9.md)의 숫자(status 최대 10 ms, 쓰기 9–29 ms, Workflow 단계 50–60 ms)가 "Workers 평균 2.2 ms"보다 느린 이유를 가른 진단이다. 코드를 고치지 않았다. 측정 도구만 `tools/perf/`에 있다. 고치는 후보는 맨 아래에 우선순위로 적었다.

## 결론

1. **인증된 요청의 CPU는 거의 D1 호출 수가 정한다.** 한 호출이 워커 CPU를 약 1.5–2 ms 쓴다(문장을 보내고 답을 읽는 일). 호출이 0번인 `/v1/status`는 warm에서 1 ms, 4번인 `whoami`와 목록은 7–12 ms, 7번인 쓰기는 14–17 ms다. 기울기가 같은 직선 위에 있다(3절).
2. **"최대 10 ms"의 status와 쓰기 29 ms는 콜드 쪽 값이다.** 새로 뜬 isolate의 첫 요청은 35–64 ms, 한 isolate 안에서도 처음 지나는 경로는 warm의 두 배(쓰기 27–32 대 14–17, MCP 31–64 대 13–15)다. 개인용 앱은 요청이 드물어 콜드가 평균에 크게 섞인다.
3. **프레임워크의 바닥은 낮다.** Effect와 HTTP 서버가 한 요청에 쓰는 CPU는 warm status가 1 ms 안팎이다. better-auth의 쿠키 검증, Effect Schema, drizzle의 질의 만들기는 각각 한 요청의 4 % 이하다. 고쳐도 눈에 띄지 않는다.
4. **번들 크기는 콜드에만 든다.** 요청 CPU에 들어가는 부분은 첫 호출 때 처음 도는 코드의 컴파일이다. MCP를 위한 코드가 번들의 약 20 %를 차지하는데 MCP가 아닌 요청도 그 번들을 함께 올린다.
5. **Workflow 단계와 가져오기 미리보기는 따로 문제다.** 단계마다 고정비 약 18 ms에 이벤트당 약 1.8 ms가 든다. 단계를 잘게 쪼개도 고정비가 10 ms를 넘어서 맞춰지지 않는다. 미리보기는 이벤트당 약 0.5 ms라 10 ms 안에 20건쯤이다.

"Workers 평균 2.2 ms"는 대개 외부 호출이 0–1번인 핸들러의 값이다. 우리 요청은 호출이 4–7번이어서 같은 잣대로 놓일 수 없다. 이 평균이 어떤 집계인지(정적 에셋 요청을 포함하는지)는 확인하지 않았다.

## 어떻게 쟀나

- **edge(진짜 Cloudflare).** dev Worker `nabom-log-dev`에 이 트리를 올리고 `wrangler tail --format json`의 `cpuTime`(정수 ms)을 읽었다. 요청 순서는 `tools/perf/dev-coldwarm.ts`가 고정한다(status, whoami, 쓰기, 한 달 목록, MCP `tools/list`와 `tools/call`을 한 바퀴로 하고 16바퀴). 콜드는 두 가지다: 배포 직후의 첫 바퀴, 200초 쉰 뒤의 첫 바퀴. 서울에서 요청했고 LAX colo가 받았으며 D1 primary는 SIN이다.
- **로컬 프로필(workerd).** `wrangler dev --inspector-port`로 같은 번들을 workerd에 올리고 inspector의 V8 Profiler(`tools/perf/cdp-profile.ts`)로 요청 100개 동안의 CPU 프로필을 떴다. 로컬 D1/R2는 파일이라 네트워크가 없다. 프로필은 번들의 source map으로 원본 파일에 매겼다(`profile-report.py`, `profile-categories.py`). inspector와 로컬 tracing이 얹혀 절대값은 edge보다 크다(status가 로컬 4 ms, edge 1 ms). 그래서 이 프로필은 **비율**만 본다.
- **D1 호출 수.** 프로세스 안의 앱에서 D1 binding을 세는 껍데기로 감쌌다(`tools/perf/count-queries.ts`).
- 표본은 warm이 요청 종류마다 7–32개, 콜드는 종류마다 1개씩이다. 실험이 한두 번이라 ±2–3 ms는 오차로 봐야 한다.

## 1. 콜드와 warm을 가른 edge 값 (ms)

| 요청 | 배포 직후 첫 번째 | 쉰 뒤 첫 번째 | warm 중앙값 (두 번 쟀다) | warm 최대 |
|---|---|---|---|---|
| 새 isolate의 첫 요청(`GET /v1/tokens`) | 35 | 48 | — | — |
| `GET /v1/status` | 2 | 2 | 1 / 1 | 3 |
| `GET /v1/whoami` | 9 | 13 | 7 / 9 | 14 |
| `QUERY /v1/plan-items` 한 달 | 12 | 30 | 9 / 12 | 21 |
| `POST /v1/plan-items` | 27 | 32 | 14 / 17 | 43 |
| `POST /mcp` | 31 | 64 | 13 / 15 | 28 |

읽는 법: status 첫 값이 2 ms인 것은 바퀴 안에서 이미 isolate가 데워진 뒤라서다. 진짜 콜드는 맨 위 줄(35–48 ms)이고, 그 뒤 "처음 지나는 경로"가 warm의 1.5–4배를 쓴다(MCP 64 ms는 SDK와 zod의 첫 호출). 요청이 드문 앱에서는 이 첫 값이 평소 값에 가깝다. 030-increment-9.md의 "최대"도 이런 첫 값이다.

## 2. 한 요청이 D1을 몇 번 부르나

| 요청 | D1 문장 | batch |
|---|---|---|
| `/v1/status` | 0 | 0 |
| `GET /v1/whoami` | 4–5 | 0 |
| `QUERY /v1/plan-items` | 4 | 0 |
| `POST /v1/plan-items` | 6 | 1 |

인증이 세 번이다: 세션 조회, 그 사람 조회(better-auth), 초대 확인. `whoami`는 같은 사람을 한 번 더 읽는다. 쓰기는 거기에 멱등 기록 읽기, journal 머리 읽기, 바꿀 행 읽기와 batch가 붙는다.

## 3. CPU는 호출 수에 선형이다

값은 edge warm 중앙값으로 잰다.

| 요청 | D1 호출(문장+batch) | warm 중앙값 ms | (중앙값 − 1) ÷ 호출 |
|---|---|---|---|
| status | 0 | 1 | — |
| whoami | 4–5 | 7–9 | 약 1.5 |
| 한 달 목록 | 4 | 9–12 | 약 2.0 |
| 쓰기 | 7 | 14–17 | 약 1.9 |

약 1.5–2 ms가 호출 하나의 값이다. 호출 하나씩 잰 것이 아니라 세 요청에서 거꾸로 푼 값이다. 이것이 인증된 요청의 CPU 대부분을 설명한다.

## 4. 로컬 프로필의 원인별 비율

warm 상태에서, 요청 하나당 로컬 ms로 잰다.

| 원인 | status | whoami | 목록 | 쓰기 | MCP list | MCP call |
|---|---|---|---|---|---|---|
| better-auth(세션) | 0 | 0.28 | 0.23 | 0.32 | 0 | 0.01 |
| MCP SDK와 zod | 0 | 0 | 0 | 0 | 0.35 | 0.31 |
| Effect Schema 디코드·인코드 | 0.04 | 0.03 | 0.14 | 0.37 | 0.11 | 0.41 |
| Effect HTTP 서버 | 1.11 | 0.81 | 1.13 | 1.41 | 0.99 | 0.84 |
| Effect 런타임(fiber, Context) | 2.08 | 2.75 | 3.10 | 3.56 | 3.31 | 3.30 |
| drizzle 질의 만들기 | 0 | 0.32 | 0.32 | 0.43 | 0.31 | 0.36 |
| D1 binding와 `@effect/sql` | 0 | 0.59 | 0.63 | 1.10 | 0.88 | 1.04 |
| date-fns | 0 | 0 | 0.15 | 0.10 | 0.31 | 0.56 |
| 우리 코드 | 0.31 | 0.46 | 0.51 | 0.91 | 0.37 | 0.61 |
| 런타임 native(fetch, URL, Headers, JSON, GC) | 0.58 | 2.00 | 1.89 | 2.91 | 2.68 | 3.11 |
| 합계 | 4.11 | 7.30 | 8.15 | 11.16 | 9.68 | 10.98 |

- Effect 런타임이 요청의 약 30 %로 가장 크다. 호출이 늘면 Effect의 해석 비용도 같이 는다(호출마다 질의, 결과 디코드, 스팬). 이 값은 "호출 수"의 일부로 읽힌다.
- better-auth(0.3), Schema(≤0.4), drizzle(≤0.4)는 각각 4 % 이하다. 의심했던 "스키마 디코드 중복"과 "drizzle 질의 빌드"는 원인이 아니다.
- MCP SDK는 warm에서 0.3 ms다. 값을 키우는 것은 첫 호출이다(5절).
- 로컬 D1은 파일이라 호출 하나가 싸다. 위 표의 D1 항목이 edge보다 작은 이유다. 3절의 edge 값이 호출 수의 몫을 말해 준다.

## 5. 콜드 첫 요청의 로컬 프로필

로컬 ms, 요청 하나로 잰다.

| 원인 | whoami | 쓰기 | MCP call |
|---|---|---|---|
| better-auth | 2.4 | 1.6 | 0 |
| MCP SDK와 zod | 0 | 0 | 3.7 |
| Effect Schema | 1.0 | 1.0 | 2.1 |
| Effect HTTP 서버 | 1.4 | 1.1 | 1.1 |
| Effect 런타임 | 5.0 | 7.5 | 5.2 |
| drizzle | 2.6 | 5.0 | 4.1 |
| D1 binding | 3.2 | 5.7 | 13.9 |
| date-fns | 0 | 0.4 | 3.6 |
| 우리 코드 | 0.2 | 6.4 | 1.1 |
| native | 20.4 | 10.3 | 10.9 |
| 합계 | 37.0 | 39.7 | 47.8 |

warm(7–11 ms)의 3.5–5배다. 늘어난 몫은 한 곳이 아니다. 처음 실행하는 함수의 컴파일(native와 Effect 런타임), drizzle과 Schema의 첫 구성(쓰기에서 drizzle 5.0), MCP SDK의 zod 구성(3.7)이 흩어져 있다. native의 약 10 ms는 로컬 dev의 span 기록(`setAttributes`)이라 edge에는 없을 수 있다. 로컬 합계 37–48 ms는 edge의 35–64 ms와 같은 자릿수다.

## 6. 번들 (source map으로 센 크기)

빌드 3.1 MiB 중 source map이 원본으로 매긴 2.0 MiB의 몫이다. 올린 크기는 gzip 867 KiB다.

| 패키지 | KiB | % |
|---|---|---|
| effect | 466 | 23 |
| 우리 코드 | 291 | 14 |
| better-auth와 core | 390 | 19 |
| drizzle-orm | 179 | 9 |
| MCP 쪽: sdk 118 + ajv 149 + zod 86 + zod-to-json-schema 31 + fast-uri 32 | 416 | 21 |
| jose | 72 | 4 |

MCP를 위해 들어온 코드(SDK와 그 의존)가 번들의 약 20 %다. 번들의 파싱은 Worker 시작 시간(197–237 ms, 요청 CPU와 따로 센다)과 첫 호출 때 처음 도는 함수의 컴파일에 든다. 이 둘을 따로 가르는 실험은 하지 않았다. 번들이 작아지면 콜드가 줄 것이라는 방향만 확인한다.

## 7. Workflow 단계와 가져오기 미리보기

- **단계 하나**: 복원을 25건씩(단계 25개)이면 instance CPU 1258–1571 ms(단계당 50–63 ms), 5건씩(단계 72개를 지난 시점)이면 1987 ms(단계당 약 27 ms)다. 두 점으로 푼 직선은 **단계당 고정비 약 18 ms에 이벤트당 약 1.8 ms**다. 고정비가 한도 10 ms보다 커서 단계를 잘게 쪼개서는 맞출 수 없다. 5건씩으로 바꾸면 120단계에 5분 넘게 걸려 벽시계만 늘었다.
- **고정비의 모습**: 한 단계에서 job 읽기, R2 읽기, 이미 있는 것 확인 3번, 멱등 기록과 head 읽기, 세 plugin의 전체 world 읽기(문장 9개), batch, job 저장을 한다. 3절의 값으로는 호출 15–20번이다.
- **`ManagedRuntime`으로 Layer를 한 번만 만드는 실험**: 단계 CPU가 변하지 않았다(1258 → 1571, 오차 안). 단계마다 Layer를 다시 짓는 것은 원인이 아니었다. 이 실험 코드는 되돌렸고 브랜치에 남기지 않았다(머지 대상이 아니다).
- **미리보기**: 600건(377 KB)에 edge 262–372 ms, 로컬 node 92 ms다. 이벤트당 약 0.5 ms라 10 ms 안에는 20건 안팎이다. 한 번의 요청으로 끝내는 현재 방식은 파일이 조금만 커도 10 ms를 넘긴다.

## 고치는 후보 (효과 큰 순서)

효과는 위 측정에서 거꾸로 짠 추정이다. 고쳐 보고 재서 확인해야 한다.

| 순위 | 후보 | 손쉬움 | 예상 절감 |
|---|---|---|---|
| 1 | **D1 호출 줄이기**: (a) `whoami`가 이미 읽은 사람을 다시 읽지 않기(−1), (b) 멱등 기록과 journal head를 한 문장으로(−1), (c) 세션·사람·초대를 한 질의로(−2, better-auth의 세션 조회를 우리 질의로 바꾸거나 join을 켜는 일. 쿠키 서명 검증은 그대로) | (a)(b)는 쉬움, (c)는 중간 | 읽기 4→2호출로 약 3 ms(40–45 %), 쓰기 7→4–5호출로 약 3–5 ms(25–35 %) |
| 2 | **MCP 코드를 `/mcp` 경로에서만 불러오기**(동적 import로 번들을 나눔) | 중간 | 번들의 약 20 %가 MCP가 아닌 요청의 콜드에서 빠진다. 콜드 3–8 ms로 추정(낮은 확신, 실험 필요). MCP 요청은 그대로 |
| 3 | **복원 단계가 건드리는 행만 읽기**(세 plugin의 전체 world 대신 chunk의 대상만) | 어려움 | 고정비 18 ms의 절반 가까이(문장 9개 → 3개 안팎). 그래도 10 ms에는 못 미친다 |
| 4 | **가져오기 미리보기를 job으로**(파일을 R2에 두고 Workflow가 나눠 읽고 계획) | 어려움, contract가 바뀜(`previewing` 상태) | 요청 CPU를 10 ms 안으로. 단계는 이벤트 수에 맞춰 쪼갠다. 지금은 쓰는 화면이 없어 바꾸기 싼 때다 |
| — | 하지 않는 것: Effect Schema 중복 제거, drizzle 질의 빌드 줄이기, better-auth 교체, `ManagedRuntime` | | 각각 한 요청의 4 % 이하이거나 측정에서 효과가 없었다 |

콜드 자체를 없애는 길은 찾지 못했다. Cron으로 isolate를 데워도 다른 colo의 isolate는 데워지지 않는다. 유료 플랜은 이 진단의 범위가 아니다.

## 확인하지 못한 것

- 호출당 1.5–2 ms는 세 요청에서 거꾸로 푼 값이다. 호출 하나씩의 CPU는 재지 않았다.
- 콜드 비용의 어느 부분이 번들 크기 때문이고 어느 부분이 처음 실행하는 코드량 때문인지 가르지 않았다(번들만 줄인 실험이 없다).
- 로컬 프로필은 inspector와 tracing이 얹혀 절대값이 크다. 비율로만 읽었다.
- 단계당 고정비 18 ms와 이벤트당 1.8 ms는 두 점의 직선이다.
- "Workers 평균 2.2 ms"의 집계 방식.

## 다시 재는 법

```sh
# edge: 배포하고 콜드와 warm을 순서대로 잰다 (쉰 뒤의 콜드는 두 번째 인자로 초)
tools/perf/dev-coldwarm.sh <label> [idle seconds]
# edge: 600건 번들로 미리보기·복원·내보내기
tools/perf/dev-measure.sh <label>
# 로컬 workerd 프로필
tools/perf/restart-local.sh; bun tools/perf/cdp-profile.ts <status|whoami|write|query|mcp-list|mcp-call|preview|restore|export> out.cpuprofile <cookie>
python3 tools/perf/profile-categories.py 100 out.cpuprofile
node tools/perf/count-queries.ts      # D1 호출 수
python3 tools/perf/bundle-size.py     # 번들의 패키지별 크기
```

이 실험의 test 사람(`usr_perf*`)과 R2 파일은 dev에서 지웠다. journal 행은 append-only trigger 때문에 남는다.
