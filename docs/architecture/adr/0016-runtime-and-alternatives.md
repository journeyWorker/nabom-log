# 0016. 런타임: Workers 하나, B안과 전환 조건

상태: 제안(2026-11-25). 근거: "가능한 한 전부 Cloudflare"는 지정. Workers 하나로 가는 것과 B안의 문턱은 제안.

## 맥락

journey의 말(오타까지 그대로다).

- "기술스택은 가능하먄 모두 cloudflare 기반으로."
- "cf 에 workers 말고도 container 서비스도 있어."
- "그리고 durable 은.. 뭐 너가 해석한게 맞아. durable object 를 써도 되긴하지만."
- "free plan 기준 vercel 로 갈 수도 있고."

지금까지의 ADR은 Workers를 전제로만 썼고 다른 런타임을 견주지 않았다. 이 ADR이 그 결정과 대안의 문턱을 적는다. 수치는 비공개 자료 `05-platform-and-sync` 2절이 Cloudflare와 Vercel의 문서에서 확인한 것이다. 이 세션에서 직접 확인한 것에는 `[확인]`을 달았다.

| | Workers Free | Workers Paid(월 $5) |
|---|---|---|
| 요청 | 하루 100,000 `[확인]` | 월 1,000만 포함 |
| CPU | 호출당 10 ms `[확인]` | 호출당 기본 30초 |
| D1 | DB당 500 MB `[확인]` | DB당 10 GB `[확인]` |
| 정적 에셋 요청 | 무료 `[확인]` | 같다 |

가장 큰 위험은 Effect, drizzle, better-auth를 올린 Worker가 무료의 CPU 10 ms 안에 도는가다. 재지 않았다([0015](0015-observability-cost-privacy.md)).

## 결정

1. **런타임은 Cloudflare Workers 하나다.** Worker 하나가 정적 에셋, `/v1/*`, `/api/auth/*`, `/mcp`, `scheduled`, Workflow class를 낸다.
2. **무료로 시작한다.** 증분 0에서 대표 요청 세 개의 CPU p99를 잰다. 7 ms를 넘으면 Workers Paid로 간다.
3. **Durable Object는 허용된 선택지다.** 지금은 쓰지 않는다. 한 사람의 쓰기를 직렬화하는 일은 D1의 유일 제약 재시도로 된다([0007](0007-d1-drizzle-storage.md)). 쓰게 되면 순서가 있다.
   1. 먼저 상태 없는 hint 채널이다. 사람별 객체가 hibernation이 되는 WebSocket을 쥐고 command 성공 뒤 head를 민다. 정본은 D1 그대로이고 pull이 hint라는 구조([0008](0008-sync-outbox-pwa.md))가 남는다.
   2. 그다음이 저장이다. 사람마다 SQLite를 가진 객체로 journal을 옮긴다. 같은 port의 다른 adapter다.
4. **Containers와 Vercel Hobby는 B안이다.** 아래 표의 조건에서만 연다.
5. **구현하지 않은 것을 선언하지 않는다.** wrangler 설정에 Durable Object, Container, Queue의 binding을 미리 넣지 않는다.

B안과 전환 조건.

| B안 | 무엇인가 | 여는 조건 | 바뀌는 것 |
|---|---|---|---|
| Workers Paid | 월 $5. CPU 한도가 풀린다 | 증분 0의 CPU p99가 7 ms를 넘는다. 사람이 늘어 D1이나 R2의 무료 한도를 넘는다 | 요금제뿐이다. 설계는 그대로다 |
| Durable Object(hint 채널) | 사람별 객체의 WebSocket | 열린 두 기기에 변경을 바로 보여야 한다 | `runtime-cloudflare`에 adapter 하나, 웹에 연결 하나. D1과 outbox는 그대로다 |
| Durable Object(저장) | 사람별 SQLite | 동시 쓰기 재시도가 하루 10회를 넘는다. D1 DB 하나의 크기 한도에 닿는다. 사람별 격리가 요구된다 | SQL adapter와 migration 방식. better-auth의 표는 D1에 남는다 |
| Cloudflare Containers | Worker가 제어하는 Linux container. Workers Paid 전용이고 cold start가 1–3초다 | Workers isolate에서 못 도는 것이 생긴다: native binary, 전체 file system이 필요한 도구, 길게 CPU를 쓰는 계산. 계산이 무거워지면 Rust를 WebAssembly로 Worker에 싣는 쪽이 먼저다(`architecture.md` 4.14) | 그 일 하나를 container로 옮긴다. 나머지는 Worker에 남는다 |
| Vercel Hobby + Neon | Vercel의 무료 요금제. CPU를 호출당이 아니라 월 4 CPU-hour로 센다. 비상업 조건이다 | CPU p99가 7 ms를 넘고 월 $5도 쓰지 않기로 한다 | D1 → Neon, R2 → 다른 blob 저장, Workflows와 Cron → Vercel의 것. ADR 0007, 0010, 0012, 0013, 0014를 다시 쓴다. domain, application, contract, 웹은 그대로다 |
| Neon + Hyperdrive(Workers 위) | DB만 바꾼다 | [0007](0007-d1-drizzle-storage.md)의 전환 조건 | 그 ADR |

## 받치는 기능

모든 기능의 실행. 특히 pwa-install(같은 출처의 정적 에셋), feedback-report와 backup-export(Workflows).

## 버린 옵션

| 옵션 | 지금 | 이유와 근거 | 다시 볼 조건 |
|---|---|---|---|
| Containers를 처음부터 | 안 씀 | Workers Paid 전용이다. 무거운 계산이 없다. cold start가 요청 경로에 맞지 않는다 | 위 표 |
| Vercel Hobby로 시작 | 안 씀 | CPU 위험 하나를 풀려고 저장과 실행 엔진을 모두 바꾼다. 같은 위험이 월 $5로 풀린다. "가능한 한 전부 Cloudflare"와 어긋난다 | 위 표 |
| Durable Object를 처음부터 | 안 씀 | 지금 푸는 문제가 없다. 저장소가 둘이 된다 | 위 표 |
| API와 정적 에셋을 다른 출처에 | 안 씀 | cookie가 3rd-party가 되고 CORS와 QUERY의 preflight가 생긴다 | — |
| Worker를 plugin마다 나누기 | 안 씀 | 배포가 여럿이 되고 plugin 사이 호출이 network가 된다. module이 일곱 개다 | 한 plugin의 배포 주기가 따로 필요하다 |
| Effect의 cluster와 workflow module로 실행 | 안 씀 | 플랫폼의 Workflows가 있다. 실행 엔진을 둘 두지 않는다([0012](0012-durable-execution.md)) | Cloudflare 밖으로 옮긴다 |

## 결과

- 좋아지는 것: 운영하는 곳이 하나다. 배포가 `wrangler deploy` 하나다. 0원에서 시작한다.
- 좋아지는 것: 대안으로 가는 문턱이 숫자와 사건으로 적혀 있다. 막연한 불안으로 갈아타지 않는다.
- 치르는 것: 무료의 CPU 10 ms에 묶인다. 넘으면 돈(월 $5)이나 이사(Vercel)다.
- 치르는 것: Workers의 제약(isolate, 긴 process 없음, native binary 없음) 안에서 설계한다. MCP가 요청 scope로 도는 것([0003](0003-one-declaration-three-surfaces.md))과 사진을 기기에서 줄이는 것([0010](0010-photo-pipeline.md))이 그 결과다.
- hexagonal 덕에 남는 것: 어느 B안으로 가도 domain, application, contract, 웹은 바뀌지 않는다. 바뀌는 것은 adapter와 `apps/api`의 entry다.

## journey가 정할 것

- CPU p99가 7 ms를 넘으면 월 $5를 쓸 것인가, Vercel로 옮길 것인가. $5를 제안한다.

## 확인하지 못한 것

- Worker의 요청당 CPU. 증분 0에서 가장 먼저 잰다.
- Containers와 Vercel의 요금과 한도, Durable Object의 무료 한도는 비공개 자료 `05-platform-and-sync` 2절의 값이다. 이 세션에서 그 문서들을 다시 열지 않았다. Durable Object가 무료 요금제에서 SQLite backend로 된다는 것은 2026-11-24에 직접 읽었다(https://developers.cloudflare.com/durable-objects/platform/pricing/).
- Vercel Hobby의 cron 제한과 한국에서의 지연. Vercel로 가기로 할 때 확인한다.
- `@effect/sql-pg`나 drizzle의 Effect Postgres client가 Workers와 Hyperdrive에서 도는지. Neon으로 갈 때 확인한다.
