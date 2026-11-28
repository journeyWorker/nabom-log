# 0002. kernel과 plugin: better-auth식 setup, effectrum의 계약

상태: 제안(2026-11-25에 고침). 근거: microkernel의 뜻은 지정(journey의 원문). kernel 계약의 모양과 plugin 계약의 칸은 제안.

## 맥락

journey가 구조에 대해 한 말이다(2026-11-25에 Main이 전달했다. forca 세션이 journey에게 직접 받은 원문이다).

> 마이크로 커널은 얼만큼 확장성있게인가인데. … 구조 자체가 유연해야한다는거지. better-auth 가 하는 식으로 자체 플러그인들을 골라서 셋업할 수 있다거나. 그래서 hexagonal, microkernel, eda, 를 말한거야. 기본적인 DDD 적인 사고도 필요한거고. 그래서 effect-ts 를 쓰는거지. computational, mathmatical 한 부분은 rust로 하고. 그래서 atip 도 rust, effect 이렇게 있는거잖닝

이 ADR의 앞 판은 "microkernel"을 effectrum의 kernel과 module로 읽은 가정이었다. 원문이 뜻을 정했다. microkernel은 "제품 자신의 plugin을 setup에서 골라 꽂는 유연한 구조"다. forca 세션은 여기에 해석 둘을 붙였다: 외부 제3자 plugin은 목표가 아니다, 내부 전략 후보를 켜고 끌 수 있어야 한다.

본보기는 better-auth다. core가 기본을 갖고, plugin이 endpoint와 표(schema)와 hook을 더하며, 앱은 `plugins: [...]` 배열에서 고른다. 서버 plugin과 client plugin이 짝이다 `[확인: https://www.better-auth.com/docs/concepts/plugins]`.

kernel이 무엇이어야 하는지는 effectrum이 가장 가까운 내부 근거다(2026-11-22에 읽은 판). 작은 kernel(모든 module이 기대는 계약), port와 data를 한 번 선언하는 module, 앱 자신의 코드에서 하는 조립이다(`effectrum/README.md`). effectrum은 연구 초안이다. 코드는 type spike 하나와 kernel 규칙 둘의 시험뿐이고 `defineApp`과 `defineModule` library는 없다(`effectrum/docs/design/README.md`의 "What is proven and what is not").

## 결정

1. **kernel.** `@nabom/kernel`에 계약 여섯 개를 둔다: Ref, Call, Outcome, Event, Failure, Page. 모양과 보장·비보장은 `effectrum/docs/design/kernel.md`를 따른다. plugin을 받아들이는 장치(plugin 계약의 type, port wrapper, journal의 쓰기 경로)도 kernel에 있다. kernel에는 업무 규칙이 없고 `effect`의 stable export만 import한다.
2. **plugin.** plugin은 domain module을 앱에 꽂는 값이다. canon subject 하나가 plugin 하나다: `account`, `data`, `schedule`, `routine`, `record`, `insight`, `app`. 제품 자신의 것만 있다.
3. **setup.** 고르는 곳은 `packages/contract/src/setup.ts` 한 군데다. 켠 plugin과 그 option을 data로 적는다. 서버(`apps/api/src/app.ts`의 `defineApp({ kernel, setup, plugins: [...] })`)와 웹(`apps/web/src/app/plugins.ts`의 `defineWeb({ setup, plugins: [...] })`)은 그 선택에 맞는 조각을 배열에 꽂고, CLI는 그 선택의 spec을 접는다. setup과 배열이 어긋나면 compile되지 않는다.
4. **plugin 계약.** plugin이 기여하는 칸은 정해져 있다. 칸 밖으로는 더하지 못한다.

| 칸 | 적는 것 | 조립과 kernel이 하는 일 |
|---|---|---|
| `ports` | published port의 spec(소유하는 collection, 그 operation, query registry)과 구현(`prepare`, `body`) | port wrapper로 감싼다. edge와 CLI가 spec을 접어 HTTP route, CLI 명령, MCP tool, OpenAPI를 만든다. collection의 이름은 앱 전체에서 하나뿐이어야 한다(`tools/arch-check`의 `plugin-owns-its-names`) |
| `needs` | 필요한 하나짜리 port | provider가 정확히 하나인지 본다 |
| `events` | journal event의 종류와 payload Schema. `type`은 `<id>/`로 시작한다 | event registry에 넣는다([0004](0004-journal-and-projections.md)) |
| `projections` | event → 표 변경(`evolve`) | commit batch와 재생에서 부른다 |
| `tables` | 소유하는 표의 이름과 사람을 가리키는 열 | drizzle의 schema 목록과 migration, 계정 삭제가 지울 범위([0007](0007-d1-drizzle-storage.md)) |
| `failures`, `scopes` | failure code, 동기화 scope와 event → scope 대응 | registry, `events.summarize`의 답([0008](0008-sync-outbox-pwa.md)) |
| `jobs` | Workflow와 주기 일 | `Jobs`와 `Scheduler`에 건다([0012](0012-durable-execution.md)) |
| `slots`, `contributes` | 여는 slot, 다른 slot에 내는 것 | 낸 것을 모아 service 하나로 제공한다 |
| 웹 plugin | 화면(route), 탭, 하루 sheet의 구역, 달력의 층, 메시지 namespace | route tree와 화면의 slot을 채운다([0011](0011-frontend-state.md)) |

5. **plugin끼리 만나는 길은 둘이다.** 하나짜리 port(provider가 정확히 하나)와 slot(한 plugin이 열고 여러 plugin이 채우는 자리). plugin은 다른 plugin의 이름을 모른다. 꺼질 수 있는 plugin에 기대는 일은 slot으로 한다. slot은 셋이다: `InsightSources`(`insight`가 열고 `schedule`·`routine`·`record`가 기간의 사실을 낸다), `Restorers`(`data`가 열고 세 plugin이 `restore` command를 낸다), 웹의 하루 sheet 구역과 달력의 층.
6. **끌 수 있는 것과 없는 것.** `schedule`, `routine`, `record`, `insight`, `app`은 끈다. `account`는 kernel이 요구하는 `Authenticator`·`Authorizer`를 내고 `data`는 웹의 동기화가 요구하는 `events.summarize`를 내므로 끄면 조립 검사에서 멈춘다.
7. **끄면 빠지는 것(예: `routine`).** HTTP의 `/v1/routines`·`/v1/stickers`·`/v1/rest-periods`와 CLI의 `nabom routine …`·`nabom sticker …`·`nabom rest-period …`과 MCP tool `routine`, 새 `routine/*` event, 세 표의 갱신, 달력의 루틴 스티커와 보너스 `more`와 루틴 성취, 루틴 화면, scope `routine:*`, 가져오기의 routine event. 이미 쓴 event와 표는 지우지 않는다. 다시 켜면 journal에 남은 event로 projection을 다시 만든다. `schedule`, `record`, `insight`의 코드는 바뀌지 않는다. 경로에는 plugin의 이름이 없다. 어느 collection이 어느 plugin의 것인지는 spec이 안다([0003](0003-one-declaration-three-surfaces.md)). 전체 표는 `architecture.md` 4.1에 있다.
8. **전략 후보는 setup에서 고른다.** 길은 plugin의 option(예: `schedule`이 켜는 반복 종류의 목록)과 adapter 선택(예: `app/IssueTracker`를 GitHub로)이다. 후보가 하나뿐인 자리에는 option을 만들지 않는다. 고르지 않은 후보는 bundle에 없다.
9. **port 선언.** published port의 spec은 collection과 그 operation을 Schema로 적은 표 하나다. operation 하나가 port의 method 하나이고 모든 method의 첫 인자는 `Call`이다([0003](0003-one-declaration-three-surfaces.md)). spec(`definePort("schedule/Schedule", { … })`이 돌려주는 data)은 `packages/contract`에, service tag(`class Schedule extends Context.Service<Schedule, PortService<typeof ScheduleSpec>>()("@nabom/application/ports/schedule")`)는 `packages/application/src/ports`에 있다. 논리 이름은 operation 목록, conformance suite, span, 배선이 쓰고, service id는 tsgo `deterministicKeys`의 공식을 따른다([0001](0001-layers-and-lint.md)).
10. **port wrapper.** published port는 `providePort` 하나로 제공한다. 권한 확인, idempotency, commit, span, failure 대응을 wrapper가 한 번 한다. method의 구현은 `prepare`(읽기)와 `body`(쓰기)로 나뉜다(`effectrum/docs/design/module.md`의 "Providing a port").
11. **adapter와 edge.** adapter module은 port 하나를 기술 하나로 구현한다. module이 쓰는 SQL client는 하나이고 better-auth만 자기 drizzle instance를 연다([0009](0009-auth-better-auth.md)). edge module만 Effect의 HTTP와 MCP module을 import하고 `Authenticator`에서 principal을 받아 `Call`을 만든다.
12. **library에 의존하지 않는다.** effectrum의 package가 없으므로 `defineSetup`, `defineApp`, `definePort`, `providePort`를 `@nabom/kernel`에 작게 쓴다. effectrum이 library를 내면 그것으로 바꾼다.
13. **다른 축과의 관계.** hexagonal은 `architecture.md` 3.3의 의존 규칙이, event-driven은 [0004](0004-journal-and-projections.md)가, aggregate의 경계는 [0006](0006-plan-model.md)과 `architecture.md` 4.4의 표가 맡는다. Rust는 지금 쓰지 않는다(`architecture.md` 4.14).

effectrum과의 대조.

| | 따르는 것 | 다르게 가는 것 | 아직 검증되지 않은 것 |
|---|---|---|---|
| kernel 계약 | 여섯 개의 모양 | Saga를 넣지 않는다. failure code는 atip의 대문자 `<SUBJECT>_<CONDITION>` | idempotency와 event 소비 규칙만 모델과 Postgres에서 확인됐다 |
| module | 종류, port로만 만남, 스스로 commit | package가 아니라 layer package 안의 폴더. 여러 plugin이 채우는 slot을 둔다(effectrum의 port는 provider가 하나다) | slot은 effectrum에 없다 |
| port 선언 | 표 하나에서 service type이 나온다. 첫 인자는 `Call` | effectrum 초안의 `definePort`는 class를 돌려준다. 나봄로그는 spec과 service tag를 나눈다. method를 collection 아래의 operation으로 묶는다 | tsgo의 `deterministicKeys`가 helper 안의 `Context.Service`도 보는지 확인하지 못했다. 그래서 tag를 helper로 감싸지 않는다 |
| data | module이 자기 표를 SQL facade로만 | journal은 module마다가 아니라 사람마다 하나의 순서([0004](0004-journal-and-projections.md)) | SQL facade는 effectrum에서도 지어지지 않았다 |
| 조립 | 앱 코드의 값 하나 | 고른 목록을 setup으로 떼어 서버·웹·CLI가 함께 읽는다. composite, registry, stance, dialect를 쓰지 않는다 | `defineApp`이 없다 |
| 규모 | profile T1, guarantee와 need | — | adapter와 profile이 effectrum에 없다 |

## 받치는 기능

canon subject가 plugin 경계다. subject에 change를 더하면 그 plugin의 폴더들만 바뀐다. subject 하나를 통째로 빼는 일이 setup 한 줄과 배열 두 줄이다. 대응표는 `architecture.md` 3.5와 4.1.

## 버린 옵션

| 옵션 | 지금 | 이유와 근거 | 다시 볼 조건 |
|---|---|---|---|
| 제3자 plugin, 런타임 plugin 로딩과 격리 | 안 씀 | journey의 말은 "자체 플러그인들을 골라서 셋업"이다. 고르는 일은 build 때 끝나고 배포가 하나다. effectrum도 조립을 앱 코드의 library 호출로 한다(`composition.md` "Why there is no resolver tool") | 남이 만든 plugin을 실어야 한다 |
| 고르는 장치 없이 module을 고정으로 묶기(이 ADR의 앞 판) | 안 씀 | journey의 원문이 "골라서 셋업"을 요구한다. 끄려면 `insight`와 `data`의 코드를 고쳐야 했다 | — |
| optional service 조회로 꺼진 plugin을 견디기 | 안 씀 | effectrum이 module 코드에서 금한다(`module.md`의 lint 표 "Optional lookups"). "없을 때"의 가지가 코드 곳곳에 생긴다 | — |
| 서버와 웹의 plugin 배열을 사람이 맞추기(better-auth 그대로) | 안 씀 | CLI까지 셋이 맞아야 한다. 한 곳에서 고르고 type이 맞춘다 | type으로 맞추는 방법이 지어지지 않는다 |
| 고르지 않은 전략 후보를 함께 싣고 runtime에 고르기 | 안 씀 | 이중 경로다(journey의 규칙) | — |
| kino식 registry만(kernel 계약 없이) | 안 씀 | 표면마다의 공통 규칙(누가 부르나, 재시도, 실패 형식)을 module마다 다시 쓰게 된다. effectrum의 조사: 일곱 앱에 `Unauthorized` 오류가 다섯 가지였다(`kernel.md`) | — |
| plugin마다 package | 지금은 안 씀 | oqa의 lint가 layer package를 전제한다([0001](0001-layers-and-lint.md)). effectrum도 package를 배포 형태로만 본다(`vocabulary.md` "Module") | effectrum이 library와 lint를 낸다 |
| Saga, bridge module, composite, registry, tracer | 지금은 안 씀 | plugin 둘을 함께 바꾸는 쓰기가 v1에 없고 plugin이 일곱 개다 | 보상이 필요한 plugin 간 쓰기가 생긴다. plugin이 수십 개가 된다 |
| 계산을 Rust(WebAssembly)로 | 지금은 안 씀 | 무거운 계산이 없다. 후보와 옮길 조건은 `architecture.md` 4.14 | 그 표의 조건 |

## 결과

- 좋아지는 것: 기능 하나를 켜고 끄는 일이 한 곳의 선택이다. 표면이 셋이어도 규칙은 wrapper 한 곳에 있다. 저장을 D1에서 Durable Object로 바꾸는 일이 adapter 하나다([0007](0007-d1-drizzle-storage.md)).
- 치르는 것: kernel 계약, port 선언의 모양, plugin 계약의 칸은 바꾸기 어렵다. 모든 plugin이 기댄다. 그래서 계약은 여섯 개, slot은 셋만 둔다.
- 치르는 것: `insight`와 `data`가 다른 plugin의 port를 바로 부르지 않고 slot을 거친다. 한 단계가 는다.
- 치르는 것: 두 사람이 쓰는 제품에서 plugin을 실제로 끌 일은 드물다. 이 구조의 값은 "끌 수 있다"보다 "plugin이 서로를 모른다"가 검사로 지켜진다는 데 있다 `[INFERENCE]`.
- 위험: 검증되지 않은 초안(effectrum)의 계약을 따른다. edge의 type 검사는 effectrum에서 설계되지 않았다. 나봄로그의 edge는 spec을 접어 route와 tool을 만드는 데까지만 한다.

## journey가 정할 것

- forca 세션의 해석 둘이 맞는가(가정): 제3자 plugin은 목표가 아니다, 전략 후보도 setup에서 고른다.
- 나봄로그를 effectrum의 pilot으로 삼을 것인가. effectrum의 계획은 pilot module을 지은 뒤 kernel 0.1을 낸다(`effectrum/docs/design/kernel.md` 머리말).

## 확인하지 못한 것

- `defineSetup`, `defineApp`, `defineWeb`은 지어지지 않았다. setup의 key와 `plugins` 배열의 id를 type으로 맞추는 방법, slot을 Layer 하나로 모으는 방법은 증분 0에서 짓는다.
- drizzle-kit의 schema 목록을 켠 plugin의 파일로만 두었을 때 migration이 어떻게 나오는지. 나중에 끈 plugin의 표를 지우는 migration이 생기지 않게 해야 한다.
- better-auth의 plugin 문서는 2026-11-25에 읽었다. better-auth의 plugin 구현 코드는 읽지 않았다.
