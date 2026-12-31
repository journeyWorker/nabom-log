# 백엔드 구조와 Effect 규칙

`packages/*`와 `apps/*`를 고치는 모든 에이전트를 위한 글이다. 이 레포의 코딩 규칙 결정 기록이다. `effect-dev-guide` skill과 어긋나면 이 글이 이긴다. 근거는 [ADR 0001](../architecture/adr/0001-layers-and-lint.md)과 `000-architecture.md` 3.3, 4.13이다. 모델은 oqa의 `docs/agents/architecture-backend.md`다.

## 1. layer와 의존 방향

```
packages/kernel       Ref, Call, Outcome, Event, Failure, Page, port·plugin 선언의 형. effect의 stable module만 import
packages/domain       module별 순수 규칙, event payload Schema. kernel, 자기 자신, effect(data·Schema)만
packages/contract     published port의 spec, query parser, failure registry, setup. kernel, domain, effect만
packages/application  port의 service tag, module별 use case, plugin 선언. kernel, domain, contract
packages/adapters     adapter module마다 폴더(src/sql-d1, src/blobs-r2, ...). port를 기술 하나로 구현
apps/api              app 정의, composition root(src/app-layer*.ts), edge(src/edge-http, src/edge-mcp), Worker entry(src/main.ts)
apps/web              React PWA. contract와 domain의 순수 함수만
apps/cli              bun CLI. contract의 spec을 접어 HTTP로 부른다
tools/                검사 장치(arch-check, check, check-workerd), CI의 시험 나누기, 생성기
```

의존은 안쪽으로만 간다: kernel ← domain ← contract ← application ← adapters ← apps/api. web과 cli는 contract와 domain만 본다.

| ID | 규칙 | 검사 |
|---|---|---|
| BE-1 | kernel은 자기 자신과 `effect`의 stable module만 import한다. 엔진과 Node 내장 모듈은 안 된다 | `layer-imports-kernel`, `kernel-only-stable-effect` |
| BE-2 | domain은 kernel, 자기 자신, Effect, 날짜·반복 규칙 라이브러리만 import한다. `temporal-polyfill`은 `schedule/expand.ts`에서만 쓰고 Effect 엔진은 쓰지 않는다 | `layer-imports-domain`, `domain-only-effect`, `domain-no-effect-runtime-modules` |
| BE-3 | contract는 kernel, domain, `effect`만 import한다. `@monotide/atip/validate`는 테스트 전용이다 | `layer-imports-contract`, `contract-external-dependencies`, `atip-validate-in-tests-only` |
| BE-4 | application에서는 adapter, apps, 플랫폼 패키지, Node 내장 모듈, `bun:`, `cloudflare:`를 import하지 않는다 | `layer-imports-application`, `application-no-platform`, `application-no-builtins` |
| BE-5 | adapter 모듈은 서로 import하지 않는다. 공유 코드는 `adapters/src/shared`에 두고 앱을 import하지 않는다 | `adapters-do-not-import-each-other`, `layer-imports-adapters` |
| BE-6 | 앱에서 adapter를 import할 수 있는 곳은 API의 `app-layer.ts`와 `app-layer-*.ts`뿐이다 | `layer-imports-api`, `layer-imports-api-composition`과 각 앱의 `layer-imports-*` |
| BE-7 | web과 CLI에서는 contract와 domain만 import한다. 앱끼리는 import하지 않는다 | `layer-imports-web`, `layer-imports-cli`와 각 앱의 `layer-imports-*` |
| BE-8 | domain module은 다른 module의 폴더를 import하지 않는다. module은 published port로만 만난다 | depcruise `modules-meet-through-ports` |
| BE-9 | application은 SQL client·ORM(`drizzle-orm`, `@effect/sql*`, `effect/sql`)을 import하지 않는다 | depcruise `module-code-imports-no-sql-client` |
| BE-10 | Effect의 HTTP module(`effect/http`)은 `apps/api/src/edge-*`와 CLI HTTP 경계(`apps/cli/src/{client,main}.ts`)만, HTTP API·AI module(`effect/http-api`, `effect/ai`)은 `apps/api/src/edge-*`만 import한다 | depcruise `only-edges-import-transport` |
| BE-11 | `drizzle-orm`은 `adapters/src/sql-d1`과 `adapters/src/account-better-auth`에만. `better-auth`와 `@better-auth/*`는 `adapters/src/account-better-auth`와 `apps/web/src/shared/auth`에만. `dexie`는 `apps/web/src/shared/outbox`와 `shared/api`에만 | depcruise `drizzle-only-in-sql`, `better-auth-only-in-auth`, `dexie-only-in-storage` |
| BE-12 | `cloudflare:*`는 `apps/api/src/main.ts`와 app-layer 파일에서만 import한다 | depcruise `cloudflare-only-at-entry` |
| BE-13 | 순환이 없다. 풀리지 않는 import가 없다(`cloudflare:*`만 예외). src는 test와 tools를 import하지 않는다 | depcruise `no-circular`, `no-unresolvable`, `src-imports-no-tests` |
| BE-14 | 테스트 로그인과 요청 시계(dev Worker 전용)의 코드는 dev 진입(`apps/api/src/main-qa.ts`)과 로그인 화면의 빌드 스위치만 import한다. 운영 진입(`main.ts`)은 닿지 못한다. 묶은 결과는 `tools/test/qa-absent.test.ts`가 본다 | depcruise `qa-only-at-qa-entry` |
| BE-15 | `contract`, `domain`, `kernel`의 파일은 읽힐 때 정의만 한다. 맨 바깥의 실행문과 이름을 가져오지 않는 import를 쓰지 않는다. 웹 빌드는 이 package에서 아무도 쓰지 않는 파일을 빼므로, 읽히는 것만으로 일하는 파일은 앱에서 조용히 사라진다. `schedule/expand.ts`의 `install()`만 예외다 | arch-check `inner-packages-only-define` |

계층의 소속과 허용 방향은 `.agent-packs.yaml`에 적는다. `bun run check:arch`를 실행하면 같은 선언에서 dependency-cruiser 규칙을 만든다. 외부 의존과 모듈 내부 경계는 표의 별도 규칙으로 검사한다.

## 2. Effect 결정

oqa의 결정을 그대로 쓴다(ADR 0001 결정 4).

- **D-1 오류의 바탕:** 예상되는 실패는 모두 `Schema.TaggedError`다. `_tag`는 class 이름과 같은 문자열 literal이고 workspace에서 유일하다(`tagged-error-tags`). 알 수 없는 throw는 `cause: Schema.Defect()`에 담는다.
- **D-2 service 모양:** layer를 넘는 port는 application이 모양만 `Context.Service`로 선언한다(`packages/application/src/ports`). adapter는 `Layer.effect(Port, ...)`를 내보낸다. published port의 spec은 data와 type이고 Effect service가 아니다(`packages/contract`).
- **D-3 layer 이름:** adapter는 `<Port><Impl>`(`BlobsR2`), test fake는 test 폴더의 `<Port>Memory`. `Live`와 `Default`를 쓰지 않는다.
- **D-4 service id:** tsgo `deterministicKeys`의 기본 공식이다. `@nabom/application/ports/schedule`, class 이름이 파일 이름과 다르면 `/<Class>`가 붙는다. `deterministicKeys`는 error다.

이어서:

- **port method와 use case는 `Effect.fn("Impl.method")`다.** adapter와 `apps/api`에서 `Port.of({...})`나 `Layer.succeed(Port, {...})`의 method는 맨 화살표 함수가 아니다(`effect-fn-port-methods`).
- **시간은 `Clock`이다.** `Date.now()`, `new Date()`, `performance.now()`, `setTimeout`, `setInterval`, `Bun.sleep`은 entry에서만 쓴다(`no-ambient-time`). 그 밖의 코드는 `Clock`을 읽거나 entry가 건넨 시계를 받는다. 주석으로는 통과하지 않는다. domain과 application은 tsgo의 `globalDate`, `globalRandom`, `globalTimers`, `globalConsole`, `globalFetch`, `processEnv`, `nodeBuiltinImport`가 막는다.
- **Promise와 throw의 경계:** `Effect.tryPromise({ try, catch })`와 tagged error를 쓴다. `Effect.promise`는 쓰지 않는다(`no-effect-promise`). `node:fs`의 `*Sync` 호출은 entry 밖에서 `Effect.try` 안에만 둔다(`no-sync-fs-outside-try`).
- **JSON은 Schema로 읽는다.** `JSON.parse`는 packages와 apps의 src에서 쓰지 않는다. test와 tools는 써도 된다(`no-json-parse`).
- **실행은 entry에서만 한다.** `Effect.run*`과 `ManagedRuntime.make`(`effect-run-only-at-entry`), `process.env`와 `Bun.env`(`env-only-at-entry`)는 `apps/*/src/main.ts`와 `app-layer*.ts`에서만 쓴다. 나머지는 `Config`를 읽는다. 웹(`apps/web`)은 제외한다.
- **실패를 조용히 값으로 바꾸지 않는다.** `Effect.catch`, `catchCause`, `catchDefect`, `ignoreCause`, `option`, `orElse`, `orElseSucceed`, `exit`, `result`와 Promise `.catch`에는 `// failure-policy: <이유>` 주석을 한 줄 위나 같은 줄에 둔다. `Effect.ignore`는 `{ log: "Warn" }`를 준다(`no-silent-swallow`). 기본은 `catchTag(s)`다.
- **cast를 줄인다.** `as any`, `as unknown`, 타입 없는 `Object.keys/values/entries`·`JSON.parse`의 cast, 비-null 단언 `!`는 packages와 apps의 src, tools에서 쓰지 않는다(`no-unchecked-casts`).
- **plugin은 자기 이름만 선언한다.** `definePort("<plugin>/<Name>")`과 `EventEnvelope("<plugin>/<Name>")`의 첫 마디는 그 파일이 있는 plugin 폴더의 이름이다. port 이름, collection, root operation, event type, 표 이름은 한 번만 선언한다(`plugin-owns-its-names`).
- **route는 spec의 fold이고 URL 규칙을 따른다.** 읽기는 `GET`·`QUERY`, 쓰기는 `POST`·`PATCH`·`DELETE`, 경로는 `/v1/...`에 콜론이 없고 kebab-case, collection은 복수다. 생성한 `docs/api/operations.json`을 검사한다(`routes-follow-url-rules`).
- **웹 문구:** 화면 문구는 `apps/web/messages/**`에만 있다. `apps/web/src`의 문자열, template, JSX 글에 한글이 있으면 안 된다(`no-raw-korean`). `연체`, `실패`, `놓쳤`, `깨졌`은 메시지와 코드에 쓰지 않는다(`copy-denylist`). `ui/*.tsx`는 400줄을 넘지 않는다(`max-component-size`). 동작 줄이기는 `shared/ui/motion`의 `useReducedMotion`으로 읽고 Motion의 것을 가져오지 않는다(`reduced-motion-followed`, D128).
- **줄 수:** 손으로 쓴 `.ts`와 `.tsx`는 600줄을 넘지 않는다. 생성물(`*.gen.ts`)은 대상이 아니다. 기준선 파일은 없다(`max-file-lines`).
- **language service의 문이 열려 있지 않다.** `tsconfig.json`과 그것이 `extends`하는 파일의 plugin이 `ignoreEffectErrorsInTscExitCode`를 켜거나 gate한 진단(`floatingEffect`, `outdatedApi`, `missingEffectContext`, `missingEffectError`, `runEffectInsideEffect`, `deterministicKeys`, `schemaNumber`)을 error가 아니게 두면 실패한다(`language-service-gate`).
- **import의 모양:** package는 `src/index.ts` 하나를 내보내고, package 안에서는 상대 `.ts` import를 쓴다.

## 3. 책임 나누기

module 하나는 일 하나다: 정책(domain), 순서(application use case), 번역(contract schema, adapter codec), 저장(adapter), 전송(HTTP handler·CLI command: 읽고, use case를 부르고, 보여준다). 전송은 정책을 정하지 않고 use case는 출력을 꾸미지 않는다.

## 4. 검사

`bun run check`가 아래 여섯을 차례로 돈다. CI가 같은 명령을 돈다. package.json에 script가 없는 검사는 `check not configured: <이름>`으로 실패하고 나머지는 그대로 돈다.

| 검사 | 명령 | 어디에 있나 |
|---|---|---|
| type과 Effect 진단 | `bun run typecheck` | `tsconfig.base.json`의 language service plugin(`@effect/tsgo` patch) |
| oxlint | `bun run lint` (`--deny-warnings`) | `vite.config.ts` |
| oxfmt | `bun run fmt:check` | `vite.config.ts` |
| layer 규칙과 구조 규칙 | `bun run check:arch` | `.dependency-cruiser.cjs`(1장의 depcruise 규칙), `tools/arch-check/`(2장의 규칙) |
| workerd 한 판 | `bun run check:workerd` | `tools/check-workerd.ts`: `bun.lock`에 `miniflare`와 `workerd`(`@cloudflare/workerd-*`)가 한 판씩인지 본다. 하나도 없으면 통과가 아니라 실행 불가(exit 2)다 |
| 웹의 FSD layer | `bun run check:fsd` | `apps/web/steiger.config.ts`(steiger, 모든 규칙을 켠다). 위반이 0건이어야 한다 |
| 생성물 | `bun run gen:check` | `tools/gen.ts --check`: 생성기 출력과 체크인된 파일을 바이트로 비교(`--root <dir>`은 다른 tree를 비교한다) |

`tools/arch-check/`의 규칙 id: `no-ambient-time`, `no-effect-promise`, `no-sync-fs-outside-try`, `no-json-parse`, `effect-fn-port-methods`, `no-unchecked-casts`, `tagged-error-tags`, `effect-run-only-at-entry`, `env-only-at-entry`, `max-file-lines`, `no-silent-swallow`, `language-service-gate`, `plugin-owns-its-names`, `routes-follow-url-rules`, `no-raw-korean`, `copy-denylist`, `max-component-size`, `reduced-motion-followed`. 한 줄에 `<rule>: <path>:<line> <message>`로 나온다. exit 0은 통과, 1은 위반, 2는 검사를 돌릴 수 없음이다(분석한 TypeScript 모듈이 0개이거나 소스가 비었거나 파일이 읽히지 않을 때: 아무것도 보지 않고 통과하지 않는다).

- `bun run check:arch --root <dir>`는 다른 tree를 검사한다. `--no-depcruise`는 구조 규칙만 돈다.
- pack(팀의 `pack-effect-ts`)은 쓰지 않는다. 사설 registry에 있어 GitHub-hosted CI가 받을 수 없다. 같은 규칙을 이 레포의 코드(`tools/arch-check`)와 dependency-cruiser가 가진다.

### test

`bun run test`(`vp test run --exclude '**/*-browser.test.ts'`)가 돈다. 실제 Chrome을 띄우는 test는 이름이 `-browser.test.ts`로 끝나고(`app-pwa-browser.test.ts`처럼) `bun run test:e2e`로만 돈다. 검사 장치의 test는 `tools/**/test/*.test.ts`에 있고 이름은 canon scenario id로 시작한다(`app.checks.01`부터). `tools/test/real-tree.test.ts`는 이 checkout의 복사본에서 `bun run check`를 돌린다. CI는 이것을 자기 step으로 돌리므로 `bun run test --exclude tools/test/real-tree.test.ts`로 돈다.

CI는 시험을 `tests` job 여럿에서, `-browser.test.ts`는 `e2e-tests` job 여럿에서 나란히 돌린다(job 수는 `.github/workflows/ci.yml`의 각 `matrix.shard` 길이 하나가 정한다).

- 파일은 수가 아니라 앞 전체 실행에서 걸린 초로 가른다(`tools/ci-shards.ts`: vitest의 `--shard`와 sequencer). 시간표는 `tools/test-times.json`이고 job 사이가 벌어지면 `bun tools/test-times.ts <unit-junit.xml> <e2e-junit.xml>`로 다시 쓴다(여러 보고에 있는 파일은 평균을 쓰므로 실행 둘 이상의 junit을 준다. 보고에 없는 파일의 시간은 그대로 둔다). 시간표에 없는 새 파일은 같은 종류(`-dom`, `-browser`, 그 밖) 파일의 중앙값으로 친다. 없어진 파일은 셈에 들지 않는다.
- 첫 job은 audit, `bun run check`, 웹 build도 돌려 그만큼 시험을 덜 받는다.
- 필수 검사 `check`는 job이 모두 성공했는지 보고, `tools/check-junit-files.ts --shards`로 job들이 같은 목록을 갈랐는지, 겹치거나 빠진 파일이 없는지, 전체 실행이면 디스크의 시험 파일이 다 돌았는지 본다. 그리고 job들의 junit을 `unit-junit` 하나로 합친다.
- `e2e-tests`의 job도 같은 길로 갈리고 job 안에서는 `--maxWorkers=1`로 돈다. `e2e`가 `check`처럼 job 결과와 빠짐·겹침을 보고(`--browser --disk`) junit을 `e2e-junit` 하나로 합친다.
- 글(`docs/`와 루트의 `README.md`, `AGENTS.md`, `CLAUDE.md`; `docs/agents/040-tracking-plan.md`는 `check:arch`가 읽으므로 뺀다)만 바뀐 PR은 시험을 돌리지 않는다.

### evidence

`canon gate check`가 evidence가 stale이거나 없다고 할 때 기록한다. 그 커밋이 public main에 있고 CI 전체 실행(머지 뒤, 밤, 수동)이 성공했으면, 시험을 다시 돌리지 않고 그 커밋을 checkout해 `bun run evidence:refresh --from-run <run id> --actor <이름> --session <세션> --role implementer`를 쓴다. 그 실행의 `unit-junit`, `e2e-junit` artifact(30일)를 받아 그 커밋의 증거로 남기고 `--ref`에 실행 주소를 적는다.

- 거절: 실행이 성공으로 끝나지 않음, 실행의 head가 `HEAD`와 다름, `HEAD`가 public main에 없음, junit에 실패가 있거나 artifact가 없음, 추적 파일에 커밋되지 않은 변경이 있음.
- pull request 실행(release PR 포함)은 base와 합친 tree를 시험하므로 받지 않는다. main에 머지된 뒤 그 커밋에서 돈 실행, 수동 실행, 밤에 돈 실행의 id를 쓴다.
- CI는 `tools/test/real-tree.test.ts`를 빼므로 `app.checks.01`은 이 길로 기록되지 않고 전의 증거가 남는다. stale이면 sandbox에서 그 파일을 돌려 그 junit을 기록한다: `bun run test tools/test/real-tree.test.ts --reporter=junit --outputFile=test-results/real-tree-junit.xml` 다음 `bun run canon evidence add-all --report junit:test-results/real-tree-junit.xml --actor <이름> --session <세션> --role implementer`.
- `--from-run` 없는 `bun run evidence:refresh`는 전체 시험을 그 자리에서 돌려 `HEAD`에 기록한다.
