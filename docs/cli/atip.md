# nabom과 atip/2

nabom CLI는 atip/2, 2.0판을 L2로 따른다. 명령은 contract의 operation spec을 접어서(`apps/cli/src/tool.ts`의 `buildTool`) 만들고, 해석과 envelope는 `@monotide/atip`의 `runCli`가 한다. CLI에는 use case가 없다. 같은 operation을 HTTP로 부른다. 서버 주소는 환경 변수 `NABOM_URL`이고, 없으면 `apps/cli/src/server.ts`의 `DEFAULT_SERVER`다.

`--json`이 없으면 `apps/cli/src/envelope.ts`가 같은 envelope를 사람이 읽는 글로 옮긴다. `data`는 `key: value` 줄로 표준 출력에, 오류와 `next:` 줄은 표준 오류에 낸다. `--help`와 `--version`의 글은 atip의 것이다.

## 검사 장치

`bun run check:atip`(`tools/check-atip.ts`)이 atip 검사기를 돌린다.

1. `bun build --compile`로 `nabom` 바이너리를 만든다. 위치는 `$RUNNER_TEMP`, 없으면 `$TMPDIR` 아래의 임시 폴더다.
2. API를 한 프로세스 안에서 18787 포트로 띄우고 시험 항목 몇 개를 넣는다(`tools/test-support/api.ts`).
3. `@monotide/atip-check@0.30.0`을 `--level L2`로 돌린다. 기본은 interface 모드이고, 통과 못 한 MUST가 있으면 exit 1이다. `--deep`을 붙이면 L2의 모든 검사를 돈다(손으로 돌릴 때만).
4. 통과한 검사 수와 실패한 검사의 id와 이유를 찍고, 검사기의 exit code로 끝난다.

fixture는 `docs/cli/atip-fixture.ci.json`이다. `NABOM_URL`은 위 포트를 가리킨다. `status`, `skills.get`, `trial-item.list`의 `ok` 요청, `trial-item.list`의 `paged` 요청, 값이 빠진 `skills.get`의 `missingValue` 요청이 있고, 오류 목록은 `schema`에서 읽는다(`from-schema`).

interface 모드의 verdict는 "interface checks passed"이고 "L2를 충족했다"가 아니다. 나머지 검사는 `--deep`에서만 판정된다. SHOULD 검사 `L1.names`는 실패한다. 명령의 명사가 단수이기 때문이다.

시나리오 `app.cli.03`이 이 검사를 돌려 exit 0을 확인한다.

## 기록을 다루는 명령

기록을 읽고 쓰는 명령은 환경 변수 `NABOM_TOKEN`의 token으로 서버를 부른다. token이 없으면 서버를 부르지 않고 `AUTH_REQUIRED`(종료 코드 2)로 끝나며, token은 앱의 설정에서 만든다. 쓰기는 `--idempotency-key`의 재시도 키를 `Idempotency-Key`로 보내고, 주지 않으면 CLI가 UUIDv7을 만들어 성공한 답과 거절이 아닌 실패 답(`--json`은 `meta.x-idempotency-key`)에 보인다.

되돌릴 수 없는 명령(일정 삭제, 반복 멈추기, 회차 제외, 루틴 보관, 스티커 떼기, 감정 지우기, 복원 적용)은 atip의 destructive 교환(ATIP-0041)을 그대로 따른다. `--commit` 없이 실행하면 서버를 부르지 않고 `data.committed: false`, `data.planDigest`, `data.effects`를 보이며 종료 코드 0이다. `meta.next`의 첫 step이 `commit`과 `planDigest`를 담는다. 다른 digest는 `PLAN_STALE`(종료 코드 2)이고 아무것도 보내지 않는다. `--yes` 같은 다른 승인은 없다. 실행한 결과는 `data.result`에 서버의 문서가 든다. 복원 적용에서 앱의 미리보기가 준 확인 번호는 `--confirmation`이다(`--plan-digest`는 atip의 것이라 쓰지 않는다). fixture에는 token이 필요 없는 요청만 있다.

## atip/1에서 바뀐 명령과 option

| 전 | 지금 |
| --- | --- |
| 쓰기의 `--operation KEY` | `--idempotency-key KEY` |
| `plan-series delete <ID>` | `plan-series stop <ID>` |
| `rest-period create` | `rest-period add` |
| `skills show` | `skills get <ID>`, 목록은 `skills list` |
| `plan-item create`, `plan-item attach`의 `--parent JSON` | `--under JSON` |
| `occurrence … <SERIES_ID> <DAY>` | `occurrence … <ID> <DAY>` (ID는 반복의 id) |
| `emotion delete --today DAY` | 없다. 오늘은 nabom이 넣는다 |
| `schema plan-item move` | `schema plan-item.move`, 찾기는 `schema --search` |
| `list --sort JSON` | `list --sort PATHS`. 쉼표로 나열하고 내림차순은 `-field`다. `-`로 시작하면 `--sort=-on,name`처럼 붙여 쓴다 |
| `list --include RELATION` | `list --include JSON`, 예: `--include '{"moods":{}}'` |
| 펼칠 관계가 없는 collection의 `list --include` | 없다 |
