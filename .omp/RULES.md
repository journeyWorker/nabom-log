# nabom-log 규칙

나봄로그는 두 사람이 쓰는 라이프로그 PWA다. 사용자는 또뚱이(다람쥐, Android Chrome), 승상은 똥구리(레서판다, iOS Safari), 테마는 초록("초록해")이다. 제품 결정은 `docs/design/decisions.md`에 있다.

## 제품·QA

- 화면 문구는 또뚱이가 말 걸듯 자연스럽게 쓴다. 기준은 `docs/design/system/copy.md`다.
- 사용자가 일으킨 요소는 둘레가 200ms 안팎으로 이어서 움직이며 자리를 내준다. 사용자가 하지 않은 일로는 아무것도 밀리지 않는다(`docs/design/decisions.md` D40).
- UI·UX 검증은 Android 에뮬레이터에서 또뚱이 페르소나로 확인한다(`docs/agents/qa.md`).
- 리뷰 JSON, QA 보고서, 승상 지적 원문, 페르소나, 시안 이미지는 저장소에 두지 않는다. 팀 저장소 forca-storage의 `projects/nabom-log/private-docs/`에 있고, 앞으로의 리뷰·QA 보고서도 거기에 쓴다. 문서에서는 "비공개 자료"로 가리킨다.
- 웹 브라우저 지원 기준은 Baseline Widely available이다.

## 구조와 검사

package는 layer이고 의존은 안쪽으로만 간다: `packages/{kernel,domain,contract,application,adapters}`, `apps/{api,cli,web}`. 규칙과 검사의 짝은 `docs/agents/architecture-backend.md`에 있다.

- 옮김 체인, 사건 기록, 완료율 계산 같은 무결성 규칙은 클라이언트가 아닌 서버 유스케이스에서 보장한다.
- 전체 검사(타입, lint, 포맷, 줄 수, 구조, 의존 방향, 생성물)는 `bun run check`(CI와 같다), 전체 테스트는 `bun run test`, 단일 파일 테스트는 `bun run test -- <파일경로>`다.
- 시각에 기대는 깨짐을 찾으려면 웹 테스트 전체를 시계를 고정해 돈다: `NABOM_TEST_NOW=2026-11-30T01:30:00+09:00 bun run test -- apps/web/test`(`apps/web/test/support/test-clock.ts`, 실제 Chrome 페이지에도 같은 시계가 든다). 하루가 달력 날짜와 어긋나는 0~6시(01:30)와 하루 시작 직전(05:59)에 한 번씩 돌린다. 하루는 `dayOf`(하루 시작 시각에 바뀜) 하나로 정하고, 보낸 시각처럼 '때'의 날짜 표시만 달력 날짜(`dateOf`)다(D85).
- 생성물(`docs/api/*.json`, `docs/cli/nabom.cli.json`)은 `bun run gen`으로만 갱신한다.
- `canon gate check`가 evidence stale을 보고할 때만 `bun run evidence:refresh --actor <이름> --session <세션>`을 돌려 `.canon/`을 커밋한다.
- 의존성 버전은 루트 `package.json`의 `catalog` 한 곳에서만 관리한다.
- 로컬 실행: `bun run dev`(API 5175), `bun run dev:web`(웹 5173), API 없이 화면만 `bun run --cwd apps/web dev:mock`. QA 계정 시드: `bun run dev:seed-qa`.
- `cf`·`wrangler`는 이 저장소 루트에서만 실행한다(worktree에서는 401). 회사 계정은 쓰지 않는다.
- 임시 파일은 저장소 밖 임시 폴더(`TMPDIR`)에 둔다.
- 커밋은 의미 단위로 로컬에만 한다. push, PR, 배포는 오케스트레이터가 한다.
