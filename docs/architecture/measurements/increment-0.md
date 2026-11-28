# 증분 0의 측정

[architecture.md](../architecture.md) 8장 증분 0과 9.2장의 위험을 잰 결과다. 이 문서는 숫자와 통과 여부를 남긴다. 해석과 결정은 [0004](../adr/0004-journal-and-projections.md)와 [0007](../adr/0007-d1-drizzle-storage.md)에 있다.

## D1 batch의 idempotency suite

**무엇을 돌렸나.** `.canon/specs/kind=feature/area=app/commit.feature`의 8개 scenario(`app.commit.01`–`08`)를 같은 코드로 두 곳에서 돌렸다. 케이스는 `packages/adapters/test/sql-d1/cases.ts`의 Effect 프로그램이고, 시험은 이 파일만 부른다.

- 로컬: `vp test run packages/adapters/test`. miniflare가 띄운 workerd의 D1에 레포의 migration 파일을 순서대로 적용하고 8개를 돌린다.
- 원격: `tools/remote-suite`의 임시 Worker(`nabom-log-dev-suite`)가 `cases.ts`를 묶어 진짜 D1(`nabom-log-dev`)에 대고 돌렸다. `cf deploy`로 올리고, `curl -X POST /run?case=…`로 케이스마다 한 번씩과 전체를 한 번 돌린 뒤 `cf workers delete`로 지웠다. 지운 뒤 같은 주소는 404이고 `cf workers list`는 비어 있다. 비밀(bearer)은 배포 때 `--secrets-file`로 올렸고 Worker와 함께 사라졌다. 케이스마다 무작위 owner를 쓰므로 append-only journal을 지우지 않았다. 원격 D1에는 시험이 남긴 행이 있다(journal, idempotency, `trial_items`).

**버전.** miniflare 5.20261117.0-beta(workerd 1.20261117.1), wrangler 4.164.0, drizzle-orm와 drizzle-kit 1.0.0-rc.6, effect와 `@effect/sql-d1` 4.1.5, vitest 5.1.1, `compatibility_date` 2026-11-17. 원격 D1: `nabom-log-dev`, `database_id` `964b357b-b054-4d94-808a-61a90febbca5`(2026-11-25 생성, primary 위치 APAC). 임시 Worker가 돈 colo는 LAX였고 D1은 SIN의 primary가 답했다(`cf d1 query`의 `served_by_colo`). 그래서 원격의 시간에는 대륙 사이의 왕복이 든다.

**batch의 방법: 하나만 썼다.** `@effect/sql-d1` 4.1.5의 `D1Client.batch`에 drizzle의 `toSQL()`이 낸 `{ sql, params }`를 `client.unsafe(sql, params)`로 감싸 넘긴다. 로컬과 원격에서 모두 됐다. D1 binding의 `prepare().bind()`와 `batch()`를 직접 부르는 길은 두지 않았다. 읽기(idempotency 기록, journal head, `TrialStore.list`)는 `drizzle-orm/effect-d1`이 같은 `D1Client`로 한다. 두 가지를 알아 두어야 한다.

- `D1Client.batch`는 실패를 모두 `UnknownError`로 싼다(소스의 `classifyError`). `UniqueViolation`으로 가르지 않는다. 그래서 `commit`은 driver의 메시지에 `UNIQUE constraint failed`가 있는지 보고 재시도를 정한다.
- `commit`은 D1 binding을 받지 않고 환경의 `D1Client`를 쓴다. composition root가 `SqlD1(env.DB)` layer를 준다. `TrialStoreD1(db)`는 binding을 받아 그 layer를 스스로 붙인다.

**케이스별 결과(로컬 / 원격).** 모두 통과했고 로컬과 원격의 판정은 같다. 시간은 케이스 하나를 돌린 ms다(로컬: 8개를 3번 돌린 범위, 원격: 케이스별 요청 한 번과 전체 요청 한 번의 범위).

| scenario | 판정 로컬 / 원격 | 로컬 ms | 원격 ms |
|---|---|---|---|
| app.commit.01 같은 key 다시 보냄 | 통과 / 통과 | 63–65 | 1169–1175 |
| app.commit.02 같은 key 다른 입력 | 통과 / 통과 | 50–61 | 1163–1237 |
| app.commit.03 같은 key 동시 5개 | 통과 / 통과 | 120–143 | 1121–1445 |
| app.commit.04 다른 key 동시(N=3, N=5) | 통과 / 통과 | 263–307 | 4151–4578 |
| app.commit.05 batch 중간 실패 | 통과 / 통과 | 84–89 | 3035–3060 |
| app.commit.06 지워진 뒤 89일 넘은 key | 통과 / 통과 | 40–47 | 1281–1367 |
| app.commit.07 24시간 넘게 앞선 key | 통과 / 통과 | 9–12 | 365–371 |
| app.commit.08 trigger | 통과 / 통과 | 106–111 | 3355–3420 |

원격의 전체 요청 한 번은 16.7초가 걸렸고 CPU 한도에 걸리지 않았다.

**각 케이스가 확인한 것.**

- 01: 두 번째 보냄은 저장된 결과를 받고 plan을 부르지 않으며 journal event가 1개, idempotency 기록이 1개다.
- 02: `OperationReused`이고 plan을 부르지 않으며 더 쓰인 행이 없다.
- 03: 같은 key와 입력의 동시 5개가 모두 같은 결과를 받고 journal event가 1개다. plan은 5번 돌았다(진 쪽 넷은 batch가 유일 제약에 걸려 1로 돌아가 저장된 결과를 읽는다).
- 05: (a) 둘째 문장이 이미 있는 `(owner, seq)`를 쓰는 batch는 첫 문장의 idempotency 행도 남기지 않는다. (b) `commit`의 마지막 문장(projection)이 있는 id를 쓰면 plan을 3번 돌고 `StoreUnavailable`이며 idempotency 행도 event도 남지 않는다.
- 06: 기록을 지운 뒤(Cron이 하는 일을 `DELETE`로 대신했다) 90일 뒤의 같은 key는 plan을 부르지 않고 `OperationExpired`이며 아무것도 쓰이지 않는다.
- 07: 서버 시각보다 24시간 1초 앞선 key는 `InputInvalid`(`field` `idempotencyKey`)이고 아무것도 쓰이지 않는다.
- 08: journal의 `UPDATE`(payload, actor)와 `DELETE`는 `journal is append-only`로 거절되고 행이 그대로다. 같은 케이스가 ADR 0004의 두 통과 경로도 확인했다: `erasures` 표식을 먼저 넣은 batch의 `payload` `UPDATE`는 통과하고, 표식이 있어도 `actor`를 바꾸는 `UPDATE`는 batch째 거절되며 표식도 남지 않는다. `purges` 표식과 함께한 `DELETE`는 통과한다.

**시간.** 시험은 `Clock` 서비스를 케이스마다 고정한 값으로 준다(`Effect.provideService(Clock.Clock, …)`). 89일, 24시간 같은 경계가 실제 시간을 기다리지 않는다. 원격 Worker도 같은 방법이다.

**다른 key의 동시 요청: 몇 개가 commit됐나.** 같은 owner에게 다른 key의 command를 동시에 보냈다. 재시도 예산은 3회다.

| | 로컬 | 원격 |
|---|---|---|
| N=3 | 3개 모두 commit(plan 6번) | 3개 모두 commit(plan 6번) |
| N=5 | **3개 commit, 2개 `StoreUnavailable`**(plan 12번) | **3개 commit, 2개 `StoreUnavailable`**(plan 12번) |
| 되풀이 | 로컬 3번 모두 같은 숫자 | 원격 5번(케이스별 1번, 되풀이 3번, 전체 요청 1번) 모두 같은 숫자 |

N=5에서 commit된 3개의 seq는 1, 2, 3이고 빈틈과 중복이 없으며 idempotency 기록 수가 commit 수와 같다. 실패한 둘은 모두 `StoreUnavailable`이고 아무것도 쓰지 않았다. 계약이 지키는 것(commit되거나 `StoreUnavailable`이고, seq에 빈틈과 중복이 없고, commit 수가 성공 수와 같다)은 지켜졌다.

**결과의 읽기.** 다섯이 한 걸음씩 맞춰 달리므로 매 회전에서 하나만 이기고 나머지 전부가 부딪친다. 그래서 plan이 N=3에서 3+2+1=6번, N=5에서 5+4+3=12번 돈다. 한 caller는 자기보다 먼저 commit한 command 수만큼만 지므로, 같은 owner의 동시 command가 3개 이하일 때만 모두 commit된다는 것이 재시도 예산 3회의 보장이다. 4개부터는 `StoreUnavailable`이 나올 수 있고 5개에서는 실제로 나왔다.

**표시할 것: 재시도 예산 3회는 N=5에 빡빡하다.** [0007](../adr/0007-d1-drizzle-storage.md)의 전환 조건 "동시 쓰기 재시도가 하루 10회를 넘는다"에 비추면, 한 owner에게 command 5개를 한꺼번에 보내는 한 번이 이미 재시도 7번(plan 12번 − 5번)이다. 기기의 outbox가 쌓인 command를 병렬로 보내면 이 한 번으로 한도에 닿는다. 두 가지 중 하나를 정해야 한다: outbox가 한 owner의 command를 하나씩 보낸다([0008](../adr/0008-sync-outbox-pwa.md)), 또는 예산을 늘린다. `StoreUnavailable`은 `503 + Retry-After`이고 같은 key로 다시 보내면 되므로 데이터는 잃지 않는다. 이 문서는 정하지 않는다.

**로컬과 원격이 다른 곳.** 판정과 숫자에서는 없다. 아래는 구현에서 만난 로컬 도구의 차이다.

- miniflare 5.20261117.0-beta는 옛 평평한 옵션(`modules`, `script`, `d1Databases`)을 받지 않는다. `workers: [{ config: { name, compatibilityDate, manifest: { mainModule, modules }, env: { DB: { type: "d1", id } } } }]`로 줘야 한다. miniflare의 README는 아직 옛 형태를 적고 있다. [0001](../adr/0001-layers-and-lint.md)이 "miniflare를 직접 띄우는 길"로 적은 것의 모양이 이렇다.

## trigger가 든 migration

**migration 파일.** `drizzle-kit generate`(표와 index)와 `drizzle-kit generate --custom`(trigger 둘)이 만들었다. 표는 `journal`, `idempotency`, `erasures`, `purges`, `trial_items`이고 trigger는 `journal_no_update`, `journal_no_delete`다. 생성한 파일은 고치지 않았고 custom 파일에 SQL만 썼다.

**drizzle-kit 1.0.0-rc.6의 배치.** 파일 하나가 아니라 migration마다 폴더(`migrations/<시각>_<이름>/migration.sql`과 `snapshot.json`)를 만든다. wrangler의 기본 설정은 `migrations_dir`의 평평한 `*.sql`만 본다. 그래서 `apps/api/wrangler.jsonc`에 `"migrations_pattern": "../../packages/adapters/migrations/*/migration.sql"`을 더했다. `cf d1 migrations apply`는 `--dir migrations --pattern 'migrations/*/migration.sql'`을 준다(pattern은 `--dir`로 시작해야 한다).

**trigger의 `WHEN`.** `payload` 밖의 모든 열을 `OLD`와 견준다. `occurred_at`과 `cause`는 NULL일 수 있어서 `=`가 아니라 `IS`로 견준다. `=`로 견주면 NULL 열이 있는 행에서 조건이 NULL이 되고 `WHEN NOT (…)`이 거짓이 되어 trigger가 발화하지 않고 `UPDATE`가 지나간다. ADR 0004의 예시 SQL이 견주는 열(`owner`, `seq`, `at`)은 NULL이 아니라서 `=`로 충분했다. 실제 열에는 NULL이 가능한 둘이 있다.

**적용 결과.** `BEGIN … END;`가 든 trigger는 문장이 쪼개지지 않고 한 문장으로 적용됐다. 처리해야 할 문제는 없었다.

| 명령 | 결과 |
|---|---|
| `wrangler d1 migrations apply nabom-log-dev --local` | 첫 migration "6 commands executed"(표 다섯, 기록 한 줄), 둘째 "3 commands executed"(trigger 둘, 기록 한 줄). 두 파일 모두 ✅ |
| `cf d1 migrations apply <id> --local` | 두 파일 모두 ✅. `sqlite_master`에 trigger 둘 |
| `cf d1 migrations apply <id>`(원격. `cf`에는 `--remote`가 없고 `--local`이 없으면 원격이다) | 두 파일 모두 ✅. `cf d1 query`로 읽은 `sqlite_master`에 표와 trigger 둘이 있다 |

`wrangler d1 execute --local`로 표식 없이 `UPDATE`하면 `journal is append-only: SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_TRIGGER)`로 거절된다. 원격에서의 동작은 `app.commit.08`이 진짜 D1에서 통과한 것으로 확인했다(위 표). 로컬 시험은 같은 파일을 `--> statement-breakpoint`에서 잘라 문장마다 `prepare().run()`으로 적용한다. 쪼개는 일은 시험 쪽의 몫이고 wrangler와 `cf`는 스스로 쪼갠다.

**원격이 로컬과 다른가.** batch의 원자성, trigger, migration 모두 다르지 않았다. [0007](../adr/0007-d1-drizzle-storage.md)의 전환 조건 첫째(원격 확인에서 하나가 로컬과 다르다)는 이 측정에서 성립하지 않았다.

**`cf deploy`에 대해.** 이 측정의 임시 Worker를 `cf deploy`로 올리려면 `wrangler.jsonc`가 아니라 `cloudflare.config.ts`가 필요했고(`cf`가 `--experimental-new-config`로 wrangler를 부른다), 그 Worker의 `package.json`에 `cf`와 `wrangler`가 설치돼 있어야 했다(루트로 끌어올린 wrangler는 인정하지 않는다). `tools/remote-suite`는 레포의 workspace가 아니라서 `npm install --no-package-lock`으로 따로 설치한다. 이 설치는 workerd 1.20261117.1 옆에 1.20261123.1도 들인다(`tools/remote-suite/node_modules`만의 일이고 루트 lockfile은 한 판이다). `apps/api`는 같은 길을 쓰지 않는다. `cf deploy`의 자동 설정은 `@cloudflare/vite-plugin` 2.0 beta와 `cloudflare.config.ts`를 들이려 했고, 카탈로그는 1.70.1을 고정한다. 그래서 `apps/api`의 배포는 `bun run deploy:dev`(`tools/deploy-dev.ts`)다. 카탈로그의 wrangler 4.164.0이 `cf`의 personal 프로필 OAuth token으로 `wrangler deploy`를 한다. 그 프로필이 아니면 거절한다.

## dev Worker와 QUERY

**배포.** `bun run deploy:dev`로 `nabom-log-dev`를 올렸다: https://nabom-log-dev.<subdomain>.workers.dev (personal 계정의 workers.dev. 도메인 `nabom.chorok.day`는 운영 Worker를 만들 때 붙인다. 증분 0에서는 붙이지 않았다). 번들은 1206 KiB(gzip 282 KiB), Worker 시작 시간 44 ms. 정적 에셋 하나(`/query-check`)가 같이 올라간다. D1은 `nabom-log-dev`(APAC), migration은 위에서 원격에 적용했다. 되돌리기: `wrangler rollback`(바로 앞 Worker 버전. data는 그대로).

**`curl -X QUERY`.** dev Worker에 닿는다.

| 요청 | 결과 |
|---|---|
| `GET /v1/status` | 200, `{"ok":true,"data":{"service":"nabom-log","build":"dev"},"meta":{…}}` |
| `QUERY /v1/trial-items`, `Content-Type: application/json`, body `{"where":{"status":"open"}}` | 200, `{ok:true,data:{items:[…]}}`. 응답에 `Accept-Query: application/json`, `Cache-Control: no-store` |
| `GET /v1/nope` | 404, `{"ok":false,"error":{"code":"ROUTE_NOT_FOUND",…}}` |

QUERY가 Cloudflare의 edge와 workerd를 통과한다. GET 판을 더할 이유가 이 경로에서는 없다([0003](../adr/0003-one-declaration-three-surfaces.md) 결정 9). 로컬 `vp dev`(포트 5173, workerd)에서도 같은 요청이 200이다.

**두 기기의 앱 안 `fetch`: 미확인.** 사람 손이 필요하다. 확인용 페이지는 https://nabom-log-dev.<subdomain>.workers.dev/query-check.html 이다(주소는 `/query-check`로 넘어간다). 열면 `fetch`로 `QUERY /v1/trial-items?limit=2`를 보내고 결과를 보여 준다: 통과하면 초록 "200 ok"와 `accept-query` 값, 막히면 빨간 "not sent"나 상태 코드와 기기의 UA. 확인할 곳은 Android Chrome(또뚱이)과 iOS Safari(journey), 둘 다 홈 화면에 설치한 PWA가 아니라 지금은 브라우저 탭이다. PWA 설치는 증분 1이라, 설치한 앱 안의 확인은 그때 다시 한다. 둘 다 아직 확인하지 않았다.

**로컬 개발.** `bun run dev`는 `apps/api`에서 Vite(포트 5173)로 Worker를 띄운다. 루트 `.env`는 `apps/api/.dev.vars` 링크로 읽힌다("Using secrets defined in .dev.vars"). 5173은 Google OAuth 승인 원본과 같은 포트다.

## 대표 요청의 CPU

**잰 것.** 대표 요청 셋의 Worker CPU 시간이다. 단위는 ms이고 Workers Logs의 호출 로그가 주는 `$workers.cpuTimeMs`는 정수라서 1 ms보다 잘게 보이지 않는다. 퍼센타일은 내보낸 행에서 nearest-rank로 직접 셌다(서비스의 추정값이 아니다). "첫 호출"은 그 Worker 버전의 로그에서 가장 이른 호출이다. 격리 단위(isolate)가 다시 만들어진 호출은 따로 가려내지 못했다.

| 요청 | 호출 수 | p50 | p99 | max | 평균 | 첫 호출 | 첫 호출 뺀 p99 | 7 ms 초과 | 10 ms 이상 |
|---|---|---|---|---|---|---|---|---|---|
| `GET /v1/status` (dev Worker) | 202 | 1 | **8** | 9 | 1.17 | 8 | 7 | 3 | 0 |
| `QUERY /v1/trial-items` limit 20 (dev Worker) | 202 | 3 | **25** | 31 | 4.11 | 25 | 21 | 14 | 11 |
| 쓰기 command 하나, `commit` (suite Worker) | 300 | 4 | **28** | 36 | 5.18 | 20 | 29 | 20 | 17 |

- 첫 호출 뺀 p50은 status 1, QUERY 3, commit 4이고 모두 위 p50과 같다. 첫 호출을 뺀 호출 수는 201, 201, 299다.
- 호출 하나의 wall time은 status가 p50 1 ms(max 11), QUERY가 p50 191 ms(p99 236, max 248), commit이 p50 561 ms(p99 649, max 752)다. D1이 SIN에 있고 Worker가 LAX에서 돌아 왕복이 든다(위 "D1 batch의 idempotency suite"). 첫 호출의 wall time은 QUERY 248 ms, commit 608 ms, status 8 ms다.
- 상태는 세 요청 모두 전부 200이고 outcome이 `ok`다. 10 ms 이상으로 쟀던 호출도 끊기지 않았다.
- 값의 분포(ms: 번수). status: 0: 58, 1: 101, 2: 24, 3: 10, 4: 3, 5: 1, 7: 2, 8: 1, 9: 2. QUERY: 1: 12, 2: 58, 3: 52, 4: 27, 5: 21, 6: 13, 7: 5, 8: 2, 9: 1, 10: 1, 11: 1, 12: 1, 13: 1, 14: 2, 19: 1, 21: 1, 25: 2, 31: 1. commit: 2: 1, 3: 86, 4: 83, 5: 58, 6: 29, 7: 23, 8: 1, 9: 2, 10: 4, 11: 1, 12: 2, 13: 1, 18: 1, 19: 2, 20: 1, 21: 1, 28: 1, 29: 1, 34: 1, 36: 1.

**한도와 견줌.** 무료 Workers의 호출당 CPU 한도는 10 ms이고 이 설계가 정한 유료 전환선은 p99 7 ms다(architecture.md 9.1 결정 4).

| 요청 | p99 | 7 ms 선 | 10 ms 한도 |
|---|---|---|---|
| `GET /v1/status` | 8 ms(첫 호출 뺀 7 ms) | 첫 호출을 넣으면 넘고 빼면 같다 | 안쪽. 최대 9 ms |
| `QUERY /v1/trial-items` | 25 ms(첫 호출 뺀 21 ms) | 넘는다 | **넘는다.** 호출의 5.4%(11/202)가 10 ms 이상 |
| 쓰기 `commit` | 28 ms(첫 호출 뺀 29 ms) | 넘는다 | **넘는다.** 호출의 5.7%(17/300)가 10 ms 이상 |

쓰기와 QUERY의 p99는 무료 한도 10 ms와 전환선 7 ms를 모두 넘는다. 이 숫자만 보면 architecture.md 9.1 결정 4의 조건(p99가 7 ms를 넘으면 유료)에 닿는다. 유료 전환이나 Vercel Hobby 검토는 journey가 정한다. 이 문서는 정하지 않는다.

**설명하지 못한 두 가지.**

- 10 ms 이상이던 호출이 모두 200으로 끝났다. `cf accounts subscriptions get`(personal 계정)은 구독으로 "R2 Paid" 하나만 돌려주고 Workers 유료 구독은 보이지 않는다. 무료 한도가 이 호출들을 끊어야 했는지, 로그의 CPU 시간이 한도가 세는 것과 같은 값인지 이 측정으로는 가리지 못했다. 같은 값을 한도의 근거로 쓰기 전에 확인이 필요하다.
- 꼬리(10 ms 이상, 최대 36 ms)가 어디서 오는지 보지 않았다. 대부분의 호출은 commit이 2–6 ms, QUERY가 1–6 ms인데 몇 퍼센트가 그 몇 배다. 원인은 이 측정으로 모른다.

**방법.**

- **commit.** `tools/remote-suite`의 임시 Worker(`nabom-log-dev-suite`)에 `POST /commit-once`를 더하고 observability를 켜서 다시 배포했다. 한 호출은 무작위 owner와 새 UUIDv7 key로 `commit` 하나를 하고(`trial_items` 한 행과 journal event 하나, idempotency 행 하나), bearer 비밀로 보호한다. 순차 `curl`로 서로 다른 호출 300번을 보냈다(한 호출에 commit 하나, 호출 사이에 겹침 없음). 첫 호출은 배포 직후의 첫 요청이다. 호출마다 D1 client layer와 drizzle 객체를 새로 만들고 비밀을 SHA-256으로 견주는 일도 CPU에 든다. 실제 route가 layer를 얼마나 자주 만드는지는 이 측정에 없다. suite Worker는 시험 코드(`cases.ts`)까지 묶인 별도의 Worker라서 dev Worker의 bundle과 다르다.
- **status와 QUERY.** dev Worker `nabom-log-dev`에 journey 쪽 세션이 각 200번을 보냈고, 로그에는 앞서 손으로 보낸 호출 2번씩이 더 있다(위 호출 수 202). QUERY는 `limit` 20, 조건 `status`와 `on`, 정렬 `name`이다. body는 로그에 남지 않아서 이 조건은 보낸 쪽의 말이다.
- **읽기.** `cf o11y telemetry query --view events`로 `$metadata.type`이 `cf-worker-event`인 호출 로그(호출마다 하나)를 service와 `$metadata.trigger`로 걸러 읽고, 한 행에서 `$workers.cpuTimeMs`, `$workers.wallTimeMs`, `outcome`을 뽑았다. 계정은 `--profile personal`로 고정했고 응답의 `accountId`가 personal 계정(`829448b0…`)인지 확인하고 읽었다. 로그가 모두 올라오는 데 1–2분이 걸려서 300개가 다 보인 뒤에 계산했다.
- **정리.** 측정 뒤 suite Worker를 `cf workers delete`로 지웠다. 같은 주소는 404이고 `cf workers list`에는 `nabom-log-dev`만 남았다. 비밀 파일은 지웠다. 원격 D1에는 commit 300번이 남긴 행(journal, idempotency, `trial_items`가 300개씩)이 있다.
