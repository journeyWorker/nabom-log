# nabom-log

저장소 공통 규칙과 빌드·테스트 명령은 `.omp/RULES.md`에 있다. omp는 메인 세션과 서브에이전트가 `.omp/RULES.md`를 자동으로 받고, 이 파일은 메인 세션(오케스트레이터)만 받는다. `.omp/RULES.md`를 자동으로 읽지 않는 환경에서는 작업 전에 그 파일을 먼저 읽는다.

## 오케스트레이터

- omp task 서브에이전트는 `AGENTS.md`를 받지 못한다. 그래서 작업 지시에 brief, 결정 번호, 승상의 원문을 직접 넣는다.
- 제품 결정은 `docs/design/decisions.md`에 번호를 붙여 적는다. 승상의 지적 원문은 고치지 않고 비공개 자료에 남긴다(`.omp/RULES.md`의 "제품·QA"). brief에는 승상의 말을 그대로 인용한다.
- 디자인 리뷰는 `design-judge`와 `design-critic`으로 받는다. 리뷰 JSON과 QA 보고서는 저장소가 아니라 비공개 자료에 쓰고, PR 본문에는 그 이름만 적는다.
- 변경은 작업 단위마다 PR로 main에 넣는다. `tools/pr/land.sh <worktree> <branch> <title> <body>`가 rebase, push, PR 생성을 하고 `tools/pr/ff.sh`를 부른다. `ff.sh`는 모든 체크가 `pass`일 때만 같은 커밋을 main에 fast-forward로 push한다. `gh pr checks`의 종료 코드만 보고 통과로 판단하지 않는다(취소된 체크에서도 0을 돌려 실패한 PR이 머지된 적이 있다). PR 본문에는 brief, 리뷰 JSON, 검증 명령을 적는다.
- 배포: `bun run deploy:dev`, `bun run deploy:prod`. 운영은 서버와 웹을 함께 올린다. 되돌릴 수 없는 마이그레이션 전에는 D1 백업을 먼저 한다.
- 승인된 범위 안의 세부 UX 선택은 스스로 정해 `docs/design/decisions.md`에 적는다. 새 범위의 brief 승인, 요구사항 충돌, 비용·계정 변경은 승상에게 묻는다.


<!-- canon:begin -->
## Canon

Features in this repo are managed with canon. Start with `canon status`,
and run `canon skills show canon` for the full guide before you change a
feature.

Your role guide's Commands block lists every option of every leaf the role uses; run `canon schema <command> --json` only for a leaf it does not list, or after a `USAGE` refusal. Pass
`--json` and read `error.code` and `error.hint` when a command fails.

Roles: if you were spawned as one (planner, implementer, reviewer, orchestrator), set `CANON_ROLE` (or pass `--as`) and run `canon skills show role-<role>` for what the role does; with no role, follow `canon status`.

The loop:

1. Brief: for a new subject or a scope change, write the PRD brief in the change's `.canon/changes/<slug>/brief.md` (intent, outcome, user flow `F1`, `F2`, …, step detail, acceptance, questions and assumptions, out of scope), in the `language:` of `canon.yaml` (unset: the request's language, with "which language?" in the questions). Run `canon brief check` until it has no blockers, then show it to the human in that language with `canon brief show <slug> --body` (their own view, never retyped) and ask with the harness question tool (`ask` in omp, `AskUserQuestion` in Claude Code, otherwise in the chat): build and attest nothing for that scope until the human answers. The approval is never assumed, even when the human said they cannot answer until you show it. Only an explicit approval counts; a question or a condition is a revision request, and no answer records nothing. One human answer approves the brief and the policy; record it in one call: `canon brief approve <slug> --approver <their name> --note "<their words>" --relayed-via <the question tool> --actor <your actor id> --digest <slug>=<the digest shown>` (or the human runs the call themselves, or approves on `canon dashboard`); never unset your role (`env -u CANON_ROLE`, no `--as`) to run it yourself. Never approve without a human answer. A brief edited after its approval needs a new answer.
2. Subject: `canon subject new`, then `canon change new` for the change (`--change-kind chore` for a refactor, dependency, build, CI or infra change that alters no behavior: short brief, no scenarios, the suite run again with `canon evidence add --all-scenarios`, then one change-level review with `canon review change <slug>`; behavior-changing work is never a chore); it writes the brief skeleton `.canon/changes/<slug>/brief.md`. A change from an external plan (an openspec `proposal.md`) gets its brief there too: a `brief.md` whose `Source: <path>` line points at the plan; canon never edits the plan.
3. Scenarios: `canon scenario new --flow <F-id>`, one per behavior of a flow step, failure paths included (`--case failure`).
4. Units: split the work; one actor id and session per unit.
5. Implement: tests named by scenario id.
6. Evidence: `canon evidence add` (it promotes itself under `write: { promote: auto }`; only under `write.promote: manual` run `canon gate promote` after it).
7. Independent review: a different session (a separate process with its own session id, never this session under another label; without a subagent tool, start one), one that can run the checks it signs off, records `canon review scenario` (or `canon review change` for a chore) and `canon finding add`, on every change; a reviewer that cannot run the tests says so and does not sign off.
8. Transition: `canon subject move`, with `canon gate check` clean; move to `shipped` yourself once its guard passes, unless the brief says the human ships. The ship guard and `canon evidence add` refuse while the brief is unapproved or was edited after approval, and shipping also needs every flow step covered by a scenario with a failure case; they are backstops, the stop is at step 1.

Done when `canon gate check` exits 0 and `canon status` names no next step for the subject (`canon subject show <id>` reads where it stands).

Inside an approved scope, never stop for a human: fixes, follow-ups and review rounds stay in the approved change, never `canon change new` (a new change is a new scope), and go straight to scenario, implement, evidence and review; a follow-up that adds or changes a step of the brief edits it, which needs a new answer. `tasks.md` is an optional work note nothing gates on. When no human can answer one of the brief's questions, write your assumption into the brief and proceed on it; that covers the brief's questions and work inside an approved scope, never the approval. `.canon/policy.yaml` is what the gate grades against.
<!-- canon:end -->
