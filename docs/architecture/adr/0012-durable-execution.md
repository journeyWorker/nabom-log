# 0012. durable 실행: `pending`, Workflows, Cron

상태: 제안(2026-11-25에 고침). 근거: "durable"의 뜻은 지정. journey가 이 ADR의 읽기를 확인했다(2026-11-25): "그리고 durable 은.. 뭐 너가 해석한게 맞아. durable object 를 써도 되긴하지만." 방법(Workflows, Cron, `pending`)은 제안.

## 맥락

"durable"은 두 가지로 읽힌다.

- Cloudflare의 Durable Objects를 쓰라는 뜻.
- 받은 일은 process가 죽어도 잃지 않는다는 성질.

journey가 뒤의 뜻을 확인했다. 이 ADR의 앞 판에서는 가정이었다. 앞의 뜻(Durable Object)은 금지가 아니라 허용된 선택지다.

effectrum은 뒤의 뜻으로 쓴다. adapter는 guarantee(`durability`, `delivery`, `consistency`)를 선언하고 module은 필요한 것을 선언하며, 조립 때 맞는지 본다. 규모는 profile로 적는다: T0은 아무것도 durable하지 않은 한 process, T1은 한 node에 durable store다. 작은 앱도 계약은 같고 adapter만 단순하다(`effectrum/docs/design/scale.md`). kernel의 Outcome은 `done`과 `pending` 둘이고, 지금 끝나지 않는 일은 handle을 돌려준다(`effectrum/docs/design/kernel.md`).

Durable Object를 지금 저장에 쓰지 않는 이유는 [0007](0007-d1-drizzle-storage.md)에, 쓰게 될 때의 순서(hint 채널이 먼저)는 [0016](0016-runtime-and-alternatives.md)에 있다.

Cloudflare에서 "나중에 끝내는" 장치는 셋이다 `[확인: 2026-11-24]`.

- Workflows: 여러 step, step마다 재시도, 상태 보존. 무료는 하루 3,000 step, step당 CPU 10 ms, 상태 보존 3일. https://developers.cloudflare.com/workflows/reference/limits/
- Queues: message 전달. 무료는 하루 10,000 operation, 보존 24시간. https://developers.cloudflare.com/queues/platform/pricing/
- Cron Trigger: 주기 호출. 계정당 5개(무료).

## 결정

1. **profile은 T1이다.** 배포의 app 정의에서 in-memory adapter를 거절한다. test의 app 정의만 T0이다.
2. **published port는 version 1부터 `Call`, `Outcome`, `Page`를 갖는다.** 지금 쓰지 않아도 모양에 있다. 나중에 넣으면 계약이 깨진다.
3. **지금 끝나지 않는 일은 `pending`으로 답한다.** command는 자기 표에 "할 일" 행을 쓰고 commit한 뒤 `Jobs.start`를 부르고 handle을 돌려준다. 받았다는 답은 D1 commit 뒤에 나간다. 반응의 원천은 commit된 행이다. `Jobs.start`를 놓치면(Worker가 그 사이에 죽으면) Cron이 끝나지 않은 행을 다시 시작한다. event-driven 구조에서 이 행이 운영 사실이다([0004](0004-journal-and-projections.md)).
4. **`Jobs` port 하나가 뒤에서 도는 일을 맡는다.** adapter `runtime-cloudflare`가 Workflows로 구현한다. Workflow instance의 id는 일의 id다(같은 일을 두 번 시작하지 않는다). 어느 Workflow와 주기 일이 있는지는 plugin의 `jobs` 기여가 정한다([0002](0002-kernel-and-modules.md)).
5. **Workflow는 다섯이다.**

| Workflow | 시작하는 것 | 하는 일 |
|---|---|---|
| `FileFeedback` | `app`의 제보 command | GitHub issue를 만들고 번호를 저장한다([0013](0013-feedback-to-github.md)) |
| `BuildExport` | `data`의 내보내기 command | 번들을 R2에 만든다([0014](0014-backup-export.md)) |
| `ApplyImport` | `data`의 `imports.apply`(미리보기의 digest와 함께 부른 것) | `Restorers` slot에 낸 `restore` command를 차례로 부른다. 한 문장의 bound parameter가 100개까지라 행을 나눠 쓴다([0007](0007-d1-drizzle-storage.md)) |
| `RebuildProjections` | 운영자, 주간 비교의 불일치 | journal을 접어 projection을 다시 만든다 |
| `PurgeAccount` | 계정 삭제 command | 그 사람의 projection·운영 표·`auth_*` 행, R2 객체, journal 행을 지운다. journal 행은 `purges` 표식을 먼저 쓴 뒤에 지운다([0004](0004-journal-and-projections.md)) |

6. **Workflow의 step은 port의 method를 부른다.** step 안에 업무 규칙을 쓰지 않는다. 각 호출은 idempotency key `<UUIDv7>/<step>`을 가져서 다시 해도 한 번만 적용된다. UUIDv7은 일의 id에서 온다. 표면이 받는 key는 UUIDv7뿐이고 `/`가 붙은 key는 Workflow만 만든다([0003](0003-one-declaration-three-surfaces.md) 결정 10).
7. **주기 일은 Cron Trigger 하나다.** 하루 1회. `Scheduler` port가 받아 차례로 한다: 붙이지 않은 업로드 정리, 보존 기간(90일)이 지난 idempotency 기록 지우기([0007](0007-d1-drizzle-storage.md)), 끝나지 않은 작업 행(제보, 내보내기, 가져오기, 계정 삭제) 다시 시작, (일요일) 주간 백업과 재생 비교. 만든 지 89일이 넘은 작업 행은 다시 시작하지 않고 실패로 남긴다. 그 step의 key가 만료돼 `OPERATION_EXPIRED`가 되기 때문이다.
8. **Cron이 하는 일은 또뚱이의 기록을 바꾸지 않는다.** 자정 이월, 자동 함, 쉬는 기간 자동 종료는 없다. journal에 system actor의 event가 생기지 않는다.
9. **Saga는 없다.** plugin 둘을 함께 바꾸는 쓰기가 없다. 가져오기(`ApplyImport`)는 plugin마다 `restore`를 차례로 부르고, 실패하면 그 자리에서 다시 한다(보상하지 않는다).

## 받치는 기능

feedback-report, backup-export, backup-restore, 사진 정리(day-photo), "적은 기록은 사라지지 않는다".

## 버린 옵션

| 옵션 | 지금 | 이유와 근거 | 다시 볼 조건 |
|---|---|---|---|
| Durable Object를 저장이나 실행에 쓰기 | 지금은 안 씀(허용된 선택지) | journey: "durable object 를 써도 되긴하지만." 저장은 D1로 된다([0007](0007-d1-drizzle-storage.md)). 실행은 Workflows가 재시도와 상태를 준다 | [0016](0016-runtime-and-alternatives.md)의 조건. 먼저 오는 것은 열린 기기에 head를 미는 hint 채널이다 |
| Cloudflare Queues | 안 씀 | 여러 step과 재시도는 Workflows가 한다. 무료의 보존이 24시간이라 하루 넘게 막힌 일을 잃는다. 같은 일을 하는 port는 하나다 | 초당 여러 건의 fan-out이 생긴다 |
| `ctx.waitUntil`로 요청 뒤에 처리 | 안 씀 | 재시도가 없고 Worker가 끝나면 잃는다. durable하지 않다 | — |
| Durable Object의 alarm | 지금은 안 씀 | 객체당 alarm 하나이고 at-least-once다(https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/). Workflows가 같은 일을 선언적으로 한다 | 사람마다의 예약 일이 생긴다 |
| D1의 작업 표를 Cron이 훑기만 | 안 씀 | 재시도 간격과 step 상태를 직접 써야 한다. Cron은 멈춘 것을 다시 시작하는 안전망으로만 쓴다 | Workflows의 무료 한도에 닿는다 |
| 제보와 내보내기를 요청 안에서 끝내기 | 안 씀 | GitHub가 죽으면 제보를 못 받는다. CPU 10 ms를 넘는다 | — |
| Effect의 workflow와 cluster module | 안 씀 | Cloudflare Workflows가 플랫폼의 것이다. 두 실행 엔진을 두지 않는다 | Cloudflare 밖으로 옮긴다 |

## 결과

- 좋아지는 것: 밖의 서비스가 죽어도 또뚱이의 동작은 받는다. 다시 해도 한 번만 적용된다.
- 치르는 것: `pending`으로 답한 일은 화면이 상태를 다시 물어야 한다(보냄, 전달됨).
- 치르는 것: Workflows의 상태 보존이 3일(무료)이다. 그보다 오래 걸리는 일은 D1의 행이 정본이고 Cron이 다시 시작한다.
- 내부에 Workflows, D1, Cron의 선례가 없다(팀 관례 조사(비공개 자료)의 Cloudflare 상속 항목).

## journey가 정할 것

- "durable"의 뜻에는 남은 결정이 없다(지정).
- 뒤에서 도는 일을 Workflows로 하는 것에 동의하는가. Workers 밖으로 옮기면([0016](0016-runtime-and-alternatives.md)) 이 ADR을 다시 쓴다.

## 확인하지 못한 것

- Effect 프로그램을 Workflow의 step 안에서 돌릴 때의 CPU 시간(step당 10 ms).
- Workflow class와 `fetch` handler가 한 Worker에서 같은 Layer를 나누는 방법. 증분 2에서 정한다.
