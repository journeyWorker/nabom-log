---
waive:
  - rule: prose.ko-ending
    section: intent
    match: "…해라"
    reason: "승상 원문을 그대로 인용한다."
  - rule: prose.code-citation
    section: detail
    match: "qa-<persona>+<run-id>@qa.nabom.test"
    reason: "가입에 쓸 이메일 형식이다."
  - rule: prose.length
    section: brief
    reason: "운영 DB와 공용 권한 판정의 경계를 재리뷰할 수 있도록 적용 경로와 담당 파일을 함께 적는다."
---

# QA run마다 새 테스트 이메일 쓰기

## Intent

dev QA는 옛 계정 주소를 바꿔 같은 주소로 다시 가입한다. run 기록만으로는 계정을 구분할 수 없다.

승상: “qa 할때 애들 이메일좀 다르게 해라. 매번 같은거 쓰지말고.”

## Desired outcome

==**QA 담당자는 run마다 새 이메일로 가입한다.**== QA 기록에서 로그인한 주소를 확인할 수 있다.

## User flow

1. F1 QA 담당자는 새 run id를 정한다 → 시드 도구에 넘긴다 → 새 계정으로 가입하고 데이터를 채운다.
2. F2 QA 담당자는 dev 로그인 화면을 연다 → run id와 페르소나를 고른다 → ==**이번 run의 계정으로 로그인한다.**==
3. F3 QA 담당자는 시드 출력을 확인한다 → 로그인한 주소와 대조한다 → run 기록에 쓴 주소를 남긴다.

## Step detail

### F1 새 run 가입과 시드

- `bun run dev:seed-qa --run <run-id>`로 시작한다. 서버에서 소문자로 바꾼 뒤 `a–z`, `0–9`, `-`만 있는 1–32자인지 확인한다. 형식 밖이면 가입 전에 거절한다.
- 주소는 `qa-<persona>+<run-id>@qa.nabom.test`다. dev 서버에서 생성하고 도메인 밖 가입은 차단한다.
- ==**같은 dev 환경에서 run id는 한 번만 접수한다.**== 페르소나나 대소문자를 바꿔도 재사용할 수 없다. 가입이나 시드에 실패해도 접수는 유지한다.
- 가입에서 이메일을 검증됨으로 표시하고 일반 페르소나에 초대를 넣는다. 승상은 가입 행이 생긴 때부터 운영자로 판정한다. 세션을 받은 도구가 시드하며, 도중에 중단하면 완료 처리하지 않는다.

### F2 이번 run으로 로그인

- 테스트 계정 제목과 세 버튼 사이에 `run id` 입력란을 둔다. dev 화면에서만 `?run=`을 읽고 소문자로 바꿔 미리 채운다. 직접 입력한 id도 로그인할 때 소문자로 바꿔 찾는다. 자동 로그인하거나 마지막 id를 저장하지 않는다.
- id가 비면 버튼을 비활성화하고 `run id를 입력해 주세요.`를 한 줄로 표시한다. 요청 중에도 버튼을 비활성화한다. 안내 자리는 고정한다(D40). 키보드가 열려도 스크롤로 조작할 수 있다.
- 시드를 마친 계정에만 다시 로그인할 수 있다. 준비되지 않은 계정은 이유와 다음 행동을 해요체로 안내하며 화면에는 `실패` 등 금지어를 쓰지 않는다. 로그인할 때 가입하지 않는다.

### F3 run 기록에 실제 주소 남기기

- 시드 도구는 서버가 응답한 run id와 페르소나별 가입 이메일을 그대로 출력한다. `준비됨` 또는 `실패`를 페르소나별로 표시하고 실패가 있으면 0이 아닌 종료 코드로 끝난다.
- 로그인한 같은 세션의 `GET /v1/whoami`에서 `email`을 읽어 시드 출력과 대조한다. 일치한 주소만 실제 사용으로 기록한다.
- QA-E1 흐름별 기록에 run id, 사용한 이메일, 페르소나별 준비 결과, 확인하지 못한 항목을 적는다. 한 페르소나라도 시드를 못 마치면 run이 완료되지 않았다고 적는다. 인증 정보는 남기지 않는다.

## Acceptance

- F1: ==**다른 id로 가입한 같은 페르소나는 주소와 기록이 격리된다.**== 대소문자나 선택 목록이 달라도 같은 id의 동시 접수는 한 번만 된다. 가입 응답 세션으로 세 페르소나 모두 시드할 수 있다.
- F1 실패: id 누락·형식 오류·QA 도메인 밖 가입은 계정과 세션을 만들지 않는다.
- F2: 원격 Android Chrome에서 직접 입력과 대문자가 섞인 열기 주소로 로그인한다. dev의 같은 run에서는 가입한 승상만 운영자다. dev 진입 밖에서는 검증된 이메일이 운영자 목록과 정확히 일치해야 한다.
- F2 실패: 빈 id에서는 버튼이 비활성이다. 미등록 run, 미선택·미완료·실패 페르소나 및 옛 로그인·재설정 요청으로 계정이나 세션이 생기지 않는다.
- F3: 시험 서버가 시드의 두 번째 쓰기를 거절하면 종료 코드가 0이 아니고 해당 페르소나는 실패로 저장된다. 결과 보고 전에 도구를 중단하면 미완료 상태를 유지한다. 두 경우 모두 그 페르소나의 화면 로그인을 막는다. QA-E1 기록과 같은 세션의 이메일은 사람이 대조한다.
- 공통: QA 표지가 해당 dev 번들에만 있다. 공유 마이그레이션만 적용한 D1에는 QA 전용 테이블이 없다.

## Questions and assumptions

- 가정: QA 담당자가 id를 정한다. QA-E1 폴더 이름과 oshiz-qa의 ChronVer id(YYYY.MM.DD.N)는 증거와 외부 run을 가리키므로 가입 id로 쓰지 않는다. 연계한 oshiz-qa id는 따로 적는다.
- 가정: 기본은 세 페르소나다. `--only`에는 기존처럼 하나 이상을 쉼표로 구분해 넘긴다. 접수 후 추가할 수 없다. 실패 후에는 새 id로 시작한다.
- 가정: run은 만료되지 않는다. 시드는 실행일 또는 지정한 `--now`가 기준이다. 지난 계정, 세션, 기록은 그대로 둔다.
- 가정: 계정 주소의 유일 제약은 같은 페르소나의 중복만 막고 가입 전 접수는 보존하지 못한다. 빈 계정은 시드 기록이 없다. 기존 인증 필드는 목적이 다르고 새 사용자 필드에는 공유 스키마 변경이 필요하므로 접수와 준비를 dev D1에 따로 저장한다.

## Out of scope

- 운영 가입·Google 로그인·운영자 판정·웹 동작을 유지한다. 공용 합성 루트에는 QA 문자열 없는 판정 주입 자리만 추가한다.
- 기존 QA 계정의 이관과 과거 QA 기록 정리는 하지 않는다.

## Deliverables

- 제거: `QA_PERSONAS.email`, `QA_OPERATOR_EMAILS`, 로그인 중 가입하는 `ensure`, `/api/qa/reset`, `/api/qa/personas`, 인자 없는 시드 호출. 고정 주소 경로는 남기지 않는다.
- 전환: `/api/qa/login`, 세 버튼, `dev:seed-qa`, 문서의 curl 예에 id를 넘긴다. `qa-login.tsx`가 `?run=`을 읽고 공용 `loginSearch`는 유지한다.
- 저장: `POST /api/qa/runs`에서 `qa_runs`의 유일 id와 `qa_run_personas`의 선택을 한 D1 배치로 접수한다. 가입과 시드 결과는 하위 페르소나 경로를 쓰며, 결과는 같은 가입 세션으로만 등록한다.
- 마이그레이션: `packages/adapters/migrations-qa/`에 QA SQL을 둔다. `apps/api/wrangler.qa-migrations.jsonc`의 `d1_databases`에 `nabom-log-dev`만 바인딩하고 `migrations_dir`는 QA 폴더, `migrations_table`은 `qa_migrations`로 지정한다. `tools/deploy-dev.ts`에서 공유 마이그레이션을 적용한 뒤 그 설정으로 `d1 migrations apply nabom-log-dev --remote`를 실행한다. `tools/test-support/api.ts`에서 `startD1`에 `qa`를 넘기고, `tools/test-support/d1.ts`는 그 모드에서만 같은 QA SQL을 추가 적용한다.
- 가입: `packages/adapters/src/account-better-auth/qa.ts`의 가입 경로가 빠른 해시·검증 표시·일반 계정 초대를 이어받는다. `autoSignIn: false`를 유지한다. 가입 처리를 마친 뒤 내부 `signInEmail`로 세션을 발급해 가입 응답에 실어 준다.
- 운영자: `packages/application/src/ports/operator-emails.ts`의 목록을 `isOperator(email, verified) → Effect<boolean, StoreFailed>` 판정 포트로 바꾼다. `apps/api/src/app-layer.ts`에서 설정 이메일 정확 일치와 `Options`로 받은 추가 판정을 결합한다. 가입 심사와 `packages/application/src/account/plugin.ts`가 같은 판정을 쓴다.
- dev 판정: `apps/api/src/app-layer-qa.ts`에서 검증된 `qa-journey+<run>@qa.nabom.test`의 가입 행을 접수 기록과 대조해 추가 판정에 넘긴다. 시드 완료를 기다리지 않는다. `main.ts`와 공용 합성 루트에는 QA 패턴을 넣지 않는다.
- 검사: `packages/adapters/migrations/`만 적용한 테스트 D1에 `qa_` 테이블이 없고, QA 모드에서만 생성되는지 스키마를 검사한다. QA-E1 `notes.md` 대조는 `manual-review` 증거로 남긴다.
- 결정: `docs/design/decisions/decisions.json`의 D39를 run별 주소로 고치고 승상 원문을 적는다. 결정 표는 생성 경로로 갱신한다.
- 문서: `docs/agents/qa.md`에 QA-E1 `projects/nabom-log/<YYYY-MM-DD-topic>/<flow>/notes.md` 기록 지침을 더한다. `docs/design/service-v2/01-service-map.md` S24, `03-ux-writing.md`, `04-persona-qa.md`와 `docs/architecture/measurements/insights-latency.md`의 로그인 재현 명령을 새 절차에 맞춘다.
- 번들·문구: `tools/test/qa-absent.test.ts`의 `MARKERS`에 `/api/qa/runs`와 dev 입력란·안내·거절 문구를 더한다. 새 화면 문구에는 기존 `copy-denylist`를 적용한다.

## Materials

- 승상 원문 중계 Buzz `7a04c733`, HIR의 run별 가입·기록 규칙 `dacc7cd3`.
- 나봄로그 D39·D40, `docs/agents/qa.md` QA-E1, 운영 번들 검사. dev와 운영 D1은 분리돼 있으나 앱 마이그레이션 경로는 같다.
- oshiz-qa `docs/qa-standard/tester.md` §2·§4, `packages/domain/src/ids.ts`. QA-D1·QA-E1과 ChronVer 형식을 확인했다. 주소 발급 사례는 없다.
- forca memory의 `QA 계정`, `테스트 이메일`, `run id`, `QA-D1`: 원격 Android 지침 `MEM-VIV-2612-0940-2`. 관련 주소 발급·리셋 기록은 없다.
- lost-tech `G1`: 저장소 중복 방지. `I8`: 기존 에이전트 계정 선택. 둘 다 이메일 발급 사례는 아니다.
- 승상 발화 코퍼스, 지시 인덱스, bibliotheca `catalog`·`views`, Inside 져니·고고학 검색에 관련 사례가 없다. 팀 위키 검색은 `WIKI_DENIED`였다.

Approved: journey 2026-12-09T06:58:58Z — "clean plan review: round 3 approve, no open blocker (review 01M9CSDZ38C95KZPDGESNRYZCD)" (delegated to orchestrator nabom-owner under policy sha256:34e79fc08e73ab6924bafec81f0eb51c6ff12b20e7b18a0ef0eea3542122e881 after review 01M9CSDZ38C95KZPDGESNRYZCD) (code tree c5f30e84eb494d0f0a5f397035ac4ae93b0c196e) (brief sha256:3345f34036d14a69451b2b3e6f919ece9904b669838a425200591f43166a7a4c)
