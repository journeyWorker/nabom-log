# 0003. 한 번 선언한 port에서 API·CLI·MCP를 만든다

상태: 제안(2026-11-25에 고침). 근거: 지정. journey가 정한 것은 넷이다: CLI·MCP·API가 같은 계약, 응답은 atip, 읽기는 HTTP QUERY 메소드, query body는 MongoDB 규격. collection 이름과 operation 목록은 제안이다.

## 맥락

journey의 말.

- 2026-11-21: "effect 기반이어도 cli, mcp, api가 같은 인터페이스로 헥사고날하게 작동해야 해."
- 2026-11-25: "내가 http 의 QUERY 메소드를 쓰라고 했는데 가이드 문서가 잘못된듯." "아니 :query 는 안쓰고. QUERY http method 로 하는게 맞지? 쿼리 body 는 mongodb 규격인거 알지? 내가 저거 콜론 쓰지말라고 했던거 같은데. kino 는 이전에 만든거라 그렇지만." "cli, mcp, http 한 표면은 이미 구현해놓은게 있지 않아 다른데서?"

이 ADR의 앞 판은 경로를 `/v1/<module>/<noun>/<verb>`로 하고 읽기를 `GET`의 URL query로 했다. 둘 다 팀의 URL 규칙과 어긋난다. 규칙은 journey가 2026-11-19에 승인한 것이다(팀의 URL 규칙 문서. 비공개 자료. 팀 메모리의 "URL paths: GET lists, QUERY lists with conditions" 지침과 "Reads take a Mongo-style JSON query" 지침이 요약한다). 이 판은 그 규칙을 따른다.

표준과 선례.

- HTTP QUERY는 RFC 10008(Standards Track, 2026-06)이다. safe이고 idempotent다. 형식을 모르면 415, 질의를 풀지 못하면 422다. 응답의 `Accept-Query`가 받는 형식을 알린다. 다른 출처로 보내면 preflight가 필요하다 `[확인: https://www.rfc-editor.org/rfc/rfc10008.txt]`.
- 나봄로그의 층은 QUERY를 통과시킨다: workerd(들어오는 요청과 나가는 fetch), WebKit과 Chrome의 `fetch`, Effect 4.1.5(`HttpMethod`의 `"QUERY"`, `HttpApiEndpoint.query`, `HttpClient.query`). Cache API는 GET만 저장한다. Workbox 7.4.1의 method 목록에는 QUERY가 없다(비공개 자료 `05-platform-and-sync` 6.3의 실험과 소스 확인. 이 세션에서 다시 돌리지 않았다).
- kino가 한 선언에서 HTTP와 MCP를 만든다. 파일은 `kino` 저장소 기준이다 `[확인: 2026-11-25 파일 존재]`.

| 역할 | kino의 파일 | 나봄로그에서 |
|---|---|---|
| 선언 | `packages/contract/src/operations/spec.ts` | published port의 spec([0002](0002-kernel-and-modules.md)) |
| 목록과 표면별 filter | `packages/contract/src/operations/catalog.ts` | plugin의 `ports` 기여를 모은 것. `surfaces`로 거른다 |
| 이름마다 type 검사되는 표 | `packages/contract/src/operations/table.ts`, `apps/kino/test/operations/completeness.test-d.ts` | 같은 방식. 빠지면 compile되지 않는다 |
| 한 곳에서 만나는 지점 | `apps/kino/src/operations.ts`, `apps/kino/src/operations/registry.ts` | port wrapper |
| HTTP | `apps/kino/src/http.ts`(`HttpApiBuilder.group(...).handleAll(...)`, schema 오류를 envelope로 바꾸는 middleware) | `apps/api/src/edge-http` |
| MCP | `apps/kino/src/mcp.ts`(`Toolkit`, `McpServer.toolkit`) | `apps/api/src/edge-mcp` |
| 조립 | `apps/kino/src/app-layer.ts` | `apps/api/src/app-layer.ts` |
| envelope | `apps/kino/src/response.ts`, `apps/kino/src/operations/envelope.ts` | atip envelope로 바꾼다 |

kino에서 따르지 않는 것: `POST /v1/{collection}:query`와 경로의 콜론(journey: 이전 방식), operation마다 MCP tool 하나, 소문자 failure code, stdio MCP, CLI가 use case를 직접 실행하는 것.

- forca(Rust)는 정의 하나에서 CLI와 MCP를 만들고 MCP는 영역마다 tool 하나 `{ op, args }`다(`forca/crates/forca-cli/src/{cli,schema,mcp,docargs}.rs`).
- query의 검증은 oqa가 가깝다. `parseQuery`가 요청을 collection의 registry에 맞춰 검증하고, 문제마다 JSON pointer와 허용 집합을 돌려주며, CLI가 같은 검증을 보내기 전에 돈다(`oqa/packages/contract/src/{query,query-collections}.ts`).

## 결정

1. **선언의 자리.** published port의 spec이다([0002](0002-kernel-and-modules.md)). spec은 `packages/contract`의 data이고 Effect service가 아니다. 그래서 웹과 CLI가 application 없이 읽는다. spec은 collection과 그 operation을 적는다. operation마다 `effect`(`read`, `write`, `destructive`), `summary`, `input`, `output`, `schemaVersion`, `errors`, `idempotency`, `key`, `completion`, `audience`, `surfaces`, `examples`를 적는다. 표면을 손으로 나열하는 곳은 없다.
2. **operation의 이름은 `{collection}.{verb}`다.** collection은 복수 kebab-case 명사다(`plan-items.move`). 표준 동사는 `list`, `get`, `create`, `update`, `delete` 다섯이다. 그 밖의 동사는 action이다.
3. **HTTP의 method와 경로는 이름과 `effect`에서 나온다.** route마다 고르지 않는다.

| operation | HTTP |
|---|---|
| `list` | `GET /v1/{collection}?limit=…&cursor=…`. 조건이 있으면 `QUERY /v1/{collection}?limit=…&cursor=…`와 body `{ where, sort, include }`. 두 방식은 같은 목록의 답 `{ items, nextCursor? }`를 준다 |
| `get` | `GET /v1/{collection}/{id}` |
| `create`, `update`, `delete` | `POST /v1/{collection}`, `PATCH /v1/{collection}/{id}`, `DELETE /v1/{collection}/{id}` |
| 읽는 action | body가 있으면 `QUERY /v1/{collection}/{verb}`나 `QUERY /v1/{collection}/{id}/{verb}`, 없으면 `GET` |
| 바꾸는 action | 같은 경로에 `POST` |
| resource가 없는 operation | version의 뿌리에 둔다: `GET /v1/whoami`, `QUERY /v1/insights`. 가짜 collection을 만들지 않는다 |

4. **경로 규칙.** `GET`과 `QUERY`만 읽고 `POST`, `PATCH`, `DELETE`만 바꾼다. 읽기를 `POST`로 보내지 않는다. JSON을 URL의 문자열로 싣지 않는다. 경로에 콜론 접미사(`:query`, `:summarize`)를 쓰지 않는다. 동사는 slash 뒤의 마지막 마디다. plugin 이름은 경로에 없다. item 아래의 collection은 `/v1/{collection}/{id}/{collection}`이고, 부모에 하나뿐인 resource는 id 없는 단수 명사다(`/v1/photos/{id}/thumbnail`). 필드와 parameter는 camelCase다.
5. **query는 하나의 객체다.** `{ where, sort, include }`. HTTP에서는 QUERY의 JSON body, MCP에서는 `args`의 같은 필드, CLI에서는 `--filter`(where의 JSON), `--sort`, `--include`나 `--input` 문서의 같은 필드다.
   - `where`는 MongoDB 규격이다: `$eq $ne $lt $lte $gt $gte $in $nin $exists $contains $startsWith`, 논리 `$and $or $not`. 맨값은 `$eq`다. `$regex`, `$where`, raw SQL은 받지 않는다. 값은 bound parameter다.
   - collection마다 registry가 허용하는 필드, 연산자, 정렬 필드, `limit`의 상한을 정한다. registry는 spec의 일부다. registry에 없는 필드나 연산자는 무시하지 않고 `QUERY_INVALID`(422)로 거절하며 `field`에 JSON pointer를 싣는다. 무시하면 조건이 빠져 결과가 넓어진다.
   - 날짜는 `YYYY-MM-DD`다.
   - parser는 `packages/contract/src/query.ts` 하나다. 서버, 웹, CLI가 같은 parser를 쓴다.
6. **paging은 query 객체 밖에 있다.** `limit`과 `cursor`는 HTTP에서 URL parameter, MCP에서 `args.limit`과 `args.cursor`, CLI에서 `--limit`과 `--cursor`다(`--input`에 넣지 않는다). `limit`은 body의 member가 아니다. 다음 page는 HTTP와 MCP에서 `nextCursor`, CLI에서 `meta.page.nextCursor`다. cursor는 그것을 만든 query에 묶인다.
7. **QUERY의 세부.** 요청은 `Content-Type: application/json`이다. 응답은 `Accept-Query: application/json`을 싣는다. 모르는 형식은 415, 풀지 못하는 질의는 422다. idempotency key가 없다(safe). 다시 보내도 된다. SPA와 API가 같은 출처라 preflight가 없다. `<img>`, form, 주소창 이동은 QUERY를 못 보내므로 사진 bytes는 `GET`이다.
8. **QUERY 응답의 캐시.** Cache API는 GET만 저장한다. 그래서 service worker와 Workers cache는 QUERY 응답을 캐시하지 않는다. 응답은 `Cache-Control: no-store`다(개인 자료다). offline에서 마지막으로 본 것은 TanStack Query 캐시가 맡는다([0008](0008-sync-outbox-pwa.md)). query key는 `[operation 이름, { where, sort, include }, { limit, cursor }]`이고 body가 다르면 다른 항목이다. service worker는 `/v1/*`를 route로 잡지 않는다. 예외는 사진 bytes의 `GET`이다.
9. **GET을 함께 두지 않는다.** 조건이 있는 읽기의 GET 판은 없다. 증분 0에서 `curl -X QUERY`를 dev Worker에 보내고 두 기기(Android Chrome, iOS Safari)의 앱 안 `fetch`를 확인한다. 한 곳이라도 막히면 그 경로의 그 질의에만 GET을 더한다(팀 지침의 조건).
10. **쓰기와 idempotency key.** `POST`, `PATCH`, `DELETE`는 `Idempotency-Key` header를 요구한다(draft-ietf-httpapi-idempotency-key-header-09). CLI는 atip이 예약한 `--operation`, MCP는 `args.idempotencyKey`다. 세 표면의 key는 같은 계약을 따른다(제안).
    - **만드는 쪽.** command를 만드는 쪽(웹의 outbox, CLI, agent)이 command마다 하나를 만들고 재시도에 그대로 쓴다. 서버가 대신 만들지 않는다.
    - **형식.** UUIDv7(RFC 9562 `[기억]`)의 소문자 36자다. contract의 Schema `IdempotencyKey` 하나가 세 표면에서 검사한다. 없거나 형식이 아니면 `INPUT_INVALID`(400)이고 `field`가 그 표면의 자리(`Idempotency-Key`, `--operation`, `/idempotencyKey`)를 가리킨다.
    - **시계 오차.** key의 앞 48 bit가 만든 시각이다. port wrapper가 `Clock`과 견준다. 서버보다 24시간 넘게 앞선 key는 `INPUT_INVALID`다. 뒤진 쪽에는 따로 문턱이 없다. 만료의 문턱이 그 자리다.
    - **만료.** 기록은 commit부터 90일 둔다([0007](0007-d1-drizzle-storage.md)). 저장된 기록이 없고 key의 시각이 89일보다 오래됐으면 실행하지 않고 `OPERATION_EXPIRED`(409)로 거절한다. 만료가 보존보다 하루 짧은 것은 시계가 24시간까지 앞선 기기 때문이다. 그 key는 실제보다 하루 젊어 보이므로, 기록이 지워진 뒤에 온 재시도가 문턱 안쪽으로 보이지 않게 하루를 뺀다.
    - **순서.** 형식과 앞선 시각 → 저장된 기록 조회(있으면 저장된 결과나 `OPERATION_REUSED`) → 기록이 없고 89일보다 오래됐으면 `OPERATION_EXPIRED` → 실행.
    - **`OPERATION_EXPIRED`.** 나봄로그의 code이고 condition이 atip의 `EXPIRED`다(exit 2, retryable 아님). 같은 key로 다시 보내지 않는다. 다시 하려면 새 command다. 웹의 outbox는 "반영하지 못한 기록"으로 옮긴다([0008](0008-sync-outbox-pwa.md)). atip은 key를 문서에 적은 보존 기간 뒤에 다시 쓰지 말라고 한다(`atip/spec/atip-1.md` 12.4). 그 기간이 89일이다.
    - **시계가 뒤진 기기.** 89일 넘게 뒤졌으면 새 command가 모두 `OPERATION_EXPIRED`가 된다. 조용히 사라지지 않고 이유와 함께 보인다.
    - **내부 key.** Workflow의 step은 `<UUIDv7>/<suffix>`를 쓴다([0012](0012-durable-execution.md)). 표면은 suffix가 붙은 key를 받지 않는다. wrapper는 앞 36자에서 시각을 읽는다.
11. **CLI.** `apps/cli`가 spec을 `@journeykit/atip`의 `defineCommand`로 접고 `defineTool`로 묶는다. 명령은 `nabom <noun> <verb>`이고 명사는 단수다(`nabom plan-item move <id> --to 2026-11-26`. forca의 관례). item의 id는 operand다. `schema`, `--json`, `--input`은 library가 더한다. CLI에는 use case가 없고 같은 operation을 HTTP로 부른다.
12. **MCP.** plugin마다 tool 하나 `{ op, args }`다. `op`는 operation 이름이다(`{ op: "plan-items.move", args: { id, to, idempotencyKey } }`). 답은 HTTP와 같은 문서다. Worker에서는 Effect 4.1.5의 `McpServer.layerHttpRequestScoped`와 `McpProtocol.v2026_07_28`로 `/mcp`에 낸다. 요청마다 요청 scope에서 돌고 응답 뒤에 남는 fiber가 없다. session이 없는 revision만 받는다. 이 층에는 역방향 요청(`elicit`), 구독, session 종료가 없다. 나봄로그의 tool은 모두 요청과 응답이라 닿지 않는다. 인증은 `HttpRouter`의 middleware로 `Authenticator`를 붙인다([0009](0009-auth-better-auth.md)).
13. **HTTP의 진입.** `HttpRouter.toWebHandler`가 `Request → Response` 함수를 주고 Worker의 `fetch`가 그것을 부른다. 정적 SPA는 Workers static assets가 낸다. Worker가 받는 경로는 `/v1/*`, `/api/auth/*`, `/mcp`다. schema 검증 실패는 body 없는 400이 아니라 failure envelope로 바꾼다(kino의 방식).
14. **웹.** `shared/api`의 `call(operation, input)`이 같은 spec의 출력 Schema로 decode한다.
15. **envelope.** `{ ok: true, data, meta }` / `{ ok: false, error, meta }`. 없는 값은 생략한다. CLI는 atip/1 1.6 그대로다. HTTP와 MCP의 `meta`는 `requestId`, `schemaVersion`, `next?`, `warnings?`이고 `next`는 `{ method, path, body?, why }`다(agent-memory의 모양). 목록의 `data`는 `{ items, nextCursor? }`다.
16. **failure.** code는 `<SUBJECT>_<CONDITION>`이고 condition이 exit와 retryable을 정한다. registry는 `defineError`로 쓴 data다. tagged error → code 대응은 `Match.valueTags`로 써서 빠지면 compile되지 않는다. HTTP status는 condition에서 나오지 않는다. edge의 code → status 표 하나에서 나온다. 키가 registry의 code 전체라 빠지면 compile되지 않는다(`atip/spec/atip-1.md` 7.2–7.3, `agent-memory/src/http/errors.ts`의 `CODES`). 모든 쓰기 operation의 `errors`에는 key에서 오는 셋이 든다: `INPUT_INVALID`(400), `OPERATION_REUSED`(409), `OPERATION_EXPIRED`(409). code, status, outbox의 반응을 함께 적은 표는 `architecture.md` 4.2에 있다.
17. **생성물.** `/v1/openapi.json`, `/v1/operations`, `docs/cli/nabom.cli.json`은 생성기가 만들고 체크인된 파일과 바이트로 비교한다. Effect는 OpenAPI 3.1을 내고 QUERY를 `x-oai-additionalOperations` 아래에 둔다. 그대로 둘지 3.2의 `query` 키로 옮길지는 생성기를 지을 때 정한다.
18. **버전.** 출력은 `schemaVersion` `<major>.<minor>`. 뜻이 바뀌면 새 operation 이름이다. 옛 이름을 호환용으로 남기지 않는다. 옛 client는 `CLIENT_UNSUPPORTED`로 거절한다.
19. **미리 선언하지 않는다.** 구현하지 않은 operation은 spec에 없다. collection이 다섯 표준 동사를 다 가져야 하는 것도 아니다.

collection과 operation(제안). 이름은 내가 골랐다. journey나 canon의 brief가 다른 낱말을 쓰면 그 낱말로 바꾼다.

| plugin | collection | 표준 동사 | action |
|---|---|---|---|
| `schedule` | `plan-items` | list, get, create, update, delete | `complete`, `reopen`, `move`, `revert-move` |
| `schedule` | `plan-series` | list, get, create, update, delete | 읽기 `expand`(`QUERY /v1/plan-series/expand`, body `{ from, to }`: 그 기간의 회차와 override) |
| `schedule` | `occurrences`(`/v1/plan-series/{id}/occurrences/{date}`. id는 원래 날짜) | get | `complete`, `reopen`, `exclude`, `move`, `revert-move` |
| `routine` | `routines` | list, get, create, update | `archive`, collection의 `reorder` |
| `routine` | `stickers` | list, create, delete | — |
| `routine` | `rest-periods` | list, get, create, update, delete | — |
| `record` | `days`(id는 날짜) | list, get, update | — |
| `record` | `photos` | list, get, create(올리기) | `attach`, `detach`. 단수 resource `image`, `thumbnail`(`GET`) |
| `record` | `moods` | list, create, update | collection의 `reorder` |
| `insight` | 없음(표가 없다) | — | 뿌리의 읽기 `QUERY /v1/insights`(body `{ from, to, asOf }`) |
| `data` | `events` | — | 읽기 `summarize`. 팀 규칙이 세기와 묶기에 정한 action이고 body는 `{ where, groupBy, metrics, sort }`다. v1의 registry는 `where.seq.$gt`와 `groupBy: ["scope"]`만 허락한다. 동기화의 hint다([0008](0008-sync-outbox-pwa.md)) |
| `data` | `exports` | get, create | 단수 resource `bundle`(`GET`) |
| `data` | `imports` | get, create(미리보기) | `apply` |
| `account` | `members` | list(운영자), get, update, delete | 뿌리의 `GET /v1/whoami` |
| `account` | `invites` | list, create, delete | — |
| `app` | `feedback-reports` | list, get, create | 뿌리의 `GET /v1/status` |

예.

```http
QUERY /v1/plan-items?limit=200
Content-Type: application/json

{ "where": { "on": { "$gte": "2026-11-01", "$lte": "2026-11-30" } }, "sort": [{ "field": "on", "dir": "asc" }] }
```

```http
POST /v1/plan-items/itm_0193…/move
Idempotency-Key: 0193…
Content-Type: application/json

{ "to": { "kind": "date", "on": "2026-11-26" } }
```

- 언젠가 목록과 추천은 같은 list다: `QUERY /v1/plan-items`에 `{ "where": { "placement": "someday" } }`.
- `/api/auth/*`는 spec 밖이다(OAuth protocol). 사진 bytes(`photos.create`, `image`, `thumbnail`)는 `surfaces`가 `http`뿐이다.
- plugin은 collection을 소유한다. 한 collection은 한 plugin의 것이고 이름이 겹치지 않는다. plugin을 끄면 그 collection의 route, 명령, tool이 빠진다.

## 받치는 기능

모든 기능의 API. journey가 CLI와 MCP로 초대를 관리하고 제보를 보고 자기 기록을 다루는 일.

## 버린 옵션

| 옵션 | 지금 | 이유와 근거 | 다시 볼 조건 |
|---|---|---|---|
| 표면마다 손으로 쓴 route, 명령, tool | 안 씀 | 어긋난다. forca와 kino가 둘 다 이것을 없앴다 | — |
| `POST /v1/{collection}:query`와 콜론 접미사(kino) | 안 씀 | journey: 콜론을 쓰지 않는다. kino는 이전 방식이다. method가 "읽기만 한다"를 말하지 못한다 | — |
| 조건을 `GET`의 URL에 JSON 문자열로 | 안 씀 | 팀 규칙: URL-encode된 JSON은 MCP의 인자와 모양이 달라지고 길이 한도가 있다 | — |
| `/v1/<plugin>/<noun>/<verb>`(이 ADR의 앞 판) | 안 씀 | 팀 규칙: 경로는 resource를 가리키고 표준 연산에는 동사가 없다. 읽기가 `GET`의 query string이었다 | — |
| QUERY 옆에 GET 판을 함께 | 안 씀 | 쓰는 층이 모두 QUERY를 통과시킨다. 두 길을 두지 않는다 | 증분 0의 smoke가 막힌다. 그 경로에만 더한다 |
| service worker가 QUERY 응답을 캐시 | 안 씀 | Cache API가 GET만 저장한다. 캐시가 둘이면 어느 것이 최신인지 모른다 | — |
| kino의 envelope와 소문자 code | 안 씀 | atip 이전의 모양이다. `hint`가 없다(팀 관례 조사(비공개 자료)의 "충돌·불일치" 표에서 응답 envelope 행과 에러 코드 형식 행) | — |
| MCP 표면을 두지 않음 | 안 씀 | journey의 지정(CLI·MCP·API가 같은 계약). 같은 spec의 fold라 따로 드는 것이 edge 하나다 | journey가 MCP를 쓰지 않는다 |
| operation마다 MCP tool 하나 | 안 씀 | operation 약 60개가 tool 60개가 된다. tool의 이름과 설명은 매 turn context에 실린다. forca가 영역마다 하나로 한다 | 팀 규칙의 수정안이 기각된다(아래 "journey가 정할 것") |
| stdio MCP(`nabom mcp`) | 지금은 안 씀 | CLI가 HTTP를 부르는 구도다. client에는 `/mcp` 주소를 넣는다 | stdio만 되는 client를 써야 한다 |
| `effect/cli`로 CLI를 쓰고 자기 서술을 따로 | 안 씀 | 입력 type을 두 번 쓴다. atip의 지침이 `defineCommand`를 권한다(`atip/approaches/typescript.md` 3.6) | — |
| effect-actions(action 하나를 HTTP·MCP·RPC·CLI로) | 참고만 | 생각은 같다. 오류가 atip envelope가 아니고 MCP가 action마다 tool이다. 한 사람의 0.x다(비공개 자료 `04-effect-ecosystem` 7장) | — |
| CLI가 use case를 직접 실행 | 안 씀 | oqa의 후회: 서버가 정책을 지키지 못했다 | — |
| 옛 operation 이름을 일정 기간 유지 | 안 씀 | journey: 하위호환과 shim을 두지 않는다. 앱은 outbox가 빈 뒤에 갱신된다([0008](0008-sync-outbox-pwa.md)) | — |

## 결과

- 좋아지는 것: collection의 이름을 알면 다섯 연산을 문서 없이 부른다. 읽기의 조건이 세 표면에서 같은 객체다. operation 하나를 더하면 세 표면과 문서가 함께 생긴다.
- 좋아지는 것: 읽기가 method로 드러난다. QUERY는 safe라 자동 재시도에 안전하다.
- 치르는 것: 경로에 plugin 이름이 없다. 어느 plugin의 collection인지는 `/v1/operations`와 spec이 말한다.
- 치르는 것: collection마다 query registry를 써야 한다.
- 치르는 것: QUERY는 새 method다. 중간에 proxy를 넣으면 먼저 시험한다(Envoy 1.40 전은 400으로 거절했다. 비공개 자료 `05-platform-and-sync` 6.3).
- 치르는 것: Effect 4.1.5의 `McpServer`는 unstable 표시가 붙어 있다(비공개 자료 `04-effect-ecosystem` 7장). MCP는 `edge-mcp` 하나에 갇혀 있고 기록원본에 닿지 않는다. API가 바뀌면 그 edge만 고친다.
- 사람의 기록을 다루는 operation의 `audience`는 `member`다. CLI와 MCP로 불러도 로그인한 본인의 것만 다룬다.

## 정해진 것 (2026-11-25)

- **MCP tool의 단위: plugin마다 하나(지정).** journey: "그 mcp 표면 줄이는건 하면 돼". `op`는 operation 이름이다.
- **뿌리의 `summarize`는 `insights`로 바꾼다(제안, UX 판단 위임).** 성장 화면의 읽기는 `QUERY /v1/insights` body `{ from, to, asOf }`다. 팀 규칙의 `summarize`(collection을 세고 묶는 action)와 낱말이 겹치지 않는다.
- **paging은 URL에 둔다(팀 규칙).** `limit`·`cursor`는 URL, body는 `{ where, sort, include }`다.
- collection 이름은 위 표의 제안대로 간다.

## 확인하지 못한 것

- 나봄로그의 workers.dev 주소와 실제 두 기기에서 QUERY가 지나가는지. 증분 0의 smoke다. 다른 층은 비공개 자료 `05-platform-and-sync` 6.3이 확인했고 이 세션에서 다시 돌리지 않았다.
- `@journeykit/atip` 0.1.1의 `defineCommand`가 받는 필드의 정확한 이름. library의 type 선언은 읽지 못했다. `--operation`에 UUIDv7의 pattern을 선언할 수 있는지도 읽지 못했다. atip의 spec은 문자열 option의 `pattern`을 정의한다(`atip/spec/atip-1.md` 부록의 domain 항목). 안 되면 CLI가 보내기 전에 같은 Schema로 검사한다.
- UUIDv7을 RFC 9562가 정의한다는 것은 기억이다. 이 세션에서 RFC를 읽지 않았다.
- MCP의 최신 revision은 서버를 OAuth 2.1 resource server로 본다. 개인 token으로 시작하는 것([0009](0009-auth-better-auth.md))이 client들과 맞는지.
- 뿌리의 operation(`summarize`, `whoami`, `status`)의 CLI 명령 모양. atip은 뿌리 낱말 하나인 경로를 허락한다(`atip/spec/atip-1.md` 4.1.1).

## 구현 메모 (증분 9)

- 접근 token은 better-auth의 bearer가 아니라 우리 표(`access_tokens`)에 해시만 저장한다(`nbm_` + 무작위 256비트, 앞 12자만 목록에 보인다). 90일 만료, 쓸 때마다 늘리지 않음, 사람당 만료 전 5개. `Authorization: Bearer`만 받고 주소의 token은 400이다.
- 읽기 전용 강제와 운영자 제외는 `admit`(application) 한 곳이다. HTTP와 MCP가 같이 쓴다. token으로는 token을 만들거나 폐기하지 못한다.
- journal의 actor는 token으로 쓴 변경에서 token 번호(`tok_…`)다. 내보내기 번들에는 `token/<번호>`로 나간다.
- MCP는 `apps/api/src/edge-http/mcp/` 한 곳이다. `POST /mcp`, JSON-RPC 2.0, 세션 없음, 응답은 JSON. 일기·한 줄은 `include`가 없으면 `lineLength`·`diaryLength`로만 나간다. 쓰기 args의 `operation`(재시도 키)과 파괴적 op의 `confirm: true`는 MCP 쪽 규칙이다. 인증·권한 거절은 HTTP 401/403, 그 밖의 오류는 `isError` 결과다.
- 파괴적 op의 목록: `effect: "destructive"`(routines.archive와 imports.apply를 올렸다).
