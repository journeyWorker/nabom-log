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
- 도구는 가입 응답의 세션으로 시드한다. 페르소나는 가입 후 시드 완료 또는 실패 상태로 끝난다. 도중에 중단하면 완료 처리하지 않는다.

### F2 이번 run으로 로그인

- 테스트 계정 섹션 제목과 세 버튼 사이에 `run id` 라벨과 입력란을 둔다. `/login?run=<run-id>`로 열면 입력란을 미리 채운다. 자동 로그인하거나 마지막 id를 기기에 저장하지 않는다.
- id가 비면 버튼을 비활성화하고 “run id를 입력해 줘.”를 한 줄로 표시한다. 요청 중에도 버튼을 비활성화한다. 안내와 오류는 고정 자리를 쓰고 응답으로 버튼을 밀지 않는다(D40). 키보드가 열려도 스크롤로 모든 조작에 닿는다.
- 시드를 마친 계정으로만 로그인할 수 있다. 같은 run에 다시 들어갈 수 있다. run이나 준비된 페르소나가 없으면 안내 자리에 이유를 표시한다. 로그인 중에 가입하거나 다른 주소로 접속하지 않는다.

### F3 run 기록에 실제 주소 남기기

- 시드 도구는 서버가 응답한 run id와 페르소나별 가입 이메일을 그대로 출력한다. `준비됨` 또는 `실패`를 페르소나별로 표시하고 실패가 있으면 0이 아닌 종료 코드로 끝난다.
- 로그인한 같은 세션의 `GET /v1/whoami`에서 `email`을 읽어 시드 출력과 대조한다. 일치한 주소만 실제 사용으로 기록한다.
- QA-E1 흐름별 기록에 run id, 사용한 페르소나별 이메일, 준비 결과, 확인하지 못한 항목을 적는다. 실패한 run은 실패로 적고 인증 정보는 남기지 않는다.

## Acceptance

- F1: ==**다른 id로 가입한 같은 페르소나는 주소가 다르고 서로의 새 기록을 볼 수 없다.**== 같은 id를 재사용하면 거절된다. 대소문자만 다른 동시 요청도 하나만 접수한다.
- F1 실패: `--run` 없는 시드와 형식 밖 id는 가입 전에 막힌다. QA 가입 경계에 도메인 밖 주소를 주면 거절된다. 계정과 세션은 생기지 않는다.
- F2: 원격 Android Chrome에서 직접 입력과 열기 주소 모두로 로그인한다. 같은 run에서 승상만 운영자다. id가 비면 버튼은 비활성이다.
- F2 실패: 미등록 run, 미선택·미완료·실패 페르소나와 옛 로그인·재설정 요청은 거절된다. 계정과 세션은 생기지 않는다.
- F3: 계정 이메일, 시드 출력, run 기록의 주소가 일치한다. 실패가 있으면 종료 코드가 0이 아니며 그 페르소나와 run이 실패로 기록된다.
- 공통: 기존 표지와 새 QA 경로·문구는 해당 dev 번들에서 보이고, 운영 Worker와 웹 번들에서는 보이지 않는다.

## Questions and assumptions

- 가정: QA 담당자가 id를 정한다. QA-E1 폴더 이름과 oshiz-qa의 ChronVer id(YYYY.MM.DD.N)는 증거와 외부 run을 가리키므로 가입 id로 쓰지 않는다. 연계한 oshiz-qa id는 따로 적는다.
- 가정: 기본은 세 페르소나다. `--only`에는 기존처럼 하나 이상을 쉼표로 구분해 넘긴다. 접수 후 추가할 수 없다. 실패 후에는 새 id로 시작한다.
- 가정: run은 만료되지 않는다. 시드는 실행일 또는 지정한 `--now`가 기준이다. 지난 계정, 세션, 기록은 그대로 둔다.
- 가정: 기존 dev D1에만 접수와 준비 상태를 저장한다. 계정 주소의 유일 제약으로는 페르소나가 다른 동시 접수를 막을 수 없다.
- 가정: QA 운영자 판정은 dev 진입에서만 넓히고 공용 판정에서는 QA 주소를 모른다.

## Out of scope

- 운영 가입, Google 로그인, 운영 Worker와 웹은 바꾸지 않는다.
- 기존 QA 계정의 이관과 과거 QA 기록 정리는 하지 않는다.

## Deliverables

- 제거: `QA_PERSONAS.email`, `QA_OPERATOR_EMAILS`, 로그인 중 가입하는 `ensure`, `/api/qa/reset`, `/api/qa/personas`, 인자 없는 시드 호출. 고정 주소 경로는 남기지 않는다.
- 전환: `/api/qa/login`, 세 페르소나 버튼, `dev:seed-qa`, QA 문서의 curl 예에 id를 넘긴다. 열기 주소는 `?run=`을 쓴다.
- 저장: dev 전용 `qa_runs`에 id를 유일 키로 접수하고 `qa_run_personas`에 선택과 상태를 기록한다. 공유 마이그레이션에 넣지 않는다. 접수는 `POST /api/qa/runs`에서 한다. 가입과 시드 결과는 그 아래 페르소나 경로에서 처리하고 결과는 가입 응답의 세션으로만 제출한다.
- 운영자: dev 진입에서 등록된 `journey`만 QA 운영자로 판정한다. 공용 `isOperator`에는 QA 규칙을 두지 않는다.
- 결정: `docs/design/decisions/decisions.json`의 D39를 run별 주소로 고치고 승상 원문을 적는다. 결정 표는 생성 경로로 갱신한다.
- 문서: `docs/agents/qa.md`에 QA-E1의 `projects/nabom-log/<YYYY-MM-DD-topic>/<flow>/notes.md`와 기록 필드·확인 절차를 적는다. `docs/design/service-v2/01-service-map.md` S24, `03-ux-writing.md`의 dev 로그인 문구, `04-persona-qa.md`의 계정·진입 절차를 맞춘다.
- 번들: `tools/test/qa-absent.test.ts`의 `MARKERS`에 `/api/qa/runs`와 입력란·안내·거절 문구를 더한다.

## Materials

- 승상 원문 중계 Buzz `7a04c733`, HIR의 run별 가입·기록 규칙 `dacc7cd3`.
- 나봄로그 D39·D40, `docs/agents/qa.md` QA-E1, 운영 번들 검사. dev와 운영 D1은 분리돼 있으나 앱 마이그레이션 경로는 같다.
- oshiz-qa `docs/qa-standard/tester.md` §2·§4, `packages/domain/src/ids.ts`. QA-D1·QA-E1과 ChronVer 형식을 확인했다. 주소 발급 사례는 없다.
- forca memory의 `QA 계정`, `테스트 이메일`, `run id`, `QA-D1`: 원격 Android 지침 `MEM-VIV-2612-0940-2`. 관련 주소 발급·리셋 기록은 없다.
- lost-tech `G1`: 저장소 중복 방지. `I8`: 기존 에이전트 계정 선택. 둘 다 이메일 발급 사례는 아니다.
- 승상 발화 코퍼스, 지시 인덱스, bibliotheca `catalog`·`views`, Inside 져니·고고학 검색에 관련 사례가 없다. 팀 위키 검색은 `WIKI_DENIED`였다.
