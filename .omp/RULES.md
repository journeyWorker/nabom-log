# nabom-log 규칙

나봄로그는 두 사람이 쓰는 라이프로그 PWA다. 사용자는 또뚱이(다람쥐, Android Chrome), 승상은 똥구리(레서판다, iOS Safari), 테마는 초록("초록해")이다. 제품 결정은 `docs/design/decisions.md`에 있다.

## 최상단 규칙

- 또뚱이의 요청이 가장 앞선다. 이전 결정(`docs/design/decisions/decisions.json`, 승인된 brief)이 또뚱이의 요청과 부딪히면 또뚱이가 옳다. 그 결정은 또뚱이의 요청대로 고치고, 고친 결정 행에 요청 원문을 적는다.

## 제품·QA

- 화면 문구는 또뚱이가 말 걸듯 자연스럽게 쓴다. 기준은 `docs/design/system/copy.md`다.
- 사용자가 일으킨 요소는 둘레가 200ms 안팎으로 이어서 움직이며 자리를 내준다. 사용자가 하지 않은 일로는 아무것도 밀리지 않는다(`docs/design/decisions.md` D40).
- UI·UX 검증은 Android 에뮬레이터에서 또뚱이 페르소나로 확인한다(`docs/agents/qa.md`).
- 리뷰 JSON, QA 보고서, 승상 지적 원문, 페르소나, 시안 이미지는 저장소에 두지 않는다. 팀 저장소 forca-storage의 `projects/nabom-log/private-docs/`에 있고, 앞으로의 리뷰·QA 보고서도 거기에 쓴다. 문서에서는 "비공개 자료"로 가리킨다.
- 웹 브라우저 지원 기준은 Baseline Widely available이다.
- 같은 일을 하는 화면 요소는 앱 어디서나 같은 컴포넌트를 쓰고 같게 동작한다. 날짜 고르기는 달력 탭의 `DayCalendar`(D63)이고 그 사람이 적어 둔 것을 보여 준다. 고른 표시는 `selected-mark`(D60), 더하는 길은 목록 끝의 적는 줄 하나(D70·D79)다.
- UI 요소를 더할 때는 목적, 심미, 당위(왜 그 자리·이웃·모양인가)를 보고에 한 줄씩 적는다. 셋 중 하나라도 설명할 수 없으면 만들지 않는다.

## UI 컴포넌트 출처: Avara UI

화면은 Avara UI(`@avara-ui`, shadcn 레지스트리, MIT)를 바탕으로 만든다(D92). 직접 만든 것보다 Avara의 잘 만든 컴포넌트를 먼저 찾는다. 찾고 읽을 때는 `avara-ui` 스킬(`.claude/skills/avara-ui/`)과 shadcn MCP(`.mcp.json`)를 쓰고, 원본은 로컬 클론 `/Volumes/External/repos/AlgorizeTech/Avara-UI`에 있다(소스 `src/components/`, 설치용 항목 `public/r/<이름>.json`, 스킬 원본 `registry-skill/claude/`).

- 화면 요소를 만들거나 고칠 때 Avara에 같은 일을 하는 항목이 있으면 그것을 쓴다. 우리 것을 새로 만들거나 남기려면 Avara에 대응 항목이 없거나 우리 동작을 그 위에 입힐 수 없다는 이유를 보고에 적는다.
- 설치는 `bun run ui:add @avara-ui/<이름>`(또는 클론의 `public/r/<이름>.json` 경로)으로 한다. 이 명령이 Avara가 정한 경로(`components/custom`, `lib`)를 `src/shared/ui/avara/`, `src/shared/lib/avara/`로 옮기고, 같은 이름의 파일은 덮어쓰고, import를 고치고, `@radix-ui/react-*`를 `radix-ui`로 고쳐 쓴다. `--dry-run`으로 먼저 무엇이 들어오는지 본다. 설치한 파일에서 고른 변형만 남기고 고쳐서 `shared/ui`의 컴포넌트로 삼는다. 감싸기만 하는 파일을 따로 두지 않는다.
- 동작 primitive는 Radix(`radix-ui`, 루트 `catalog`의 한 패키지)다. 겹쳐 뜨는 요소(시트, 확인 창, 전체 화면 층)는 Avara의 생김새를 Radix Dialog·AlertDialog 위에 올려 포커스 가둠과 복귀를 지킨다. 화면 파일은 Radix를 직접 import하지 않고 `shared/ui`만 한다(`headless-base`). `@base-ui/react`는 어느 파일도 쓰지 않는다(`headless-base`).
- 애니메이션 라이브러리는 `motion` 하나다. Motion 빌드(`<이름>-motion`)가 있으면 그것을 설치하고, GSAP만 있는 항목은 들이지 않는다. `gsap`은 어디서도 import하지 못한다(`one-animation-library`, D97). 가져온 항목의 CSS 전환·keyframes와 Radix의 `data-state` 여닫기 애니메이션은 쓴다.
- 색, 모서리, 글꼴, 길이와 곡선은 `tokens.css`의 토큰이다. Avara 테마 프리셋과 `*-theme.ts`의 색 이름은 쓰지 않고, 박힌 색은 토큰으로 바꾼다. 우리가 정한 동작(D40 밀림 금지, 고른 표시 `selected-mark`(D60), 날짜 고르기는 `DayCalendar`(D63), 적는 줄(D70·D79), 하루 시작, 오프라인 상태, 움직임 줄이기, 44px 누름 대상)은 가져온 컴포넌트에 커스텀으로 입힌다.
- 같은 일은 같은 컴포넌트 하나다. 그 하나를 Avara 것으로 바꾸는 것은 좋고, 같은 일에 둘을 두지 않는다. Avara 항목으로 바꿀 때는 옛 컴포넌트를 같은 PR에서 지운다.
- 장식(기울기, 회전, 겹침)은 자유다(D93).
- Avara 스킬은 변형(variant)을 사용자에게 고르라고 하지만, 이 저장소에서는 brief와 결정 문서를 보고 오케스트레이터가 고른다. 서브에이전트는 승상에게 묻지 않는다.
- 설치로 `apps/web/package.json`에 버전이 직접 적힌 의존성은 루트 `catalog`로 옮겨 `catalog:`로 바꾼다.
- 가져온 파일도 다른 화면 요소와 같다. `bun run check`(컴포넌트 400줄, `shared/ui` 규칙)를 통과해야 하고, 보고에 목적, 심미, 당위를 한 줄씩 적는다.

## 구조와 검사

package는 layer이고 의존은 안쪽으로만 간다: `packages/{kernel,domain,contract,application,adapters}`, `apps/{api,cli,web}`. 규칙과 검사의 짝은 `docs/agents/architecture-backend.md`에 있다.

- 옮김 체인, 사건 기록, 완료율 계산 같은 무결성 규칙은 클라이언트가 아닌 서버 유스케이스에서 보장한다.
- 처음부터 그 분야의 표준·공식 권장 방식으로 구현한다. 단순한 길로 먼저 만들고 나중에 고치는 순서를 택하지 않는다.
- 리뷰는 아키텍처·기획·디자인 세 갈래이고, 등급과 판정 항목은 `docs/agents/review.md`를 따른다. 리뷰를 맡으면 그 표의 항목 이름으로 지적한다.
- 전체 검사(타입, lint, 포맷, 줄 수, 구조, 의존 방향, 생성물)는 `bun run check`(CI와 같다), 전체 테스트는 `bun run test`(실제 Chrome을 띄우는 `*-browser.test.ts`는 뺀다), 그 Chrome 테스트는 `bun run test:e2e`(CI는 릴리스 PR·밤·수동에서만 돌린다. 다른 PR은 바뀐 것과 관련된 테스트만 돈다, D95), 단일 파일 테스트는 `bun run test -- <파일경로>`다. `evidence:refresh`는 둘 다 돈다.
- 시각에 기대는 깨짐을 찾으려면 웹 테스트 전체를 시계를 고정해 돈다: `NABOM_TEST_NOW=2026-11-30T01:30:00+09:00 bun run test -- apps/web/test`(`apps/web/test/support/test-clock.ts`, 실제 Chrome 페이지에도 같은 시계가 든다). 하루가 달력 날짜와 어긋나는 0~6시(01:30)와 하루 시작 직전(05:59)에 한 번씩 돌린다. 하루는 `dayOf`(하루 시작 시각에 바뀜) 하나로 정하고, 보낸 시각처럼 '때'의 날짜 표시만 달력 날짜(`dateOf`)다(D85).
- 생성물(`docs/api/*.json`, `docs/cli/nabom.cli.json`)은 `bun run gen`으로만 갱신한다.
- canon은 저장소 루트에서 `bun run canon <명령>`으로 부른다(`package.json`에 고정한 판). AGENTS.md와 canon 스킬에 적힌 `canon <명령>`도 이렇게 부른다. 전역 `canon`은 다른 판일 수 있고, `bunx canon`은 설치 전 clone에서 이름만 같은 다른 패키지를 받는다.
- `bun run canon gate check`가 evidence stale을 보고할 때만 `bun run evidence:refresh --actor <이름> --session <세션> --role implementer`를 돌려 `.canon/`을 커밋한다.
- 의존성 버전은 루트 `package.json`의 `catalog` 한 곳에서만 관리한다.
- 로컬 실행: `bun run dev`(API 5175), `bun run dev:web`(웹 5173), API 없이 화면만 `bun run --cwd apps/web dev:mock`. dev QA 시작: `bun run dev:seed-qa --run <새-run-id>`(`docs/agents/qa.md`).
- `cf`·`wrangler`는 이 저장소 루트에서만 실행한다(worktree에서는 401). 회사 계정은 쓰지 않는다.
- 임시 파일은 저장소 밖 임시 폴더(`TMPDIR`)에 둔다.
- 커밋은 의미 단위로 로컬에만 한다. push, PR, 배포는 오케스트레이터가 한다.
