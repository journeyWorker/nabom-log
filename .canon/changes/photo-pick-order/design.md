# 데이터 계약안: 고른 사진의 순서와 자리

brief: `.canon/changes/photo-pick-order/brief.md`. 코드 위치는 `public/main` 1730d438 기준이다.

## 1. 지금 동작

순서

- 서버는 붙이는 순간 그날의 `max(order)+1`을 준다(`packages/domain/src/record/decide.ts:252-269`). 값은 `photos.position` 열(`packages/adapters/src/sql-d1/schema/record.ts:38-50`)과 사건 `record/PhotoAttached`의 `order`(`packages/domain/src/record/events.ts:27`)에 남는다.
- 파일 업로드는 세 장까지 동시에 가고 붙이기는 outbox `seq` 차례로 하나씩 간다. 실패한 사진은 건너뛰고 뒤 사진을 붙인다(`apps/web/src/shared/outbox/outbox.ts:312`, `360-404`). 그래서 실패한 사진은 나중에 뒤 번호를 받는다.
- 화면은 `order`로 세운다(`apps/web/src/entities/day-record/model/overlay.ts:121-128`, `packages/domain/src/insights.ts:153,201`, `packages/adapters/src/sql-d1/insight-reader.ts:173,191`). 대기 중인 붙이기는 같은 규칙으로 화면에서 번호를 받는다(`overlay.ts:60-61`, `78-99`).
- 줄이는 중인 칸은 컴포넌트 상태의 장수만큼 격자 끝에 그린다(`apps/web/src/entities/day-record/model/use-add-photos.ts:80-104`, `ui/photo-diary/photo-grid.tsx:89-115`).

자리

- `newId`는 파일을 읽기 전에 만들지만, 기기 저장은 그 파일을 다 읽은 뒤에 한다(`apps/web/src/shared/outbox/photo-intake.ts:74-97`). 읽지 못하면 아무것도 남지 않는다(`78-87`).
- 줄이기에 실패하면 담아 둔 원본을 지운다(`photo-intake.ts:124-129`). 다시 할 수 있는 원본은 메모리에만 있다.
- 사진 id는 같은 ms 안에서 난수라 만든 순서가 보존되지 않는다(`apps/web/src/shared/lib/ids.ts:2-14`). 재개는 id 순서로 돈다(`photo-intake.ts:164`).

## 2. 순서 값을 어디에 둘지

권장: 기기가 고를 때 순서 값을 정하고, 붙이기 요청의 선택 항목 `order`로 보낸다. 서버는 지금의 `position` 열과 사건의 `order`에 그대로 넣는다. 새 열과 migration이 없다.

| 안 | 버린 이유 |
| --- | --- |
| 새 열(`photos.picked_order`, NULL 허용, 더하기 migration)을 두고 `coalesce(picked_order, position)`로 정렬 | 옛 앱의 사진은 값이 비어 작은 `position`으로 정렬되어 새 사진 앞에 선다. 막으려면 서버가 새 열을 늘 채워야 하고, 그러면 `position`은 쓸 곳이 없다. 조회 세 곳, 화면 규칙, 사건이 두 값을 다뤄야 한다. 서버를 되돌리면 도착 순서로 돌아간다 |
| 사진 id(UUIDv7)로 정렬 | 같은 ms의 id는 순서가 없다. 이미 올라간 사진의 앞뒤가 `position`과 달라진다. 다른 사진으로 바꿔 넣으면 id가 바뀐다 |
| 서버가 업로드 도착 순서나 자리 예약 요청으로 정함 | 업로드는 동시에 가고 실패하면 늦게 닿는다. 예약은 연결이 있어야 해서 연결 없이 고른 사진에 쓸 수 없다 |
| 앞 사진이 붙을 때까지 뒤 사진을 세움 | 한 장이 실패해도 나머지는 붙는다는 `app.photo.09`가 깨진다. 읽지 못한 사진과 두 번 고른 경우는 풀리지 않는다 |
| 정수 사이에 끼우고 뒤 번호를 밀기 | 이미 올라간 사진의 값을 고치는 사건이 새로 필요하다 |

## 3. 순서 값

```
known = 기기가 아는 그날의 가장 큰 order(Date.now() + 24시간을 넘는 값은 뺀다)
        (읽어 둔 photos.list 결과, outbox의 photos.attach input, photoSlots 행)
at    = max(Date.now(), 이 창에서 마지막으로 준 값 + 1, known + 1)
        (마지막으로 준 값도 Date.now() + 24시간을 넘으면 뺀다)
i번째 자리 = at + i
```

- epoch ms 크기의 양의 정수다. JavaScript 안전 정수와 SQLite `integer` 범위 안이다.
- 이 change 전의 사진은 1부터의 작은 정수라 새 값보다 늘 작다. 기존 행을 고치지 않는다.
- `known` 때문에 시계가 느린 기기에서 고른 사진도 그 기기가 아는 사진 뒤에 선다. 시계가 24시간 넘게 느리면 맞는 값도 `known`에서 빠져 그렇지 않을 수 있다. 서버에서 읽은 목록은 sync 층이 query cache에서 뽑아 `pickPhotoIntake`에 넘긴다. outbox와 자리 행은 자리 트랜잭션 안에서 읽는다.
- 옛 앱이 값 없이 붙이면 서버가 `max+1`을 준다. 그날에 새 값이 있으면 그 바로 뒤가 된다.
- `order`는 앞뒤를 비교하는 데만 쓴다. 화면의 `n번째`는 지금처럼 배열 위치에서 낸다(`photo-grid.tsx:92`).
- 값이 같으면 id로 정한다. `insight-reader.ts:173,191`, `insights.ts:153,201`, `overlay.ts:126-127`의 정렬에 id를 더한다. 동점은 다른 기기의 같은 ms, 복원한 기록, 전환기의 옛 앱에서 생긴다. 새 묶음의 첫 장(T)만 붙은 때 옛 앱이 붙이면 T+1을 받아 둘째 장(T+1)과 겹치고, 옛 앱 사진이 묶음 사이에 낄 수 있다.

### 상한

서버는 `order`가 서버 시각 + 24시간을 넘으면 값 없는 요청처럼 `max+1`을 준다. 거절하지 않는다.

- idempotency key의 시계 검사(`packages/adapters/src/sql-d1/commit.ts:129-135`)는 key를 만든 시각만 본다. key는 줄이기가 끝날 때, `order`는 고를 때 만들기 때문에(`outbox.ts:158`) 그 검사가 `order`를 막아 주지 않는다.
- 24시간은 그 key 검사가 허용하는 폭과 같다. 쓰기가 받아지는 시계의 값은 순서로도 받는다.
- 상한이 없으면 안전 정수 끝의 값 하나 때문에 그날의 다음 `max+1`이 실패한다.
- 상한 안에서 앞선 시계의 값은 그대로 저장된다. 이 기기가 그 사진을 읽은 뒤에 고른 사진은 `known` 덕에 뒤에 선다.

## 4. 서버와 계약

| 곳 | 바꾸는 것 |
| --- | --- |
| `PhotoAttach`(`packages/contract/src/record.ts:66`) | `order`: 선택, 양의 안전 정수 |
| `attach-photo` 명령(`decide.ts:73-78`, `252-269`) | `order = command.order ?? max+1`. 이미 그날에 붙은 사진의 요청은 지금처럼 아무것도 바꾸지 않는다(`255-256`) |
| `photos.attach` 처리(`packages/application/src/record/plugin.ts:279-294`) | 상한 안의 `order`만 명령에 넘긴다. 시각은 Effect `Clock`에서 읽는다 |
| 서버 표와 migration | 없음. 사건 스키마도 그대로다 |
| 파일 업로드 `POST /v1/photos`(`apps/api/src/edge-http/photo-files.ts:64-109`) | 그대로. 순서는 붙일 때만 정한다 |
| `order` 설명(`record.ts:270-271`, `packages/domain/src/record/state.ts:46`) | 앞뒤만 뜻하는 값이라고 고치고 `bun run gen`으로 생성물을 갱신한다 |

### 동시 업로드에서 순서가 정해지는 곳

| 시점 | 순서에 주는 영향 |
| --- | --- |
| 기기에서 고를 때 | 여기서 정해진다 |
| 파일 읽기, 줄이기, 업로드 세 장 동시(`outbox.ts:360-362`) | 없음 |
| 붙이기 요청(`outbox.ts:363-404`) | 요청의 `order`를 그대로 쓴다. 다시 보낼 때도 저장된 input과 key가 같다 |
| 값 없는 요청 두 개가 동시에 닿음 | journal `seq` 충돌로 다시 계획해 `max`를 새로 읽는다(`commit.ts:99-107`, `204-217`) |

## 5. 기기 저장(Dexie)

`connectStore`에 3판을 더한다(`apps/web/src/shared/outbox/db.ts:134-141`). 더하는 것은 표 하나이고 upgrade 함수는 없다.

```ts
store.version(3).stores({ photoSlots: "id" });

interface PhotoSlotRow {
  readonly id: string;        // 사진 id
  readonly day: string;
  readonly order: number;
  readonly original: boolean; // photoIntake에 원본 행이 있어야 하면 true
  readonly failed?: "read" | "format" | "size" | "storage" | "other";
}
```

새 코드는 `original`과 `photoIntake` 행을 늘 한 트랜잭션에서 함께 바꾼다. 그래서 `original: true`인데 원본 행이 없으면 다른 판의 코드가 그 원본을 처리한 것이다.

`photoIntake`와 그 `input`(`db.ts:76-81`)에는 `order`를 넣지 않는다. 옛 앱이 이 행을 처리해도 모르는 항목을 서버에 보내지 않게 하려는 것이다. `order`는 줄이기가 끝난 뒤 `enqueueReducedPhoto`(`outbox.ts:147-174`)의 트랜잭션에서 자리 행을 읽어 outbox input에 넣는다.

### 상태 전이

| 일 | `photoSlots` | `photoIntake` | `photos`, `outbox` |
| --- | --- | --- | --- |
| 고름 | N행을 한 트랜잭션으로 추가(`original: false`) | | |
| 읽기 성공 | `original: true` | 원본 추가 | |
| 읽기 실패, 40초 초과 | `failed: "read"` | | |
| 원본 저장 실패 | `failed: "storage"`. 원본은 이 세션의 메모리에만 있고 다시 하면 같은 `order`를 쓴다 | | |
| 줄인 사진 저장 실패(`photo-intake.ts:135-138`) | `failed: "storage"` | 남김 | |
| 줄이기 성공 | 삭제 | 삭제 | 사진과 붙이기 command 추가(`order` 포함). 모두 한 트랜잭션 |
| 줄이기 실패: 형식, 크기 | `failed`, `original: false` | 삭제 | |
| 줄이기 실패: 알 수 없음 | `failed: "other"` | 남김 | |
| 띠나 칸 안내의 `닫기` | 그대로 | 그대로 | |
| 칸 안내의 `지우기`를 확인 | 삭제 | 삭제 | |
| `다시 해보기`, 원본 있음 | `failed` 지움 | 그대로 다시 줄임 | |
| `다시 해보기` 뒤 새로 고름 | 채운 실패 행을 지우고 그 `order`로 새 행 | 새 원본 | |
| 같은 id의 사진이 대기 중이거나 붙어 있음 | 삭제 | | |
| 그 사진 떼기 | 같은 id의 행 삭제 | | |

### 적는 시점과 잠금

- 고른 이벤트 안에서 행 잠금 요청, 자리 트랜잭션 생성, 파일 읽기 시작을 이 차례로 하고 앞의 둘을 기다리지 않는다. 고른 직후 읽기를 시작하는 지금 방식(`photo-intake.ts:199-202`)을 지키기 위해서다. 늦게 읽으면 갤럭시에서 파일 읽기가 실패할 수 있다. 읽은 결과를 저장하는 것은 자리 트랜잭션이 끝난 뒤다.
- 자리 트랜잭션도 `keepWithin`(`apps/web/src/shared/outbox/keep-within.ts:5-43`)으로 묶는다. 얼어 있는 창 때문에 저장소가 답하지 않아도 원본 저장이 끝없이 기다리지 않는다.
- 지금처럼 행 잠금(`photo-intake.ts:39-58`)을 쥔 자리는 재개가 건드리지 않는다.
- 자리 저장이 실패하거나 시간이 지나면 `order`를 메모리에 두고 지금 흐름대로 읽고 올린다. 이때 `known`은 query cache 값만 쓴다. 앱을 다시 켜면 그 사진은 `order` 없이 붙는다.

### 재개

위에서부터 먼저 맞는 규칙을 적용한다.

1. 같은 id가 `outbox`의 붙이기나 `photos`에 있는 자리 행: 삭제한다.
2. `original: true`인데 원본 행이 없는 자리 행: 알림 없이 삭제한다. 되돌린 판이 그 원본을 처리한 경우다.
3. 원본이 있고 `failed`가 없는 행: 이어서 줄인다. `failed`인 행은 원본이 있어도 자동으로 다시 하지 않는다.
4. `original: false`이고 `failed`가 없고 잠금이 빈 행: `failed: "read"`로 바꾸고 결과를 알린다. 알림은 지금 길로 뜬다(`apps/web/src/shared/sync/sync.tsx:308-356`).
5. 자리 행이 없는 `photoIntake` 행(갱신 전에 담은 것): 지금처럼 처리하고 `order` 없이 붙인다.

`navigator.locks`가 없으면 지금의 대체 길(`photo-intake.ts:166-171`, `176`)을 따른다.

### 화면

- 격자는 그날의 사진(`use-reads.ts:203-223`)과 자리 행을 `(order, id)`로 합쳐 그린다. 같은 id가 양쪽에 있으면 사진을 그리고 자리 행을 지운다. `original: true`인데 원본 행이 없는 자리는 같은 읽기 트랜잭션에서 걸러 그리지 않는다.
- 자리 행은 그날 사진의 첫 읽기와 함께 기다린다. 지금 `photos.status`와 `day.status`를 보는 조건(`photo-diary.tsx:55-60`)에 자리 읽기를 더한다. 시작 때 `picked`처럼 미리 읽는다(`hooks.ts:19-40`). 저장소가 그 대기 시간 안에 답하지 않으면 자리 없이 그리고, 그 방문 동안은 늦게 온 행을 끼워 넣지 않는다.
- 끝에 붙이던 도는 칸(`photo-grid.tsx:101-115`)은 자리 행으로 바꾼다. `n/m`은 지금처럼 첫 줄이는 중 칸에 둔다(`photo-grid.tsx:108-112`, D83).
- `commandOf`의 `photos.attach`(`overlay.ts:60-61`)가 `order`를 넘긴다. 대기 중 번호와 서버 번호가 같아져 업로드가 끝날 때 칸이 옮겨 가지 않는다.
- 떼기 `되돌리기`(`photo-diary.tsx:64-72`, `use-record-actions.ts:51`)는 떼기 전 `order`를 함께 보낸다.
- 로그아웃 때 새 표도 함께 지워진다(`db.ts:239-254`가 모든 표를 비운다).

### 실패 안내

둘 다 지금의 `PhotoFailure`(`ui/photo-diary/photo-failure.tsx:12-48`)를 쓴다.

| 안내 | 대상 | 단추 |
| --- | --- | --- |
| 고른 직후의 띠(`photo-diary.tsx:98-103`, 다른 화면은 `day-photo-add.tsx:52-70`) | 마지막으로 고른 뒤의 실패 | `다시 해보기`, `닫기` |
| 칸을 눌러 연 안내 | 그 칸 하나 | `다시 해보기`, `지우기`, `닫기` |

- `다시 해보기`는 원인에 따라 있거나 없다. 지금의 `whyOf`(`use-add-photos.ts`)는 하나라도 `read`면 원본 있는 실패의 다시 하기를 빠뜨리므로, 띠는 실패를 `못 읽음`, `원본 남음`, `형식·시간` 세 묶음으로 나눠 brief의 섞인 원인 표대로 동작한다. 원본 남음 안에서 원인이 섞이면 지금처럼 저장 문구를 쓴다.
- `지우기`의 확인은 `ConfirmDialog`(`apps/web/src/shared/ui/confirm-dialog.tsx`)다. 제목 `rejected_delete_title`(`kind`는 `사진`), 실행 `rejected_delete`, 취소 `common_cancel`로 `반영하지 못한 기록`(`pages/rejected/ui/rejected-page.tsx:91-108`)과 같고 `detail`은 쓰지 않는다. 안내의 단추 글 `지우기`는 `routine_offplan_erase`와 같은 말이다.
- `다시 해보기`가 연 고르기에만 채울 자리를 넘긴다. 사용자가 `사진 추가`를 직접 누르면 그 값을 비운다. 고르기를 취소한 뒤의 다음 사진이 실패 자리에 들어가는 것을 막는다.

### 관측

`docs/agents/tracking-plan.md`를 먼저 고치고 코드를 고친다. 사진, 파일 이름, 크기, 형식, id는 싣지 않는다.

| 실패 | 남기는 것 |
| --- | --- |
| 담기 전에 닫혀 `read`가 된 자리(재개 규칙 4) | `reportPhotoFailure`로 `Photo Reduce Failed`, `failure_reason: other`, `failure_stage: resume`. `PhotoProcessingFailure.stage`(`shared/lib/image/jpeg.ts:21-31`)에 `resume`을 더하고 file 인자는 넘기지 않는다 |
| 자리 트랜잭션 실패나 시간 초과 | `reportDeviceWriteFailure("photos.slot", error)`로 `Device Write Failed` |

## 6. 옛 앱, 새 서버, 계약 판

- `CONTRACT_VERSION`을 13에서 14로 올린다(`packages/contract/src/client.ts:22`). 서버는 입력의 모르는 항목을 거절한다(`apps/api/src/edge-http/run.ts:8`). 판을 올리지 않으면 새 앱이 옛 서버에 보낸 붙이기가 `INPUT_INVALID`로 `반영하지 못한 기록`에 간다. 판을 올리면 옛 서버가 `StoreUnavailable`로 답해 앱이 기다린다(`apps/api/src/edge-http/respond.ts:22-39`).
- `MIN_CLIENT_CONTRACT`는 13 그대로다(`client.ts:31-37`). 선택 항목을 더하는 것뿐이라 `BREAKING_CONTRACTS`에 넣지 않는다.
- 판이 오르면 기기의 읽기 캐시가 한 번 버려진다(`apps/web/src/shared/auth/persist.ts:58,461`). outbox와 사진 표는 남는다.

| 조합 | 결과 |
| --- | --- |
| 옛 앱(13), 새 서버(14) | `order` 없이 붙어 그날 맨 뒤. 새 사진의 큰 `order`는 지금 정렬 그대로 읽는다 |
| 새 앱(14), 옛 서버(13) | 모든 요청이 기다린다. 순서를 잃지 않는다 |
| 옛 창과 새 창이 한 기기에 함께 | 3판을 열 때 옛 창의 연결이 닫히고(`db.ts:146-151`), Dexie 기본 처리가 `disableAutoOpen: false`라 다음 질의에서 다시 열어 옛 코드가 3판 DB를 계속 쓴다. 옛 창이 만든 사진은 `order` 없이 붙는다. 얼어 있는 창의 주의점은 `db.ts:128-131`과 같다 |

## 7. 배포 순서와 되돌리기

PR과 릴리스를 둘로 나눈다. 릴리스마다 서버와 웹을 함께 올리는 관례는 그대로다. 앞으로 가는 데는 한 번이면 충분하고, 나누는 까닭은 되돌릴 곳을 남기는 것 하나다.

| 릴리스 | 담는 것 |
| --- | --- |
| 첫째 | 계약의 `order`, 서버가 받아 쓰는 것, 판 14. 웹은 `order`를 보내지 않고 화면 동작도 그대로다 |
| 둘째 | 3판 저장, 자리 기록, `order` 전송, 화면 |

- 둘째를 되돌릴 곳은 첫 릴리스다. 기기에 남은 `order` 있는 붙이기를 서버가 받는다.
- 첫 릴리스보다 아래로는 되돌리지 않는다. 옛 앱이 대기 중인 `order` 있는 붙이기를 옛 서버에 보내면 거절되어 `반영하지 못한 기록`에 가고, D28에 따라 `지우기`만 남는다.
- 서버 데이터는 고칠 것이 없다. 저장된 `order`는 옛 코드에서도 정수 그대로 정렬되고 `max+1`이 이어진다.
- 웹을 되돌려도 3판 DB는 열린다. Dexie 4.4.7은 `VersionError`를 받으면 판을 지정하지 않고 다시 연다(패키지의 `dist/dexie.mjs` `VersionError` 분기). 브라우저에서 확인하지 않았으므로 구현에서 시험한다.
- 되돌린 코드는 `photoSlots`를 읽지 않고 `photoIntake`를 지금처럼 처리한다. `failed: "other"`나 `"storage"`로 남긴 원본은 한 번 더 줄여진다. 그 사이 처리한 사진은 고른 자리를 잃고 맨 뒤에 붙는다. 남은 자리 행은 다시 올렸을 때 재개 규칙 1, 2가 알림 없이 치운다. 되돌린 코드가 다시 줄이다 실패해 원본을 지운 자리도 같다. 그 실패는 되돌린 앱의 안내로만 알린다.

## 8. 구현에서 확인할 것

- API: `order`를 보낸 붙이기가 도착 순서와 무관하게 정렬된다. 값 없는 붙이기는 지금의 1, 2, 3을 유지한다(`apps/api/test/record-photo.test.ts:42-80`). 상한을 넘는 `order`는 `max+1`로 붙는다.
- 웹: 둘째 업로드 일시 실패, 첫 묶음이 끝나기 전 둘째 묶음, 읽기 전 창 닫기, 원본이 있는 실패의 재시작 뒤 다시 하기, 다른 계정, 원인이 섞인 띠, `닫기`와 `지우기`, 고르기 취소, 자리 저장 실패.
- 웹: 시계가 느린 기기에서 이미 `order`가 큰 사진이 있는 날에 고르기.
- 웹: 재시작 뒤 자리 행이 늦게 답해도 칸과 일기가 옮겨 가지 않는다.
- 되돌리기 왕복: 원본과 실패 자리를 남긴 채 첫 릴리스의 코드로 열어 올리고, 다시 새 코드로 연다. 알림이 없고, 그 사진을 떼도 실패 칸이 나타나지 않는다.
- Dexie 2판에서 3판으로 열기, 3판 DB를 2판 선언으로 열기, 열려 있던 2판 창이 다시 여는 것.
- 에뮬레이터: 판정 기준은 `files` 배열의 순서와 화면 순서의 일치다. 누른 순서는 함께 기록한다.

## 9. 지키는 결정

- D28: 업로드를 기다리는 사진에는 취소를 두지 않는다. `지우기`는 담지 못했거나 줄이지 못한 자리에만 있다.
- D40: 재시작 뒤 자리는 사진과 한 번에 그린다. 실패 안내는 사람이 칸을 누를 때 열린다.
- D83: 줄이는 중 `n/m`을 유지한다.
- D88: `다시 해보기`는 다시 해서 될 수 있는 실패에만 둔다. 업로드 실패를 세는 규칙은 바꾸지 않는다.
- D139: `사진 추가`가 있는 모든 화면이 같은 고르기 길(`pickPhotos`)을 쓰므로 자리 기록이 모두에 적용된다.

## 10. 가정

- 앱이 값을 만드는 시계가 느려도 `known`에 든 사진 뒤에는 선다. 기기가 읽지 못한 사진과의 앞뒤는 두 시계가 맞는 만큼이다.
- 로그아웃 확인의 수(`countLeftOnDevice`, `hooks.ts:123-142`)는 `photoIntake` 행을 센다. 원본이 남은 실패 자리(`other`, 저장 실패)도 들어간다. `반영하지 못한 기록` 목록(`hooks.ts:112-121`)은 `photoIntake`를 읽지 않아 그만큼 수가 더 크다. 원본 없는 자리는 세지 않고 로그아웃하면 확인 없이 지워진다.
- 자리 칸은 `사진 & 일기`(`pages/review/ui/diary-step.tsx`)에만 그린다. 가는 길은 하루 화면의 `돌아보기`(`pages/calendar/ui/day-page.tsx:172-175`)다. 감정을 고른 날은 카드에서 열리므로(`use-review-flow.ts:106`) `←`로 한 번 간다. 고르지 않은 날은 감정 단계의 `이 감정으로`가 감정을 기록해야 다음 단계로 간다(`pages/review/ui/review-page.tsx:88-100,172-199`). 감정 목록을 읽었으면 건너뛰는 단추가 없다. 카드의 사진 묶음과 일기를 눌러도 가지만(`card-step.tsx:112-143`) 자리만 있는 날에는 없다. 지금 알림에는 누를 것이 없다(`sync.tsx:327`).
