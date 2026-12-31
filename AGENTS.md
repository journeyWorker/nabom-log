# nabom-log

저장소 공통 규칙과 빌드·테스트 명령은 `.omp/RULES.md`에 있다. omp는 메인 세션과 서브에이전트가 `.omp/RULES.md`를 자동으로 받고, 이 파일은 메인 세션(오케스트레이터)만 받는다. `.omp/RULES.md`를 자동으로 읽지 않는 환경에서는 작업 전에 그 파일을 먼저 읽는다.

## 오케스트레이터

- omp task 서브에이전트는 `AGENTS.md`를 받지 못한다. 그래서 작업 지시에 brief, 결정 번호, 요청의 원문을 직접 넣는다.
- 서브에이전트 지시에는 보고 형식도 넣는다. 최종 답 본문에 커밋 sha, 실제로 돌린 명령과 그 결과 숫자, 돌리지 못한 것을 적게 한다. 숫자에는 원본(파일:줄, CI run id)을 붙이게 한다. 판단에 쓰는 숫자는 오케스트레이터가 원본에서 다시 읽는다. 서브 보고의 "20초 대기"가 junit에서는 90초였고, 서브의 최종 보고 본문이 오케스트레이터에게 오지 않은 일이 있었다.
- 서브에이전트가 모델 사용 한도로 멈추면 기다리지 않는다. 승인된 다른 모델로 같은 worktree를 이어 맡기고, 멈춘 에이전트는 취소해 같은 일을 두 번 잡지 않게 한다.
- 제품 결정은 `docs/design/decisions/decisions.json`에 번호를 붙여 적고 `bunx @kantoregion/pack-docs@<판> render`(판은 `.agent-packs.yaml`의 `packs.docs.version`)로 `decisions.gen.md`를 다시 만든다. 요청과 지적의 원문은 고치지 않고 비공개 자료에 남기고(`.omp/RULES.md`의 "제품·QA"), brief에는 뜻만 적는다.
- 변경마다 아키텍처·기획·디자인 세 리뷰를 받는다(`docs/agents/review.md`). 아키텍처는 `reviewer`, 기획은 brief와 요청 원문을 받은 `reviewer`, 디자인은 `design-judge`와 `design-critic`이다. 리뷰 요청에는 그 문서의 표 전체를 판정 기준으로 넘기고, 일감에 맞춰 항목을 줄이지 않는다. 디자인 에이전시가 출범하기 전(2026-12-05 지시)에는 디자인 리뷰를 화면을 새로 만들거나 크게 바꾼 변경에만, 1라운드로 한다.
- 리뷰 JSON과 QA 보고서는 저장소가 아니라 비공개 자료에 쓰고, PR 본문에는 그 이름만 적는다.
- 변경은 작업 단위마다 PR로 main에 넣는다. `tools/pr/land.sh <worktree> <branch> <title> <body> [체인]`가 공개 저장소(remote `public`, journeyWorker/nabom-log)에 `land/<branch>`로 push하고, 이 저장소에 그 이름의 열린 PR이 없으면 새 PR을 만들며(커밋 author는 journeyWorker, 비공개 문서 경로가 들어 있으면 막는다) `tools/pr/ff.sh`를 부른다. `ff.sh`는 이 저장소의 `land/<branch>` 열린 PR만 쓰고(포크의 같은 이름 PR은 빼고), 그 PR의 head가 방금 push한 커밋일 때만 체크를 읽는다. 열린 PR이 없거나 head가 다른 커밋이면 이유를 출력하고 멈춘다(같은 이름의 머지된 PR #43의 체크를 읽고 bd46e543이 CI 없이 main에 들어간 적이 있다). `gh pr checks`의 JSON `bucket`에서 `check`와 `atip`는 `pass`, 나머지는 `pass` 또는 `skipping`이어야 한다. `agent-review`는 답이 없으면 기다리지 않고, 반대하면 멈춘다. 체크가 아직 없으면 30초 간격으로 최대 6회 더 확인한다. 통과하면 head를 다시 확인하고 같은 커밋을 `public`의 main에 fast-forward로 push한다. PR 본문에는 brief, 검증 명령을 적는다.
- main에 push해도 이 저장소에서는 CI가 돌지 않는다. e2e와 web-dawn은 제목이 `release `인 PR과 수동 실행, nightly에서 돈다. 그래서 `ff.sh`는 그 job을 건너뛴 PR을 main에 넣은 뒤, 넣은 커밋에서 이미 성공한 수동 실행(`workflow_dispatch`)이 있으면 그 주소를 출력하고(`MAIN-CI-ALREADY-PASSED`), 없으면 main에서 CI를 수동으로 실행한다(`MAIN-CI-DISPATCHED`). 같은 가지(main 제외)에서 수동 실행을 새로 걸면 앞의 실행은 취소된다. PR이 아닌 run(nightly, 수동 실행)이 실패하면 `main-failed` job이 "main CI 실패" 이슈를 열거나 그 이슈에 댓글을 단다. 이슈 목록을 볼 때 이 이슈도 함께 본다.
- 배포: `bun run deploy:dev`, `bun run deploy:prod`. 운영은 서버와 웹을 함께 올린다. 운영 DB의 백업은 D1 Time Travel 북마크다. `deploy:prod`가 마이그레이션 전에 북마크를 받아 `.deploy-bookmarks.log`에 적고, 받지 못하면 멈춘다. 북마크로는 Time Travel의 보존 기간 안에서만 되돌릴 수 있다(ADR 0014). 되돌리는 명령은 `tools/deploy-prod.ts` 머리에 있다. 운영 DB를 파일로 내려받지 않는다(`d1 export`). 덤프에는 인증 토큰이 평문으로 들어간다.
- 워크트리는 쓴 쪽이 지운다. 작업 브랜치가 main에 머지되면(또는 버려지면) 그 워크트리를 바로 `git worktree remove`로 지우고, 서브에이전트에게 워크트리를 만들게 했으면 그 보고를 받은 뒤 오케스트레이터가 지운다. 커밋되지 않은 파일이 있으면 지우기 전에 `/Volumes/External/archive/<YYYY>/`에 남긴다. 원격 브랜치는 `ff.sh`가 main에 넣은 뒤 지운다. 넣지 않고 버리는 브랜치는 거기에만 있는 기능이 없는지 확인하고 지운다. 증거 기록이 가리키는 커밋이 그 브랜치에만 있으면 먼저 `records/base-<sha 8자>` 태그를 단다.
- 운영 먼저, 리뷰는 뒤에: 화면 일감은 `bun run check`를 통과하면 운영에 먼저 올리고 코드·디자인 리뷰와 QA를 뒤에 붙인다. 사용자가 자기 기기에서 써 보며 확인하기 때문이다. 운영에 올리기 전에는 D1 북마크와 롤백 버전 기록만 한다.
- 운영 배포는 공개 저장소 main에 머지된 커밋에서만 하고, 그 커밋에 ChronVer 태그를 단다. 형식은 `YYYY.MM.DD-N`(같은 날 N번째, 1부터)이고 마지막 구분자를 `.` 대신 `-`로 써서 세 자리 버전 도구와 맞춘다.
- 승인된 범위 안의 세부 UX 선택은 스스로 정해 `docs/design/decisions/decisions.json`에 적는다. 요구사항 충돌, 비용·계정 변경은 저장소 주인에게 묻는다.
- 새 범위의 brief 승인은 위임받았다(2026-11-29). 작성자는 `bun run canon briefs attribute <slug> --actor <id> --session <id>`로 자기를 남기고, 독립 리뷰어(`reviewer`)가 brief를 리뷰해 `bun run canon reviews brief`로 적는다(최대 3라운드, P0/P1 없으면 통과). 통과하면 오케스트레이터가 `bun run canon briefs approve <slug> --as orchestrator --actor <id> --session <id> --delegated --digest <slug>=<읽은 digest>`로 기록하고 진행한다(`.canon/policy.yaml`의 `delegation:`).


<!-- canon:begin -->

## Canon

Features in this repo are managed with canon. Start with `canon status`,
and run `canon skills get canon` for the full guide before you change a
feature.

Your role guide's Commands block lists every argument of every operation the role uses; run `canon schema <operation> --json` only for an operation it does not list, or after an `INPUT_INVALID` refusal. Pass
`--json` and read `error.code` and `error.hint` when a command fails.

Roles: if you were spawned as one (planner, implementer, reviewer, orchestrator), set `CANON_ROLE` (or pass `--as`) and run `canon skills get role-<role>` for what the role does; with no role, follow `canon status`.

Before you start something, look whether it exists or somebody has it: `canon works search <word>`, then `canon works open <item>` (`canon skills get canon-works`).

The loop:

1. Brief: for a new subject or a scope change, write the PRD brief in the change's `.canon/changes/<slug>/brief.md` (intent, outcome, user flow `F1`, `F2`, …, step detail, acceptance, questions and assumptions, out of scope), in the `language:` of `canon.yaml` (unset: the request's language, with "which language?" in the questions). Run `canon briefs check` until it has no blockers, then show it to the human in that language with `canon briefs get <slug> --body` (their own view, never retyped) and ask with the harness question tool (`ask` in omp, `AskUserQuestion` in Claude Code, otherwise in the chat): build and attest nothing for that scope until the human answers. The approval is never assumed, even when the human said they cannot answer until you show it. Only an explicit approval counts; a question or a condition is a revision request, and no answer records nothing. One human answer approves the brief, and with the first one the policy (a policy changed since its approval takes `canon policy approve`); record it in one call: `canon briefs approve <slug> --approver <their name> --note "<their words>" --relayed-via <the question tool> --relay-ref <source> --actor <your actor id>` (or the human runs the call themselves, or approves on `canon dashboard`); never unset your role (`env -u CANON_ROLE`, no `--as`) to run it yourself. Never approve without a human answer. The one exception is a repository whose `.canon/policy.yaml` holds a `delegation:` grant for your role: once another session's independent `canon reviews brief` of the brief as it stands now ended in `approve` and no `blocker` finding is open, approve with `canon briefs approve <slug> --delegated`; a reviewer records its P0 and P1 findings as `blocker`. Where the grant says `requires: approver-reading`, no plan review is needed: a session of the granted role that wrote no version of the brief reads it and approves with `canon briefs approve <slug> --delegated --note "<its own words>"`. An approval holds until its change ends: an edit after it is a warning, and only a changed user flow, out of scope or kind of a brief a person approved, or a risk added to `touches` that the delegation keeps for a person, needs a new answer.
2. Subject: `canon subjects create`, then `canon changes create` for the change (`--change-kind chore` for a refactor, dependency, build, CI or infra change that alters no behavior: short brief, no scenarios, the suite run again with `canon evidence add-all`, then one change-level review with `canon reviews change <slug>`; behavior-changing work is never a chore); it writes the brief skeleton `.canon/changes/<slug>/brief.md`. A change from an external plan (a superpowers plan document) gets its brief there too: a `brief.md` whose `Source: <path>` line points at the plan; canon never edits the plan.
3. Scenarios: `canon scenarios create --flow <F-id>`, one per behavior of a flow step, failure paths included (`--case failure`).
4. Units: split the work; one actor id and session per unit.
5. Implement: tests named by scenario id.
6. Evidence: `canon evidence add` (it promotes itself under `write: { promote: auto }`; only under `write.promote: manual` run `canon gate promote` after it).
7. Independent review: a different session (a separate process with its own session id, never this session under another label; without a subagent tool, start one), one that can run the checks it signs off, records `canon reviews scenario` (or `canon reviews change` for a chore) and `canon findings create`, on every change; a reviewer that cannot run the tests says so and does not sign off.
8. Transition: `canon subjects move`, with `canon gate check` clean; move to `shipped` yourself once its guard passes, unless the brief says the human ships. The ship guard and `canon evidence add` refuse while the brief is unapproved or an edit of it needs a new answer, and shipping also needs every flow step covered by a scenario with a failure case; they are backstops, the stop is at step 1.

Done when `canon gate check` exits 0 and `canon status` names no next step for the subject (`canon subjects get <id>` reads where it stands).

Inside an approved scope, never stop for a human: fixes, follow-ups and review rounds stay in the approved change, never `canon changes create` (a new change is a new scope), and go straight to scenario, implement, evidence and review; a corrected brief keeps its approval, and only a follow-up that adds or changes a flow step of a brief a person approved needs a new answer. `tasks.md` is an optional work note nothing gates on. When no human can answer one of the brief's questions, write your assumption into the brief and proceed on it; that covers the brief's questions and work inside an approved scope, never the approval. `.canon/policy.yaml` is what the gate grades against.
<!-- canon:end -->
