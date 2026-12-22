# 0007. D1과 drizzle. Neon은 B안, Durable Object는 허용된 선택지

상태: 제안(2026-11-25에 고침). 근거: Cloudflare와 drizzle은 지정. DB가 확실하지 않으면 Neon을 쓴다는 조건, Supabase를 쓰지 않는다는 것, Durable Object를 써도 된다는 것도 지정이다(2026-11-25의 말, 아래 맥락). 기록원본을 D1 하나로 두는 것은 제안.

## 맥락

journey가 지정한 것: 가능한 한 전부 Cloudflare, ORM은 drizzle, 인증은 better-auth.

journey의 말(2026-11-25): "음.. db 가 확실하지 않으면. neon 을 쓸까해. supabase 는 싫더라. 그냥 pg 가 아니여서." "그리고 durable 은.. 뭐 너가 해석한게 맞아. durable object 를 써도 되긴하지만." "그리고 처음부터 설계는 나랑 또뚱이 둘만 올 수 있는 구조가 아니라 여러명이 쓸 수 있는 구조는 맞지?" Workers에서 Neon에 닿는 길로 Hyperdrive를 붙인 것은 journey의 말이 아니라 조사의 선택이다(비공개 자료 `05-platform-and-sync` 1.2).

Cloudflare에서 관계형 기록을 둘 곳은 둘이다 `[확인: 2026-11-24]`.

- D1: Workers에 붙는 SQLite. DB당 500 MB(무료)와 10 GB(유료), 호출당 query 50개(무료), batch는 트랜잭션, Time Travel 7일(무료). https://developers.cloudflare.com/d1/platform/limits/
- SQLite를 가진 Durable Object: 객체 하나가 단일 thread로 자기 SQLite를 갖는다. 객체당 10 GB, 복구 30일, 무료 요금제에서도 쓴다. Cloudflare 문서가 "per-user SQL state"를 용도로 든다. https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/ , https://developers.cloudflare.com/workers/platform/storage-options/

이 ADR의 앞 판은 D1에 대해 네 가지를 확인하지 못했다. 비공개 자료 `05-platform-and-sync` 1.1이 로컬 workerd의 D1(miniflare 4.20260730.0, drizzle-orm 1.0.0-rc.6)에서 실험했다. 이 세션에서 다시 돌리지 않았다. 고정한 Cloudflare 도구의 workerd는 그 실험의 것보다 새 판이다([0001](0001-layers-and-lint.md) 결정 8). 증분 0의 conformance suite가 고정한 판에서 같은 것을 다시 확인한다.

| 확인하지 못했던 것 | 실험의 결과 |
|---|---|
| `batch()`가 원자적인가 | 둘째 문장이 `(owner, seq)` 유일 제약에 걸리자 첫 문장의 idempotency 행도 남지 않았다. 같은 `(owner, seq)`를 쓰는 batch 다섯 개를 동시에 보내자 하나만 성립하고 넷은 통째로 취소됐다 |
| trigger로 append-only를 지킬 수 있는가 | 된다. 표식 행이 있을 때만 통과하는 조건도 돈다([0004](0004-journal-and-projections.md)) |
| drizzle의 `toSQL()` 결과를 D1에 넘길 수 있는가 | `{ sql, params }`를 `prepare(sql).bind(...params)`로 넘겨 `batch()`에 실었다. params는 이미 driver의 값이었다 |
| D1의 제약 | 아래 결정 11의 표 |

journey의 조건은 "db가 확실하지 않으면"이다. 불확실이 로컬에서 풀렸다. 남은 것은 원격 D1에서의 같은 확인이다.

## 결정

1. **기록원본은 D1 하나다.** better-auth의 표, journal, idempotency 기록, projection, 운영 표가 한 DB에 있다.
2. **구조는 여러 사람이다.** 모든 행이 주인(`owner`)을 갖고 journal의 순서(`seq`)가 사람마다 따로다. 순서와 원자성은 route(사람) 안에서만 약속한다. 사람 수의 상한이 코드에 없다. 그래서 나중에 사람마다 Durable Object나 사람별 DB로 옮기는 것은 같은 port의 다른 adapter다.
3. **D1에서의 command 하나.**
   1. key의 형식과 앞선 시각을 본다. idempotency 기록을 읽는다. 같은 key에 같은 입력이면 저장된 결과, 같은 key에 다른 입력이면 `OPERATION_REUSED`. 기록이 없고 key가 89일보다 오래됐으면 `OPERATION_EXPIRED`. 그 밖에는 2로 간다.
   2. `prepare`: 그 사람의 journal head(`seq`)와 판단에 필요한 projection 행을 읽는다.
   3. `body`: domain의 `decide`와 `evolve`. 순수 계산이다.
   4. batch 하나: idempotency 기록 insert(유일 제약), event insert(`(owner, seq)` 유일 제약), projection 변경.
   5. commit 뒤에 답한다.
4. **유일 제약으로 batch가 되돌아가면 1부터 다시 한다(최대 3회).** 어느 제약이 걸렸는지 가리지 않는다. 1에서 기록이 보이면 같은 key의 다른 요청이 먼저 commit한 것이다. 저장된 결과로 답한다. 기록이 없으면 다른 command가 같은 `seq`를 먼저 쓴 것이다. 2에서 새 head로 다시 판단한다. 3회 뒤에도 안 되면 `STORE_UNAVAILABLE`이다.
5. **idempotency 기록은 commit부터 90일 둔다(제안).** key는 command를 만든 쪽이 정한 UUIDv7이라 만든 시각을 담는다. 기록이 없고 89일보다 오래된 key의 command는 다시 실행하지 않고 `OPERATION_EXPIRED`로 거절한다. 기기는 그것을 "반영하지 못한 기록"으로 옮긴다([0008](0008-sync-outbox-pwa.md)). 지난 기록은 주기 일이 지운다. key의 형식, 시계 오차의 허용(앞선 쪽 24시간), 만료가 보존보다 하루 짧은 이유는 [0003](0003-one-declaration-three-surfaces.md) 결정 10에 있다. effect-local이 보존이 끝난 receipt를 같은 방식으로 다룬다(비공개 자료 `04-effect-ecosystem` 3.8).
6. **ORM은 drizzle이고 adapter 안에만 있다.** `adapters/src/sql-d1`과 `adapters/src/account-better-auth`. 표 정의는 domain의 Schema와 별개이고 adapter가 옮긴다. `account-better-auth`는 `sql-d1`을 import하지 않는다. composition root가 넘긴 D1 binding 위에 `drizzle-orm/d1`(Promise) instance를 따로 열고, 그 instance는 `auth_*` 표만 안다([0009](0009-auth-better-auth.md)). module이 쓰는 SQL client는 `sql-d1` 하나다.
7. **schema 파일.** `auth.gen.ts`(better-auth CLI가 생성), `journal.ts`, plugin마다 `schema/<plugin>.ts`. 도메인 표는 `auth_user.id`를 값으로만 들고 foreign key를 걸지 않는다.
8. **event payload는 JSON text 열이다.** domain Schema로 encode하고 `Schema.fromJsonString`으로 decode한다. 표의 열은 찾는 데 쓰는 것만 둔다.
9. **driver는 하나다.** D1(`drizzle-orm/effect-d1`, drizzle 1.0.0-rc.6)이다. test도 workerd의 D1에서 돈다. miniflare가 띄우고, `vp dev`와 `wrangler dev`가 쓰는 것과 같은 workerd다([0001](0001-layers-and-lint.md) 결정 8). 앞 판의 시험용 `bun:sqlite` driver는 두지 않는다. 같은 SQL을 두 engine에서 돌릴 이유가 없어졌다.
10. **"여러 문장을 한 번에 원자적으로"는 adapter의 함수 하나(`commit`)에 있다.** drizzle의 `effect-d1`에는 `batch`가 없고 그 `transaction`은 D1이 지원하지 않는 `withTransaction`을 부른다 `[확인: kino의 node_modules, drizzle-orm 1.0.0-rc.4의 effect-d1/session.js]`. `@effect/sql-d1` 4.1.5의 `D1Client.batch(statements)`가 원자적 D1 batch를 낸다(비공개 자료 `05-platform-and-sync` 1.1이 package 소스에서 확인). `commit`은 그것을 쓴다(제안). drizzle의 `toSQL()` 결과를 `D1Client.batch`의 statement로 넘기는 방법은 확인되지 않았다. 안 되면 `commit`이 D1 binding의 `prepare(sql).bind(...params)`와 `batch()`를 직접 부른다. 이 길은 실험으로 확인됐다. 증분 0에서 하나로 정하고 하나만 둔다.
11. **D1의 제약 가운데 설계에 닿는 것**(같은 문서 1.1).

| 제약 | 값 | 닿는 곳 |
|---|---|---|
| 호출당 query | 무료 50. `batch()`는 안의 문장 수와 무관하게 1개 `[확인: https://developers.cloudflare.com/d1/platform/limits/]` | 한 command는 읽기 3 + batch 1회 = 4다 |
| 문장당 bound parameter | 100(실험: 101개에서 거절) | 한 문장에 넣는 행 수를 제한한다. 열 10개면 10행이다. `ApplyImport`와 `RebuildProjections`가 닿는다 |
| 쿼리 시간 | 30초(batch 전체) | `RebuildProjections`를 chunk로 나눈다 |
| 쓰기 행 | 무료 하루 100,000. index도 행으로 센다 | command당 쓰기 행을 index까지 세어 약 15행으로 잡는다([0015](0015-observability-cost-privacy.md)) |
| 행 크기 | 2 MB | 사진은 R2에 있다. 일기 한 편은 닿지 않는다 |
| DB 하나의 처리량 | 단일 thread | 사람이 늘 때 먼저 닿는 한도가 아니다. 크기가 먼저다 |
| DB 크기 | 무료 500 MB, 유료 10 GB `[확인: 2026-11-25]` | 아래 12 |

12. **용량 추정은 구조의 제한이 아니다.** 사람당 연 약 70 MB(index와 projection 포함 추정)다. 2명이면 무료 500 MB에 약 3.5년, 10명이면 첫 해에 무료 한도를 넘어 Workers Paid가 필요하고, 100명이면 DB 하나의 10 GB에 1–2년이다. 그때 저장을 사람별로 나눈다(아래 버린 옵션의 조건).
13. **migration.** `drizzle-kit generate`만 쓴다. trigger 같은 사용자 SQL은 `generate --custom`이다. `push`를 쓰지 않는다. 적용된 migration을 고치지 않는다. 더하기만 한다(표와 열 추가). 적용은 `wrangler d1 migrations apply`다.
    - **갱신(2026-12-22).** 배포와 build를 `cf`로 옮기고 wrangler를 뺐다([0001](0001-layers-and-lint.md) 결정 8의 갱신). 원격 적용은 `cf d1 migrations apply`다. 명령의 인자는 `tools/lib/d1.ts` 한 곳에 있고, 배포 script는 적용한 뒤 `cf d1 migrations list`가 빈 목록일 때만 배포한다(`tools/lib/deploy-guards.ts`). 이 ADR의 다른 `wrangler` 서술은 그 전의 것이다.
14. **배포에서는 in-memory adapter를 거절한다.** profile T1의 뜻이다([0012](0012-durable-execution.md)).

B안: Neon(Postgres) + Hyperdrive. 수치는 비공개 자료 `05-platform-and-sync` 1.2–1.3이 Neon과 Cloudflare의 문서에서 확인했다. 이 세션에서 다시 읽지 않았다.

| | D1(지금) | Neon + Hyperdrive(B안) |
|---|---|---|
| 한 command의 원자성 | batch 하나. 읽기는 batch 밖 | 대화형 트랜잭션과 사람별 advisory lock |
| append-only | trigger(안전망) | trigger와 role의 권한(경계) |
| 지연과 CPU | binding 호출. driver가 없다 | Worker → Hyperdrive → Neon. APAC region은 싱가포르와 시드니뿐이다. 유휴 5분 뒤 꺼지고 다음 query에 수백 ms가 든다 |
| 무료 한도 | DB 500 MB, 쓰기 하루 10만 행 | Neon 1 GB와 월 100 CU-hour, Hyperdrive 하루 10만 query |
| 복구 | Time Travel 7일 | history 6시간 |
| 운영 | Cloudflare 한 곳 | 두 곳. secret 하나 더 |
| 옮길 때 다시 쓰는 것 | — | schema 파일(`sqliteTable` → `pgTable`, JSON 열, 날짜), `sql-d1` adapter를 Postgres adapter로, better-auth의 provider를 `pg`로, journal 옮기기. domain, application, contract, 웹은 그대로다 |

전환 조건(하나라도).

- 증분 0의 원격 확인에서 batch의 원자성, trigger, migration 가운데 하나가 로컬과 다르다.
- 사람 사이를 가로지르는 트랜잭션이 필요해진다.
- 동시 쓰기 재시도가 하루 10회를 넘는다.

D1과 Neon을 함께 두지 않는다. 옮기면 D1 adapter를 지운다.

## 받치는 기능

모든 기능의 저장. 특히 cloud-sync(순번), backup-export(journal 읽기).

## 버린 옵션

| 옵션 | 지금 | 이유와 근거 | 다시 볼 조건 |
|---|---|---|---|
| 사용자당 Durable Object + SQLite가 기록원본 | 지금은 안 씀(허용된 선택지) | (1) 저장소가 둘이 된다. better-auth는 로그인 전에 읽는 전역 표가 필요하다. (2) migration이 객체마다 돈다. (3) journey가 한 곳에서 SQL로 들여다볼 수 없다. (4) 한 사람의 쓰기는 유일 제약 재시도로 직렬화된다(로컬 실험). (5) 내부 선례가 없다(팀 관례 조사 5절. 비공개 자료) | 동시 쓰기 재시도가 하루 10회를 넘는다. DB 하나의 크기 한도에 닿는다. 사람별 격리나 삭제가 요구된다. 기기 사이 실시간 반영이 요구되면 저장이 아니라 hint 채널이 먼저다([0016](0016-runtime-and-alternatives.md)). 그때의 driver는 `drizzle-orm/effect-sqlite-do`다 |
| Neon(Postgres) + Hyperdrive | 지금은 안 씀(B안) | 위 표. D1의 불확실이 로컬에서 풀렸다. 옮기면 운영이 두 곳이 되고 한국에서 가장 가까운 region이 싱가포르다 | 위 전환 조건 |
| Supabase | 안 씀 | journey: "supabase 는 싫더라. 그냥 pg 가 아니여서." | — |
| D1을 사람마다 하나씩 | 안 씀 | 무료 계정의 DB는 10개다. binding이 배포 때 정해진다 | — |
| drizzle 없이 `@effect/sql-d1`만(agent-memory, oqa의 방식) | 안 씀 | journey가 drizzle을 지정했다. better-auth의 adapter도 drizzle이다. `@effect/sql-d1`은 `commit`의 batch에만 쓴다 | — |
| drizzle `latest`(0.45) | 안 씀 | Effect driver(`effect-d1`)가 1.0.0-rc에만 있다 `[확인: package exports]`. kino가 rc를 쓴다 | — |
| D1의 `transaction`에 기대기 | 안 씀 | D1에는 대화형 트랜잭션이 없다. batch만 원자적이다 `[확인: https://developers.cloudflare.com/d1/worker-api/d1-database/]` | — |
| 시험용 `bun:sqlite` driver(앞 판) | 안 씀 | SQL이 두 engine에서 돈다. D1의 batch와 유일 제약의 동작은 D1에서 확인해야 한다 | — |
| idempotency 기록을 영구히 | 안 씀 | 표가 끝없이 자란다. 90일 넘게 보내지 못한 command는 본인이 다시 보는 편이 맞다 `[INFERENCE]` | 90일 넘게 offline인 기기가 실제로 생긴다 |
| KV에 projection 캐시 | 안 씀 | 정본이 둘로 보인다. 읽기는 D1로 충분하다 | — |

## 결과

- 좋아지는 것: 저장소가 하나다. `wrangler d1 execute`로 바로 본다. 백업과 복구가 한 곳이다.
- 좋아지는 것: test와 개발 서버가 같은 workerd의 D1에서 돈다. production의 D1과 같은지는 같은 suite를 원격에 돌려서 본다.
- 치르는 것: 모든 사람이 한 DB의 쓰기 thread를 나눈다. 사람 수가 늘 때 먼저 닿는 것은 처리량이 아니라 크기다(결정 12).
- 치르는 것: `commit`이 drizzle driver 밖에서 batch를 낸다. drizzle은 문장을 만들고 `D1Client.batch`나 D1 binding이 실행한다.
- 치르는 것: 한 command의 읽기와 쓰기가 한 트랜잭션이 아니다. 그 사이의 경쟁은 유일 제약과 재시도가 받는다.
- drizzle 1.0은 rc다(rc.6). kino는 rc.4에 patch를 댔다. 버전을 catalog 한 곳에 고정한다.

## journey가 정할 것

- 증분 0의 원격 확인이 로컬과 같으면 D1로 간다. 이 판단에 동의하는가.

## 확인하지 못한 것

- 원격 D1에서 batch의 원자성과 유일 제약의 동작이 로컬과 같은지. 증분 0의 conformance suite(끊김, 재시도, 같은 key의 동시 요청, 다른 key의 동시 요청, 기록이 지워진 뒤의 오래된 key, 24시간 넘게 앞선 key)를 고정한 workerd와 원격에서 돌린다.
- drizzle의 `toSQL()` 결과를 `D1Client.batch`의 statement로 넘기는 방법(결정 10).
- Effect, drizzle, better-auth를 올린 Worker의 cold start와 CPU 시간([0015](0015-observability-cost-privacy.md)).
- `@effect/sql-pg`와 drizzle의 Effect Postgres client가 Workers와 Hyperdrive에서 도는지. Neon으로 갈 때 확인한다.
- 사람당 연 70 MB는 추정이다. 증분 3 뒤에 실제 행 크기로 다시 센다.
