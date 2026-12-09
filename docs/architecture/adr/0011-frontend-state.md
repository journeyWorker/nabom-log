# 0011. 프런트의 구조와 상태 경계

상태: 제안. 2026-12-09에 결정 6과 10을 D141에 맞춰 고쳤다. 이번 변경은 vivid 역할 이름을 준비하는 범위다. 공개 패키지를 설치하기 전까지 디자인 적합성 감사 항목은 남는다.

## 맥락

journey가 프런트 도구를 다섯 개 지정했다. 상태를 담을 수 있는 것이 그중 넷이다(TanStack Router, TanStack Query, zustand, jotai). 경계를 정하지 않으면 같은 값이 두 곳에 산다.

내부 선례.

- oqa와 kino: FSD(app, pages, widgets, features, entities, shared)와 steiger. `ui/`는 그리기만 한다(`oqa/docs/agents/architecture-frontend.md`, `kino/docs/agents/architecture-frontend.md`).
- sprix: 상태마다 주인을 하나 정했다. zustand는 기기의 보기 설정에만 쓰고 한 폴더에 가뒀다(`pixel-forge/docs/research/effect-way/state-ownership.md`, `pixel-forge/vite.config.ts`의 import 제한).
- jotai: journey 레포에 실제 쓰임이 없다(팀 관례 조사 7절. 비공개 자료).
- vivid-ui: 팀 디자인 시스템. 역할 이름과 값은 [역할 목록](https://github.com/KantoRegion/vivid-ui/blob/v4.59.1/src/styles/roles.ts)과 [테마 CSS](https://github.com/KantoRegion/vivid-ui/tree/v4.59.1/src/styles/themes)에 있고, 규칙과 리뷰 기준은 `rules/registry.ts`와 `review/v4.7.0`에 있다.

## 결정

1. **구조는 FSD다.** steiger로 검사한다. `ui/`는 props를 받아 그리기만 하고, 조회와 command는 `model/`의 hook이 한다.
2. **상태의 주인.**

| 상태 | 주인 | 예 | 넣지 않는 것 |
|---|---|---|---|
| 위치 | TanStack Router(URL) | 보는 달, 열린 날짜, 탭, 열린 sheet | 초안, 설정 |
| 서버 상태 | TanStack Query. 영속은 Dexie의 `queryCache` 표 | 월 보기, 언젠가 목록, 지표, 내 제안 | 보내지 않은 쓰기 |
| 보내지 않은 쓰기 | outbox(`shared/outbox`). 저장은 Dexie의 `outbox`·`rejected`·`photos` 표([0008](0008-sync-outbox-pwa.md)) | command 대기열, 반영하지 못한 기록, 올리지 못한 사진 | 조회 결과 |
| 기기의 보기 설정 | zustand(`shared/prefs` 한 폴더) | 설치 안내 닫음, 추천 카드 닫음, 움직임 줄이기 | 전이가 있는 값, 서버가 아는 값 |
| 화면 안의 초안과 상호작용 | jotai(화면 `Provider` 범위) | 일기 초안, 미룸 sheet에서 고르는 목적지, 스티커 움직임의 대기열 | 새로고침 뒤에도 남아야 하는 값 |
| 한 component의 순간 상태 | React `useState` | popover 열림 | 두 component가 나누는 값 |

3. **zustand store는 `shared/prefs`에만 있다.** setter는 동기이고 persist key에 버전이 있다. features와 entities는 hook으로만 읽는다.
4. **jotai atom은 `<slice>/model`에만 있다.** 전역 store를 쓰지 않고 화면의 `Provider` 안에서 산다. 화면이 닫히면 사라진다.
5. **route는 파일 기반이다.** search는 contract의 Schema로 검증한다. decode되지 않는 값은 버린다.
6. **화면은 `shared/ui`의 상호작용 부품을 조합한다.** 공개 npm에 `@journeykit/vivid-ui`가 발행되면 나봄로그에 설치하고 공개 CI에서 고정 버전이 설치되는지 확인한다. 그전에는 기존 부품을 유지한다. 역할 이름 변경만으로 디자인 적합성 감사 항목을 닫지 않는다. 페이지에서 네이티브 상호작용 요소와 `onClick`을 직접 쓰지 않는 규칙은 `interaction-via-shared-ui`로 검사한다.
7. **움직임은 `shared/ui/motion`의 이름 있는 primitive로만 쓴다.** 스티커 붙기, 화살표 그리기, sheet spring. `motion/react`를 다른 곳에서 import하지 않는다. `useReducedMotion`을 따른다. 움직임은 상태를 갖지 않고 입력을 막지 않는다.
8. **문구는 `apps/web/messages/ko/`의 JSON에만 있고 Paraglide JS가 컴파일한 메시지 함수로 읽는다.** 승상이 문구를 나중에 바꾸기 쉽게 i18n 도구로 관리하라고 했다("그.. text 문구들 나중에 바꾸기 쉽게 paraglide js 인가 그 i18n 툴 써서 관리하자", 2026-11-27). 이 ADR의 앞 판은 Paraglide를 정했고, 구현이 한때 자체 `t()`로 바꿨다가 이 결정으로 되돌렸다.
   - 카탈로그는 `apps/web/messages/ko/<group>.json`이고 한국어 하나다. 키는 평평한 snake_case이고 파일 이름으로 시작한다(`day.json`의 `day_add`). 매개변수는 `{name}`이다. 파일 목록은 `apps/web/project.inlang/settings.json`에 있고, 컴파일 옵션은 `project.inlang/paraglide.config.ts`에 있다.
   - 읽는 곳은 `apps/web/src/shared/i18n`이 내보내는 `m`이다(`m.day_add()`, `m.day_row_done({ title })`). 없는 키나 빠진 매개변수는 compile되지 않는다. 값에 따라 고르는 문구(분류, 실패 이유)는 값에서 메시지 함수로 가는 Record로 쓴다. 키를 문자열로 만들어 읽지 않는다. 그렇게 읽으면 번들에서 안 쓰는 문구가 빠지지 않고 검사도 못 한다.
   - 컴파일한 `apps/web/src/shared/i18n/paraglide/`는 생성물이라 커밋하지 않는다(`.gitignore`). 개발 서버와 `vp build`는 Vite 플러그인이, `bun install`의 `prepare`와 `bun run i18n:check`와 테스트의 시작이 같은 컴파일러를 돌려 만든다. `gen:check`는 API와 CLI 문서만 대조하므로 이 폴더와 상관없다. 커밋하지 않는 이유는 소스(JSON)와 어긋난 생성물이 남지 않게 하고, 한 줄 고친 문구가 생성물 수백 줄의 diff를 만들지 않게 하려는 것이다. lint와 fmt는 이 폴더를 뺀다. 플러그인과 CLI가 같은 폴더에 같은 바이트를 쓰도록 `isServer`와 `isDevelopment`를 `paraglide.config.ts`에 적어 둔다. 적지 않으면 플러그인이 `import.meta.env?.SSR`를 쓴 runtime을 같은 폴더에 덮어써서, 앱을 `vp build`하는 테스트와 동시에 도는 실제 Chrome 테스트의 `bun build`(classic script라 `import.meta`를 못 쓴다)가 가끔 깨졌다. `tools/test/i18n-check.test.ts`가 이를 지킨다.
   - `paraglide-js compile`은 플러그인을 못 읽거나 `{`가 짝이 없어도 "Successfully compiled"를 내고 종료 코드 0으로 끝난다. 그래서 `bun run i18n:check`(`tools/i18n-check.ts`)가 컴파일러의 경고와 오류를 실패로 보고, settings.json의 파일 목록이 디렉터리와 같은지, 키가 평평한 snake_case이고 한 파일에만 있는지, 중괄호가 `{매개변수}`뿐인지, 컴파일된 키가 파일의 키와 같은지, 모든 문구를 어느 화면이 `m.<key>`로 읽는지 본다. 이 검사는 `bun run check`의 `typecheck` 단계에 들어 있다.
   - `tools/arch-check`의 `no-raw-korean`은 코드에 한글 literal이 없는지 보고, `copy-denylist`는 금지어(연체, 실패, 놓쳤, 깨졌)가 메시지와 코드에 없는지 본다. 카탈로그의 자리(`messages/**`)가 그대로라 두 규칙은 바뀌지 않았다.
9. **웹은 domain의 순수 함수를 import한다.** 낙관적 갱신과 지표가 서버와 같은 함수를 쓴다. 저장되는 판정은 서버의 것이다.
10. **역할이 같으면 vivid 토큰 이름을 쓰고 나봄로그 값을 유지한다.** `now`는 진행 표시, `--space-margin`은 화면 여백, `ease-in`은 나가는 움직임, `shadow-xl`은 대화상자 그림자에 쓴다. 대응 역할이 없거나 기존 화면이 달라지는 경우에는 제품 토큰을 유지한다. `bun run tools/arch-check/compare-vivid-tokens.ts`로 [고정된 DTCG ledger](https://github.com/KantoRegion/vivid-ui/blob/daf289f1399351aa86ab419a4de8e66309788cc8/docs/tokens/ledger.tokens.json)의 CSS 변수 이름과 대조한다. 이 명령은 GitHub CLI 인증이 필요하며 공개 CI에는 넣지 않는다. `bun run check`에서는 색 리터럴과 폐기한 이름을 검사한다. 수동 `vivid lint` 결과는 NAS의 `projects/nabom-log/2026-12-09-conf-design/vivid-rule-counts.json`에 있다. 자세한 역할은 [디자인 토큰](../../design/system/tokens.md)을 본다.
11. **서버를 부르는 곳은 `shared/api` 하나다.** `call(operation, input)`이 spec에서 HTTP의 method와 경로를 얻는다. 조건이 있는 읽기는 QUERY로 나간다([0003](0003-one-declaration-three-surfaces.md)). query key는 `[operation 이름, { where, sort, include }, { limit, cursor }]`다. 조건이 다르면 다른 캐시 항목이다.
12. **`dexie`는 `shared/outbox`와 캐시 persister만 import한다.** 화면과 features는 outbox의 hook으로만 읽는다. dependency-cruiser의 규칙 `dexie-only-in-storage`가 본다.
13. **플랫폼마다 다른 것은 설치 안내 하나다.** Android(Chrome)는 `beforeinstallprompt`로 설치 버튼을 내고, iOS(Safari)는 공유 → "홈 화면에 추가"를 안내한다. 그 밖의 코드는 같다([0008](0008-sync-outbox-pwa.md)).

## 받치는 기능

모든 화면. 특히 routine-check(스티커 붙는 움직임), schedule-status(화살표와 미룸 sheet), day-diary(초안), pwa-install(설치 안내).

## 버린 옵션

| 옵션 | 지금 | 이유와 근거 | 다시 볼 조건 |
|---|---|---|---|
| 사내 배포판 `@vivid/ui`를 공개 앱에 바로 추가 | 안 씀 | 4.59.1의 사내 레지스트리에는 GitHub 호스팅 runner에서 접근할 수 없다 | 공개 npm의 `@journeykit/vivid-ui` 발행(단두대 #522) 후 설치 |
| shadcn(Radix)의 component를 모양까지 가져옴 | 안 씀 | 웹 대시보드처럼 보인다(같은 결정). component를 우리 소스로 두는 방식만 같다 | — |
| zustand 하나로 초안까지 | 안 씀 | 전역 store에 화면의 순간 값이 쌓인다. sprix가 그것을 막으려고 폴더에 가뒀다 | — |
| jotai 하나로 설정까지 | 안 씀 | sprix의 선례가 zustand다. journey가 둘 다 지정했다 | — |
| XState actor(sprix) | 안 씀 | 편집기처럼 긴 수명주기를 가진 화면이 없다 `[INFERENCE]` | 여러 단계의 흐름이 생긴다 |
| `@effect/atom-react` | 안 씀 | journey가 지정한 것은 jotai다 | — |
| 서버 상태를 zustand에 복사 | 안 씀 | Query의 캐시와 어긋난다 | — |
| CSS-in-JS | 안 씀 | 내부 선례가 Tailwind 4다(oqa, kino) | — |
| 자체 `t()`와 JSON 정적 import(결정 8의 중간 판) | 안 씀 | 승상이 문구를 i18n 도구로 관리하라고 했다. 이 판은 문구를 JSON으로 두고 타입만 받았고, 컴파일·검사·번역 도구의 길이 없었다 | — |

## 결과

- 좋아지는 것: 값을 어디서 찾을지가 표 하나로 정해진다. 화면의 초안이 전역을 더럽히지 않는다.
- 치르는 것: 도구가 넷이다. 작은 앱에는 많다. 그래서 jotai의 자리를 좁게 잡았고, 증분 5 뒤에 쓰는 곳이 셋보다 적으면 뺀다.
- 공개 패키지가 나오기 전에는 기존 `shared/ui` 부품을 유지하고 색상과 간격, 모션을 디자인 토큰으로 관리한다.

## 확인하지 못한 것

- vite-plus 1.8.0에서 `@cloudflare/vite-plugin` 1.70.1, `vite-plugin-pwa` 2.0.0, TypeScript 7.1.0-beta가 함께 `vp build`되는 것은 조사의 실험이 확인했다(비공개 자료 `05-platform-and-sync` 4.4. 이 세션에서 다시 돌리지 않았다). `@tanstack/router-plugin`은 그 실험에 없었다. 증분 0에서 확인한다.
- PWA plugin이 Worker 산출물 폴더에도 `registerSW.js`와 manifest를 낸다(같은 실험). 증분 0에서 산출물을 검사해 뺀다.
- 팀 관례 조사(비공개 자료)가 Tailwind 4와 Paraglide를 oqa에서 확인했다고 적었다. Paraglide는 kino의 `apps/web`(`@inlang/paraglide-js` 2.26.0, 플러그인 4.4.5)의 설정을 직접 읽고 같은 구성으로 옮겼다. 나봄로그는 3.2.2와 플러그인 4.6.2를 catalog에 고정했다 `[확인: 2026-11-27, npm 최신]`.
