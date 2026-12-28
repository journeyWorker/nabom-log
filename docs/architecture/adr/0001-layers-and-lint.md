# 0001. oqa의 layer와 검사 장치를 첫 커밋부터 켠다

상태: 제안(2026-11-25에 고침). 근거: 지정. 사용자의 요청: oqa의 effect-ts 구현과 아키텍처 lint를 그대로 상속한다. 의존을 최신으로 쓰는 것도 지정이다(2026-11-25, 아래 결정 5). 고정하는 버전과 test runner는 제안이다.

## 맥락

피해야 할 실패 사례는 둘이다. hexagonal을 파일 배치로만 하고 파일이 수천 줄이 된 것, oxfmt를 설정하지 않은 것. oqa의 담당 세션이 전한 후회도 같다: 600줄 제한이 늦게 걸리면 PR 끝에 기계적 분할이 몰리고, 생성 문서를 손으로 고치는 일이 잦았다.

팀 저장소 가운데 layer와 lint가 가장 최근에 정리된 곳이 oqa다(2026-11-24). kino의 규칙을 이어받아 일반화했고, 검사가 실제로 실패하는지를 확인하는 장치까지 있다(`oqa/docs/agents/architecture-backend.md` 4절).

## 결정

1. package는 layer로 나눈다: `packages/{kernel,domain,contract,application,adapters}`, `apps/{api,web,cli}`. oqa의 `telemetry` 자리에 `kernel`이 온다([0002](0002-kernel-and-modules.md)).
2. 검사는 `bun run check` 한 명령이고 CI가 같은 명령을 돈다.

| 층 | 장치 | oqa의 출처 |
|---|---|---|
| type과 Effect 진단 | `@effect/tsgo` patch, tsconfig의 `@effect/language-service` plugin. 진단을 error로, domain과 application에서 전역 시계·난수·fetch·env·node builtin을 error로 | `oqa/tsconfig.json` |
| layer와 의존 방향 | dependency-cruiser. 규칙 목록은 `architecture.md` 3.3 | `oqa/.dependency-cruiser.cjs` |
| Effect 일반 규칙 | `pack-effect-ts`. `.agent-packs.yaml`에 `layers`(허용 방향), `scopes`, `maxFileLines: { limit: 600 }` | `oqa/.agent-packs.yaml` |
| 이 레포의 규칙 | `tools/arch-check`(oxc parser) | `oqa/tools/arch-check/{main,rules,source}.ts` |
| CLI 문법 | `pack-cli-design`, CI의 `atip check` | `oqa/.agent-packs.yaml`, `oqa/docs/cli/atip.md` |
| lint와 format | `vp lint --deny-warnings`, `vp fmt --check`. `vite.config.ts` 하나에 `lint { typeAware, typeCheck }`, `fmt`, `run.cache` | `oqa/vite.config.ts` |
| 웹 layer | steiger(FSD) | `oqa/docs/agents/architecture-frontend.md` |
| 생성물 | `bun run gen:check`: 생성기 출력과 체크인된 파일을 바이트로 비교 | `kino/package.json`의 `outputs:check` |

3. 줄 수: source 파일 600줄, 웹 UI 컴포넌트 파일(`ui/*.tsx`) 400줄(사용자의 요청: 너무 빡빡하지도 느슨하지도 않게 잡는다. kino의 250보다 느슨하고 일괄 600보다 빡빡하다). 기준선 파일을 두지 않는다. 처음부터 넘는 파일이 없다.
4. Effect 결정은 oqa의 것을 쓴다: `Schema.TaggedError`, port는 application이 모양만 선언하는 `Context.Service`, layer 이름은 `<Port><Impl>`(`BlobsR2`), test fake는 `<Port>Memory`, service id는 tsgo의 `deterministicKeys`(error), port method와 use case는 `Effect.fn`, 시간은 `Clock`, 실패를 값으로 바꾸는 catch에는 `// failure-policy:` 주석(`oqa/docs/agents/architecture-backend.md` 2절).
   - port의 service tag는 published와 needed 모두 `packages/application/src/ports`에 둔다. id는 `deterministicKeys`의 기본 공식을 따른다: `@nabom/application/ports/schedule`, class 이름이 파일 이름과 다르면 `/<Class>`가 붙는다. tsconfig의 `keyPatterns`는 oqa와 같다(`{ target: "service", pattern: "default", skipLeadingPath: ["src/"] }`, `oqa/tsconfig.json`).
   - `packages/contract`에는 published port의 spec(collection과 operation의 선언)만 있다. spec은 data와 type이고 `Context.Service`가 아니다. spec의 논리 이름(`schedule/Schedule`)은 service id가 아니다([0002](0002-kernel-and-modules.md), [0003](0003-one-declaration-three-surfaces.md)).
5. **버전은 루트 `package.json`의 `catalog` 한 곳에 고정한다.** 사용자의 요청(2026-11-25): 쓰는 라이브러리를 최신으로 맞춘다. dependency-cruiser 최신판은 TypeScript 7.1 beta까지 지원한다. 아래 표는 2026-11-25의 npm 기준이다. 비공개 자료 `05-platform-and-sync` 7.1이 registry에서 확인했고 이 세션에서 다시 조회하지 않았다. 범위가 아니라 정확한 버전을 적는다(제안).

| 묶음 | package와 버전 | 메모 |
|---|---|---|
| 언어 | `typescript` 7.1.0-beta | latest는 7.0.2다. 7.0.x에는 JS compiler API가 없어 dependency-cruiser가 읽지 못한다. 그래서 beta를 쓴다 |
| Effect | `effect`, `@effect/sql-d1`, `@effect/vitest`, `@effect/platform-browser` 4.1.5. `@effect/tsgo` 0.73.4. `@effect/language-service` 0.87.5 | `@effect/*`는 함께 올린다. `@effect/platform`은 `effect`에 합쳐졌다. tsgo 0.73.4는 TypeScript 7.1.0-beta와 Oxlint 1.94까지 지원한다 |
| 검사와 build | `dependency-cruiser` 18.9.0. `vite-plus` 1.8.0 | dependency-cruiser는 18.8부터 TypeScript 7.1의 native compiler를 읽는다. vite-plus가 oxlint 1.94.0, oxfmt 0.79.0, vitest 5.1.1을 pin한다. 이 셋을 catalog에 따로 적지 않는다. oxlint의 latest(1.95)는 tsgo가 아직 받지 않는다 |
| 저장과 인증 | `drizzle-orm`, `drizzle-kit` 1.0.0-rc.6. `better-auth`, `@better-auth/drizzle-adapter` 1.7.28 | drizzle의 latest(0.45.4)에는 Effect driver가 없다. better-auth의 peer가 drizzle rc를 받는다 |
| Cloudflare | `@cloudflare/vite-plugin` 1.70.1. `wrangler` 4.164.0. `miniflare` 5.20261117.0-beta. `@cloudflare/workers-types` 5.20261125.1 | 셋이 workerd 하나(1.20261117.1)를 쓰는 조합이다(아래 8). wrangler의 latest는 4.168.0이고 일부러 따르지 않는다. vite plugin의 2.0은 rc라 쓰지 않는다 |
| 웹 | `react`, `react-dom` 19.3.1. `@tanstack/react-router` 1.170.46. `@tanstack/router-plugin` 1.169.0. `@tanstack/react-query`, `@tanstack/react-query-persist-client`, `@tanstack/query-async-storage-persister` 5.108.4. `zustand` 5.1.0. `jotai` 3.0.2. `motion` 14.14.0. `dexie` 4.4.7. `dexie-react-hooks` 4.4.0. `react-aria-components` 1.22.1. `tailwindcss`, `@tailwindcss/vite` 4.3.5 | — |
| PWA | `vite-plugin-pwa` 2.0.0. `serwist` 9.6.0. `workbox-window`, `workbox-build` 7.4.1 | 서비스 워커(`apps/web/src/shared/pwa/sw.ts`)는 `serwist`로 쓴다. Workbox의 설치는 파일을 하나씩만 받아, 느린 연결에서 앱을 짧게 여는 기기가 새 빌드를 다 받지 못했다. `workbox-*`는 `vite-plugin-pwa`의 peer이고 빌드의 파일 목록을 만든다 |
| CLI와 계약 | `@journeykit/atip` 0.1.1 | 복사본을 두지 않는다 |

   쓰지 않는 것: `@cloudflare/vitest-pool-workers`(아래 7), `@tanstack/react-db`(rc), `@modelcontextprotocol/sdk`와 `agents`(Effect의 `McpServer`를 쓴다. [0003](0003-one-declaration-three-surfaces.md)), `@effect/atom-react`. `pg`는 Neon으로 갈 때만 들인다([0007](0007-d1-drizzle-storage.md)).
6. **TypeScript는 한 버전이다.** oqa는 dependency-cruiser에만 TypeScript 5.9를 주는 우회를 썼다. 가져오지 않는다. 분석한 파일이 0개면 실패로 보는 검사는 가져온다. 도구가 조용히 아무것도 보지 않는 일을 막는다.
7. **test는 `vp test`로 돈다(제안).** vite-plus가 pin한 vitest 5.1.1과 `@effect/vitest` 4.1.5다. 팀 관례 조사(비공개 자료)에서 본 레포의 다수는 `bun test`인데 그 이유가 `bun:sqlite` adapter였고 나봄로그에는 그 adapter가 없다. SQL adapter의 conformance suite는 miniflare가 띄운 workerd의 D1에서 돈다. `vp dev`와 `wrangler dev`가 쓰는 것과 같은 workerd다(아래 8). production의 D1과 같은지는 같은 suite를 원격에 돌려서 본다([0007](0007-d1-drizzle-storage.md)). `@cloudflare/vitest-pool-workers`는 쓰지 않는다. 0.23.0의 peer가 `vitest ^4.1.0`이라 vitest 5와 맞지 않는다. use case의 test는 port의 fake(`<Port>Memory`)로 돈다.
8. **로컬의 workerd는 하나다(제안).** 이 ADR의 앞 판은 wrangler 4.168.0과 miniflare 4.20260730.0(npm의 `latest`)을 함께 적었다. 둘은 맞지 않는다. npm registry의 manifest가 말하는 것은 이렇다 `[확인: 2026-11-25, registry.npmjs.org의 version별 manifest]`.

| package | 정확히 묶은 의존 |
|---|---|
| `@cloudflare/vite-plugin` 1.70.1 | `wrangler` 4.164.0, `miniflare` 5.20261117.0-beta. peer는 `wrangler ^4.164.0` |
| `wrangler` 4.164.0 | `miniflare` 5.20261117.0-beta, `workerd` 1.20261117.1. peer는 `@cloudflare/workers-types ^5.20261117.1` |
| `wrangler` 4.168.0(latest) | `miniflare` 5.20261123.1-beta, `workerd` 1.20261123.1 |
| `miniflare` 5.20261117.0-beta | `workerd` 1.20261117.1 |
| `miniflare` 4.20260730.0(`latest` tag) | `workerd` 1.20260730.1. 지금의 wrangler와 vite plugin은 이 판을 쓰지 않는다 |

   - catalog는 vite plugin이 묶은 조합을 따른다: wrangler 4.164.0, miniflare 5.20261117.0-beta. 그러면 `vp dev`, `wrangler dev`, test가 workerd 1.20261117.1 하나에서 돈다. vite-plus가 묶은 oxlint를 따로 올리지 않는 것과 같은 규칙이다.
   - test는 catalog의 miniflare를 직접 띄운다. wrangler가 끌어오는 것과 같은 판이라 `node_modules`에 한 벌만 있어야 한다. 아래 검사가 본다.
   - `bun run check`의 한 단계가 lockfile을 읽어 `miniflare`와 `workerd`가 한 판씩인지 본다. wrangler만 올리면 여기서 멈춘다.
   - Worker의 `compatibility_date`는 2026-11-17로 둔다. workerd 1.20261117.1의 날짜다. 조사의 실험에서 workerd 1.20260730.1은 2026-08-06까지 받았고 더 뒤의 날짜는 거절했다(비공개 자료 `05-platform-and-sync` 7.1). 그래서 workerd의 날짜를 넘지 않게 둔다 `[INFERENCE: 이 판에서 돌려 보지 않았다]`. 이 묶음을 올릴 때 함께 올린다.
   - 올리는 때: vite plugin의 새 판이 더 새 wrangler를 묶으면 셋을 함께 올린다.
   - **갱신(2026-12-22).** 배포와 build를 `cf`로 옮기고 wrangler를 뺐다. 위 표와 결정 5의 Cloudflare 행은 그 전의 판이다. 지금의 조합은 `cf` 1.3.0(miniflare `^5.20261207.0`), `@cloudflare/vite-plugin` 2.2.2(miniflare 5.20261217.1), `miniflare` 5.20261217.1(workerd 1.20261217.1)이다 `[확인: 2026-12-22, registry.npmjs.org의 version별 manifest]`. 규칙은 그대로다: workerd는 한 판이고 셋을 함께 올린다. `compatibility_date`는 2026-11-17 그대로 둔다. 새 날짜가 필요한 것이 없고, 날짜는 운영 Worker의 동작을 바꾼다.
9. fmt와 lint에서 `.canon/**`, `.omp/**`, `.claude/**`, `canon.yaml`, `AGENTS.md`, 생성물을 뺀다(`agent-memory/vite.config.ts`의 이유: formatter가 고치면 canon이 drift로 읽는다).
10. 이 검사들은 증분 0의 첫 커밋에 들어간다. 기능 코드는 그 뒤다.

## 받치는 기능

모든 기능. 특히 module이 일곱 개로 늘 때 서로 섞이지 않게 한다.

## 버린 옵션

| 옵션 | 지금 | 이유와 근거 | 다시 볼 조건 |
|---|---|---|---|
| 단일 package의 폴더 경계(agent-memory) | 안 씀 | 웹이 domain의 순수 함수를, CLI가 contract를 써야 한다. oqa의 pack `layers`가 package 경계를 전제한다(`oqa/.agent-packs.yaml`) | — |
| kino의 자체 `tools/arch-check` 전체와 224개 규칙 | 안 씀 | 일반 규칙은 pack이 가져갔고(oqa가 그렇게 옮겼다), 규칙 수는 영역이 커진 결과다 | 영역마다 registry가 늘면 그 영역의 규칙을 더한다 |
| 줄 수 규칙 없음(sprix) | 안 씀 | 피해야 할 실패 사례가 수천 줄 파일이다. 가장 최근 레포(oqa)가 600이다(팀 관례 조사(비공개 자료)의 "충돌·불일치" 표에서 파일 줄 수 행) | — |
| 400줄(agent-governance) | 안 씀 | 그 레포의 기준선에 여섯 파일이 걸려 있다(`agent-governance/.effect-ts-baseline.json`). 값이 현실과 맞지 않는다는 신호다 | — |
| vivid 디자인 검사 | 공개 CI에서 설치·CLI self-test 확인 | `@journeykit/vivid-ui` 4.75.0을 사용한다. 제품의 lint와 audit은 수동으로 돌리고 결과를 기록한다([0011](0011-frontend-state.md)). | — |
| TypeScript latest(7.0.2) | 안 씀 | JS compiler API가 없어 dependency-cruiser가 읽지 못한다. 사용자가 7.1 beta를 지정했다 | 7.1이 stable이 된다. 그때 그 버전으로 올린다 |
| dependency-cruiser에만 TypeScript 5.9(oqa의 우회) | 안 씀 | 18.8이 문제를 풀었다. 한 레포에 TypeScript가 둘이면 검사가 읽는 것과 compile이 읽는 것이 갈릴 수 있다 `[INFERENCE]` | — |
| `bun test`와 시험용 `bun:sqlite` driver | 안 씀 | 같은 SQL을 두 engine에서 돌리게 된다. D1의 batch와 trigger는 D1에서 확인해야 한다 | — |
| `@cloudflare/vitest-pool-workers` | 안 씀 | peer가 vitest 4다. vite-plus의 vitest를 내려야 한다. 0.23.0은 또 다른 miniflare(5.20260815.0-alpha)를 묶는다 `[확인: registry manifest]` | pool이 vitest 5를 받고 같은 workerd를 쓴다 |
| wrangler latest(4.168.0)와 miniflare 5.20261123.1-beta | 안 씀 | vite plugin 1.70.1이 wrangler 4.164.0과 miniflare 5.20261117.0-beta를 정확한 버전으로 의존한다. 함께 설치하면 `vp dev`의 workerd와 test·`wrangler dev`의 workerd가 갈릴 수 있다 `[INFERENCE: 설치해 보지 않았다]`. `overrides`로 하나로 누르면 vite plugin을 그것이 묶지 않은 조합으로 돌리게 된다 | vite plugin이 새 wrangler를 묶는다 |
| miniflare의 `latest` tag(4.20260730.0) | 안 씀 | 지금의 wrangler와 vite plugin이 쓰지 않는 판이다. test만 다른 major의 workerd에서 돌게 된다 | — |
| test의 D1을 wrangler의 `getPlatformProxy`로 | 지금은 안 씀 | 같은 workerd에 닿는 다른 길이다. wrangler 설정을 읽어 binding을 주는 것으로 기억한다 `[기억]`. miniflare를 직접 띄우는 쪽이 migration을 적용하는 순서를 test가 쥔다 `[INFERENCE]` | 증분 0에서 miniflare 5(beta)를 직접 띄우는 설정이 서지 않는다. 그때 이것으로 바꾸고 직접 띄우는 길을 지운다 |
| 도구마다 latest를 따로(oxlint 1.95, oxfmt 0.80) | 안 씀 | vite-plus가 한 조합으로 pin한다. tsgo가 받는 Oxlint도 1.94까지다 | vite-plus가 올린다 |

## 결과

- 좋아지는 것: 규칙이 문서가 아니라 실패하는 검사다. 새 사람이나 agent가 layer를 어기면 compile이나 check에서 멈춘다.
- 치르는 것: 증분 0이 길다. 기능 없이 검사만 세우는 커밋이 먼저다.
- 팀의 `pack-effect-ts`는 npm 공개 registry에 없다 `[확인: 2026-11-24 조회]`. 사설 registry에서 받는다(팀 관례 조사(비공개 자료) 9.3절 "설치 접근 리스크"). 검사를 어디서 돌릴지는 사용자가 정한다. 팩을 받을 수 없는 곳에서 돌린다면 팩을 쓰지 않고 같은 규칙(layer는 dependency-cruiser, 600줄과 나머지는 `tools/arch-check`)을 이 레포에 쓴다. 두 가지를 함께 두지 않는다.
- 배포 산출물은 사설 package에 기대지 않는다. pack과 `@vivid/ui`는 Worker bundle에 들어가지 않는다.

## 확인하지 못한 것

- vite-plus의 `fmt`에 import 정렬 option이 있는지(eevee의 `.oxfmtrc.json`에는 있다). 기본값으로 시작한다.
- 위 표의 버전 조합으로 `bun run check` 전체가 도는지. 조사의 실험은 `vp build`(vite-plus, Cloudflare plugin, PWA plugin, TypeScript 7.1.0-beta)와 로컬 D1까지다(비공개 자료 `05-platform-and-sync` 1.1, 4.4). dependency-cruiser 18.9.0이 TypeScript 7.1.0-beta로 이 레포의 path alias를 읽는지는 증분 0의 첫 일이다.
- 조사의 로컬 D1 실험은 miniflare 4.20260730.0(workerd 1.20260730.1)에서 돌았다. 고정한 판(miniflare 5.20261117.0-beta, workerd 1.20261117.1)에서는 돌려 보지 않았다. 증분 0의 conformance suite가 이 판에서 다시 확인한다.
- miniflare 5는 beta tag다. 4와 API가 같은지 읽지 않았다. miniflare를 vitest 5 안에서 직접 띄워 D1 migration을 적용하는 설정은 증분 0에서 짓는다.
- workerd 1.20261117.1이 `compatibility_date` 2026-11-17을 받는지. 증분 0에서 확인한다.
- catalog의 조합을 설치했을 때 `miniflare`와 `workerd`가 실제로 한 벌인지. lockfile 검사가 본다.
- TypeScript 7.1은 beta이고 drizzle 1.0은 rc다. stable이 나오면 catalog 한 곳을 고친다.
