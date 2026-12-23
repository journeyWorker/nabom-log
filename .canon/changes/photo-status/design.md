# 구현 메모: 상태 칸과 실패 시트

brief: `.canon/changes/photo-status/brief.md`. 코드 위치는 하루 화면의 한 스크롤 변경(`day-one-scroll`, `60b03090`) 기준이고 `apps/web/src`를 뺀 경로로 적는다. 여기 적은 것은 코드를 읽어 정한 계획이며, 실행해 확인한 것은 없다. 화면의 모양과 문구는 채택된 그림이 정본이고, 그림과 brief가 다르면 그림을 따른 뒤 brief를 고친다.

## 0. 착수 조건

`day-one-scroll`이 main에 들어간 뒤에 구현한다. 들어간 뒤의 파일을 다시 읽고 이 메모를 맞춘다. 이 변경이 그 작업에 기대는 것은 사진 줄의 44px 사진과 빈 상태 자리(`data-slot="photo-status"`), 하루의 한 스크롤, `DayPhotoRow`의 크게 보기다. 고른 자리의 창 사이 재판정(`photo-places-follow`)은 이미 main에 있다.

## 1. 지금 구조

| 일 | 지금 있는 곳 |
| --- | --- |
| 못 올림 띠 | `entities/day-record/ui/photo-diary/photo-failure.tsx`의 `PhotoFailure`, `PhotoIntakeFailure`, `usePhotoUploadFailure` |
| 띠를 여는 곳 | `photo-diary.tsx`(격자 위 겹침, 격자 아래 `Collapse`, `PlaceFailure`, 지우기 확인), `day-photo-add.tsx`(`noticeHost` 포털 또는 단추 아래) |
| 고른 묶음의 진행 | `model/use-add-photos.ts`의 컴포넌트 상태. 화면을 떠나면 없어진다 |
| 올리기 실패 | `shared/outbox/photo-progress.ts`의 메모리 `failed`, `dismissed`, `refused` |
| 못 읽음과 못 줄임 | `photoSlots`의 `failed`(`photo-slots.ts`, `photo-intake.ts`) |
| 거절 | `rejected` 테이블. 그날의 사진에서는 빠지고 `RefusalLines`와 `pages/rejected`가 말한다 |
| 앱 바 | `widgets/app-shell/ui/device-status.tsx`가 거절, 연결 없음, 안 보낸 기록을 세고 `shared/ui/status-slot.tsx`가 그린다. 누르면 늘 시트다 |
| 사진첩의 다시 읽기 | `shared/sync/touched.ts`의 `photos`에 `insightsList`가 들어 있어, 올라가면 보고 있는 카드가 바로 다시 그려진다 |

## 2. 지울 옛 코드

| 지울 것 | 있는 곳 | 대신하는 것 | 맡는 이 |
| --- | --- | --- | --- |
| `PhotoFailure`, `PhotoIntakeFailure`(화면 부품), `usePhotoUploadFailure` | `photo-failure.tsx` 파일째 삭제. `WHY_NOT_ON`은 시트의 이유 표로 옮긴다 | 상태 칸, 시트 | 을 |
| `noticeHost`, `alertAlign`, `notice`, `docked`, `Fade`, `createPortal` | `day-photo-add.tsx`의 `DayPhotoAdd`, `PhotoAddControl` | 상태 칸은 부르는 화면이 둔다 | 을 |
| `alertAlign="end"` | `photo-viewer.tsx` | 없음 | 을 |
| `alertAlign="stretch"` | `moment-card.tsx` | 카드의 상태 칸 | 병 |
| `photoNotice` 상태와 그 상자, `noticeHost` 전달 | `day-page.tsx`, `day-over.tsx`, `day-photo-row.tsx` | 없음 | 을 |
| 빈 자리 `data-slot="photo-status"` div | `day-photo-row.tsx` | 상태 칸 | 을 |
| `PlaceFailure`, 겹침 띠, `Collapse` 띠, `ConfirmDialog`(지우기), `erasing`, `openPlaceId`, 사진의 `RefusalLines`, 제목의 `UnsentMark` | `photo-diary.tsx` | 상태 칸, 시트 | 을 |
| `failed` 판 | `photo-grid.tsx`의 `Sending`, `Place`의 검은 `!` | 같은 빨간 표시 부품 | 을 |
| `AddPhotos`의 `ids`, `failed`, `why`, `whyOf`, `dismissFailed`, `forget`, `retry`, `retryPlace` | `use-add-photos.ts` | 상태 선택기와 시트의 동작 | 갑 |
| `AddPhotos`의 `reducing`, `done`, `total`, `earlier` 컴포넌트 상태 | `use-add-photos.ts` | 날짜별 묶음 저장소로 옮긴다. 격자가 받는 값의 이름은 그대로 둔다 | 갑 |
| `dismissUploadFailed`, `useUploadFailed`, `dismissed` 상태 | `photo-progress.ts`, `outbox/index.ts` | `useUploadsFailing`만 남긴다 | 갑 |
| 거절된 `photos.attach`를 `반영하지 못한 기록` 수에 넣는 셈 | `device-status.tsx` | 사진 실패 수. 목록 화면과 설정의 메뉴 수는 그대로 | 갑 |
| 사진 줄의 `다시 보내기`, `이 기록 치우기`, 붉은 이유 문장 | `record-row.tsx`(사진 붙이기 줄만) | 줄 누름과 시트 | 병 |
| 문구 `record_photo_upload_failed` | `messages/ko/record.json` | 상태 칸과 시트의 새 문구 | 을(마지막으로 쓰는 곳을 지울 때) |

남기는 것: `shared/outbox/photo-intake.ts`의 `PhotoIntakeFailure` 타입(없어지는 것은 같은 이름의 화면 부품), 문구 `record_photo_reduce_failed`(크게 보기를 연 동안의 알림), `record_photo_why_*`(시트의 이유), `RefusalLines` 부품(루틴과 하루가 쓴다).

## 3. 새로 둘 것

### 상태를 계산하는 한 곳

`shared/outbox/photo-status.ts`. 입력은 `photoSlots` 행, 대기 중인 `photos.attach`와 올리기 실패, 거절된 `photos.attach` 행, 진행률, 묶음 저장소, 연결 여부, 대기 중인 `photos.detach`(`ignoreMissing`은 뺀다)다. 화면은 이 세 훅만 읽는다.

| 훅 | 내는 것 | 쓰는 곳 |
| --- | --- | --- |
| `useDayPhotoStatus(date)` | 사진 자리 목록과 자리마다 상태와 원인, 상태 칸이 말할 하나(순위와 수) | 다섯 자리의 상태 칸, 사진 위 표시, 시트 |
| `usePhotoFailures()` | 모든 날의 못 올린 사진(날짜, id, 순서, 원인) | 앱 바 |
| `usePhotoActions()` | 다시 해보기(그날 전부, 한 장), 다시 보내기, 지우기, 떼기(`되돌리기`를 돌려준다) | 상태 칸, 시트, 크게 보기 |

`다른 사진 고르기`는 파일을 고르는 이벤트에서 읽어야 해서 `useAddPhotos(date).pick(files, replace)`와 `useSync().pickPhotos`의 바꾸기 대상(`PhotoReplace`)으로 간다. `shared/sync`가 `shared/outbox`를 import하므로 거꾸로 import하면 순환이다. `usePhotoActions`가 보내기를 부르는 길은 `SyncProvider`가 넣어 준다(갑). 크게 보기의 열림과 닫힘은 `photoViewerOpened()`, 낡음 판정은 `settling.ts`의 `readOutdated(read)`와 `useReadOutdated(queryKey)`다.

순위와 수는 순수 함수로 두고 단위 시험을 붙인다. `useDayPhotos`는 바꾸지 않는다. 거절된 사진을 거기 섞으면 사진첩과 달력의 장수까지 바뀐다.

| 항목 | 방법 |
| --- | --- |
| 순위 | 다시 할 수 있는 실패, 연결 대기, 줄이는 중, 올리는 중, 방금 올림, 못 올림, 연결 없이 떼기만 함. 1과 6의 수는 그날 못 올린 전부 |
| 거절된 사진의 그림 | 거절해도 기기의 `photos` 행은 남는다. 그 파일로 그린다. 파일이 없으면 회색 칸 |
| 거절된 사진의 순서 | 새로 고른 사진이 그 뒤에 서도록 `knownOrders`와 `keepPlaces`가 거절 행의 `order`도 본다 |
| 묶음 | 앱이 닫힌 뒤에도 같은 묶음을 알아야 한다. `photoSlots` 행에 `batch`를 적고, 채우면서 새로 만든 자리도 넘겨받는다. `batch`가 없는 옛 행은 누른 칸만 채운다 |
| 자동 재시도 | 실패 표시가 있는 사진은 진행률이 있어도 실패로 말한다. 사람이 누른 재시도만 실패를 지운다 |
| 창이 둘 | 진행과 실패는 창끼리 알리지 않는다. 시트의 동작은 행이 아직 있는지 트랜잭션 안에서 보고, 없으면 아무것도 지우지 않는다. 고른 파일이 있으면 `사진 추가`의 길로 맨 뒤에 붙인다 |
| 담기 전에 닫힘 | 이전 판은 모르는 `failed` 값으로 `WHY_NOT_ON`을 부르면 오류가 난다. `failed: "read"`를 그대로 두고 `closed: true`를 더한다 |
| 연결 없음 | 메모리에 실패가 있어도 `onLine`이 아니면 연결 대기다 |
| 방금 올림 | 서버가 붙인 순간 id를 3초 담는다 |
| 10초 | 묶음 저장소가 고른 시각을 쥐고 타이머 하나를 둔다 |
| `올리는 중`의 수 | 묶음의 요청이 모두 끝날 때까지 처음 수를 유지한다 |
| 새 실패 알림 | 실패가 늘 때 올라가는 번호를 앱 바의 상태 key에 넣는다. `StatusSlot`의 alert는 key가 바뀌면 새로 읽는다 |

### 다섯 자리가 쓰는 같은 부품

`entities/day-record/ui/photo-status/`에 부품 셋과 큰 글자의 판단 `useLargeText()`를 두고 `entities/day-record/index.ts`로 내보낸다. 다섯 자리는 이 셋만 쓰고 상태의 말이나 시트를 따로 만들지 않는다.

| 부품 | 받는 것 | 자리마다 다른 것 |
| --- | --- | --- |
| `PhotoStatusCell` | `date`, `place`(`row`, `title`, `card`, `top`), `quiet`(자리만 지킴), `onOpenSheet(id)`, `onRetry(id)`(초점 옮기기) | 폭, 큰 글자의 모양, 카드의 흰 알약과 `!` 그림, 낭독 이름의 날짜 |
| `PhotoStatusMark` | 자리 하나의 상태, 크기(`thumb`, `tile`, `line`) | 44px 사진, 격자 칸, 56px 기록 줄 |
| `PhotoSheet` | `date`, `openId`, `onOpenId`(`다음 사진`과 닫기), `onReplaced(옛 id, 새 id)`, `onErase(id)`(지우기 전에 알림) | 없음. 지우기 확인도 이 안에서 연다 |

- 600px 이상의 작은 창은 새 부품이 없다. `shared/ui`의 `BottomSheet`가 600px부터 누른 것 곁의 작은 창이 되므로 `PhotoSheet`는 그것을 쓴다.
- 큰 글자(18px 넘음)의 판단은 훅 하나로 화면을 열 때 한 번만 한다.
- 좁은 알약의 옆 여백은 16px 글자 기준으로 8px, `다시 해보기`는 12px이다.
- 카드의 누를 곳: `! 1장 ›` 62×44, `다시 해보기` 72×44, `! 1장은 못 올렸어요 ›` 135×44. 말만 있을 때는 `pointer-events`를 끈다.
- 돌아보기 제목 줄의 칸은 높이 24의 줄 위아래로 10px씩 나오게 두어 줄 높이를 바꾸지 않는다.

### 사진 줄 규칙: 떼기, 지우기, 바꾸기

규칙은 `shared/outbox/photo-erase.ts`와 `outbox.ts`의 `sendLine` 두 곳에만 둔다. `떼기`와 `지우기`는 사진의 지금을 한 트랜잭션에서 보고 정한다.

| 사진의 지금 | 하는 일 | 서버에 보낼 떼기 |
| --- | --- | --- |
| 자리(줄이는 중, 못 줄임, 못 읽음) | `erasePhotoSlot` | 없음 |
| 거절 | `deleteRejected`. 파일도 지운다. 지금은 결과를 `void`로 버리므로 받아서 저장 실패를 알린다 | 없음 |
| attach가 줄에 있고 명령을 한 번도 안 보냄 | attach 행을 지운다 | 없음. 서버에 붙은 적이 없다 |
| attach가 줄에 있고 보낸 적이 있음(적용됐는지 모름) | attach 행을 지우고 `photos.detach`(`ignoreMissing`)를 넣는다 | 필요 |
| 올라감 | 지금의 `photos.detach` | 지금 그대로 |

- 보낸 적: attach 행에 `unsent: true`를 적어 넣고, `sendLine`이 attach 명령을 보내기 직전의 트랜잭션에서 지운다. 그때 행이 없으면 보내지 않는다. 표시가 없는 옛 행은 보낸 적이 있는 것으로 본다. 파일만 올린 것(`transferPhoto`)은 보낸 것이 아니다.
- `photos.attach`와 `photos.detach` 행은 파일이 있든 없든 사진 행이다. `sendLine`은 앞의 다른 사진 실패에 멈추지 않고 보내며, 자기가 지금 못 가면 `stopAt`을 부르지 않고 뒤로 넘긴다. 같은 id의 앞 행이 못 간 동안에는 그 id의 뒤 행을 보내지 않는다. 줄에서 쓰는 id는 `lineIdOf`로 따로 두고, `photoIdOf`는 attach만 가리키는 그대로다.
- 사진이 아닌 행의 규칙(`stopAt`)은 바꾸지 않는다. 사진 실패 뒤의 다른 기록에서 줄이 멈추면 그 뒤의 떼기도 기다린다. 그 사진은 이미 화면과 장수에서 빠져 있다.
- `ignoreMissing` 행은 사람의 기록이 아니다. 순위 7, 앱 바와 설정의 안 보낸 기록 수, `반영하지 못한 기록` 목록 어디에도 없다. 서버에 이 표시를 보내지 않고, `PHOTO_NOT_FOUND`면 거절 기록 없이 지운다.
- `떼기`의 `되돌리기`: 지운 attach의 내용(`order`, `unsent`)과 파일을 남겨 두었다가 새 key로 다시 넣고, 아직 안 간 딸린 떼기는 지운다. 남긴 파일에는 `droppedAt`을 적고(다시 넣으면 지운다), 하루가 지난 것만 앱을 켤 때 지운다. `지우기`는 파일을 바로 지운다.
- 이전 판이 남긴 attach와 그 뒤의 떼기 쌍은 상태와 장수에서 빼고, 줄을 보내기 전에 위 표대로 합친다.

`다른 사진 고르기`(바꾸기):

- 고르는 이벤트에서 바로 읽기를 시작한다. 읽은 뒤 `photoSlots`, `photoIntake`, `outbox`, `rejected`, `photos`, `drafts`를 묶은 트랜잭션 하나에서 대상이 아직 있는지 보고, 새 자리(새 id, 옛 `order`와 `batch`, `original: true`)와 원본을 쓰고, 옛 사진을 위 표대로 지운다. 실패하면 아무것도 바뀌지 않는다.
- `keepPlaces`의 "저장이 안 되면 메모리로 이어 간다"는 이 길에 쓰지 않는다. 읽기 실패는 `record_photo_why_read`, 저장 실패는 `errors_device_full`이나 `errors_store_silent`를 알리고 시트와 옛 사진을 둔다.
- 못 읽은 자리에서 여러 장을 고르면 누른 칸을 먼저, 이어서 같은 `batch`의 못 읽은 칸을 순서대로, 파일과 칸의 짝마다 트랜잭션 하나로 바꾼다. 그 밖의 원인은 누른 칸 하나만 바꾼다. 짝이 없는 파일은 고른 때에 `사진 추가`의 길로 바로 자리를 잡아, 앱이 닫혀도 말없이 사라지지 않는다.
- 대상이 없어졌으면 지우지 않고 고른 파일 전부를 `사진 추가`의 길로 보낸다. 고르기를 취소하면 아무것도 지우지 않는다.

`지우기`는 자기 사진을 자기가 지우는 것이라 기능을 두는 데 따로 여쭙지 않는다. brief 승인은 정책대로 독립 심사를 거친 위임 승인을 쓸 수 있다.

### 사진첩: 누가 말하나, 사진 구성 쥐기

- `album-page.tsx`(와 `month-page.tsx`)가 "이번에 윗줄이 말하는 날" 하나를 쥔다. 윗줄의 고르기가 파일을 받아 돌아온 때(읽는 중이면 읽기가 끝난 때)에 그날 카드의 상태 칸 자리가 앱 바와 탭 막대 사이에 다 보이는지 한 번 재고 정한다. 읽어 둔 것 없이 읽기가 멈췄거나(연결 없음) 실패하면 윗줄이다. 스크롤을 듣지 않는다. 그날의 상태가 비거나, 날짜 단추를 바꾸거나, 달을 바꾸거나, 화면을 떠나면 지운다.
- 쥐기는 새 `pages/album/model/use-held-photos.ts` 한 곳에 둔다. 처음 그린 답의 사진 구성을 방문이 끝날 때까지 쥔다. 쓰는 곳은 셋이다: `album-page.tsx`의 카드, `month-page-door.tsx`의 폴더(`PageEntry`의 장수와 사진, `RecordsOnly`의 있고 없음), `month-page.tsx`의 `MoodAndPhotos`(카드의 있고 없음, 얼굴, 사진).
- 낡음: 읽기의 순번(`readOrder`)이 `photos`, `days`, `emotions` 쓰기가 마지막으로 적용된 순번(`appliedIn`)보다 앞서면 낡은 것이다. 그 순번은 `shared/outbox/settling.ts`의 `holdApplied`와 `holdBroughtBack`이 적어 두므로 다른 창이 보낸 것도 든다(갑). `useMoments`와 `useMonthInsight`가 판정을 `outdated`로 내보낸다(병). 다시 켠 뒤 되살린 읽기의 `readHead`가 들은 저널 머리보다 뒤면 원인을 알 수 없어 낡은 것으로 본다. 할 일만 고친 때는 낡음이 아니다. 지금의 `appliedRows`는 안 열린 insights 읽기를 기다리지 않고 지워지므로 따로 적은 순번이 필요하다.
- 낡은 것을 그리지 않는 길은 둘이다. 읽는 중이고, 적용된 쓰기가 이미 있는 카드의 글과 얼굴(`days.line`, `days.diary`, `days.mood`, `emotions.*`)만 바꾸며 카드가 남으면 읽어 둔 답에 덮어 그린다. 그 밖(사진, 카드의 생김과 없어짐, 원인을 모름)은 읽는 모양이다. 연결이 없거나 읽기에 실패하면 읽어 둔 답을 그린다. `이 달의 한 장`의 가장 많은 얼굴은 서버가 세므로 덮어 맞추지 않는다.

### 사진첩 뒤에서 읽기

- 지금 길: `app-shell.tsx`의 `invalidate`가 `touched.ts`의 `readLacking`을 부르고, 그것은 `invalidateQueries({ refetchType: "active" })`다. 떠 있지 않은 insights 읽기는 낡았다는 표시만 남아 들어올 때 읽는다.
- 더할 것: 새 `entities/insight/model/reread-album.ts`를 `invalidate`가 `readLacking`과 함께 부른다(기다리지 않는다). 낡은 것이고 떠 있지 않은 읽기만 대상이다.
- 라이브러리의 길: `queries.ts`에 query options를 두고 hook과 뒤 읽기가 함께 `prefetchInfiniteQuery`, `prefetchQuery`를 쓴다. 무효 표시가 있으면 `staleTime` 안이어도 읽는다. `refetchQueries({ type: "inactive" })`는 쓰지 않는다. 다시 켠 뒤 되살린 읽기에는 `queryFn`이 없어 `Missing queryFn`으로 실패한다(`@tanstack/query-core` 5.108.4, `query.js`를 읽어 확인. 실행은 안 했다).
- 대상: cache에 있는 이번 달의 moments(탭이 여는 것). 마지막으로 그린 달이 지난 달이면 그 달의 moments와 폴더의 insight도.
- 요청 수: 사진, 일기, 감정 쓰기가 닿은 묶음마다 보통 1번이다. 무한 목록은 읽어 둔 쪽을 모두 다시 읽으므로 더 읽어 둔 달 수만큼 늘고, 지난 달을 보고 있었으면 그 달의 목록과 폴더(1번)가 더해진다. 할 일만 고친 묶음은 늘지 않는다.
- 새 쓰기를 담을 때 `cancelTouched`가 가는 중인 뒤 읽기를 멈춘다. 그 쓰기가 닿으면 다시 읽는다.
- 덮어 그릴 쓰기는 뒤 읽기 모듈이 `releaseApplied` 전에 `appliedRows()`에서 받아 읽기가 닿을 때까지 쥔다.
- 연결이 없으면 쓰기가 닿지 않아 부르지 않는다. 읽기가 실패하면 읽어 둔 답과 낡음 표시가 남고 다음에 들어올 때 다시 읽는다.
- 사진첩이 떠 있는 동안에는 지금의 active 다시 읽기가 cache를 새로 두고 화면은 쥔 것을 그린다. 떠날 때 아직 낡았으면 `album-page.tsx`가 뒤 읽기를 부른다. `touched.ts`와 성장 탭은 바꾸지 않는다.

### 앱 바

- 누르면 `shared/lib/photo-place.ts`의 요청 하나를 남긴다. 하루와 달력이 받는다.
- 같은 날의 하루면 요청만 보낸다. 다른 날이나 다른 탭이면 `/day/$date`로 새 방문 기록을 넣는다. 840px 이상의 달력이면 `d`(필요하면 `m`)를 바꾼다.
- 사진 줄은 첫 그림에서 한 번만 요청을 쓴다. 늦은 읽기로는 옮기지 않는다. 하루의 스크롤 자리는 `use-day-scroll.ts`를 통해 옮긴다.
- 크게 보기(`FullLayer`)는 앱 바를 덮는다. 연 동안의 실패(못 읽음, 못 줄임, 보내기 실패, 거절)는 `사진 N장을 못 올렸어요.` 알림을 묶음당 한 번 띄운다. `photo-viewer.tsx`(을)가 열림과 닫힘을 알리고 `sync.tsx`(갑)가 띄우며, 이 서명은 계약 단계에서 `photo-status.ts`에 둔다. 알린 묶음은 묶음 저장소가 기억한다. `sync.tsx`의 지금 알림(고른 화면이 없어진 뒤)은 이 조건으로 바꾼다. 앱 바가 보이는 화면에서는 띄우지 않는다.
- 알림은 `FullLayer` 위에 겹쳐 보이고 낭독되어야 한다. 뒤를 `aria-hidden`으로 숨기는 층이라 구현에서 확인한다.
- 돌아보기의 큰 글자 제목 두 줄은 `review-page.tsx`, 표시의 고정 크기는 `status-slot.tsx`에서 한다.

### 그림용 초안

그림을 만든 초안은 상태를 흉내 낸 것이라 통째로 붙이지 않는다. 상태 칸, 표시, 시트의 모양과 문구, 바로 옮기기, alert의 key, 순위 함수의 뼈대만 쓴다. 하루 한도 갈래, 그림용 상태 저장소, mock과 seed, 창 이벤트, 두 번째 파일 고르기, 달력 칸과 617px의 바꿈은 버린다. 초안과 brief가 다른 곳은 brief를 따른다. 초안의 `다른 사진 고르기`는 한 장만 받고, 840px 이상의 달력에서 하루 탭으로 간다.

## 4. 구현 나누기

한 worktree에서 셋이 나란히 짓는다. 파일 하나는 한 사람만 고친다. 먼저 한 사람이 계약을 커밋하고, 셋이 함께 시작하며, 마지막에 한 사람이 합친다.

| 차례 | 맡는 이 | 파일 | 흐름 |
| --- | --- | --- | --- |
| 1 | 계약(한 사람) | `shared/outbox/photo-status.ts`의 타입과 훅 서명, `entities/day-record/ui/photo-status/`의 props 서명, `shared/lib/photo-place.ts`의 서명, `use-add-photos.ts`의 `AddPhotos`와 `sync.tsx`의 `useSync().pickPhotos`(바꾸기 대상) 서명, `shared/outbox/settling.ts`의 낡음 판정 서명, `entities/day-record/index.ts`, `shared/outbox/index.ts`의 내보내기, `messages/ko/record.json`, `messages/ko/sync.json` | 전부 |
| 2 | 갑: 상태 계산과 앱 바 | `shared/outbox/`의 `db`, `photo-status`, `photo-progress`, `photo-slots`, `photo-intake`, `outbox`, `hooks`, `index`, `records`, `rejected`, `rejections`, `settling`, 새 `photo-batches`, 새 `photo-erase`, `shared/sync/sync.tsx`, `entities/day-record/model/use-add-photos.ts`, `use-record-actions.ts`, `shared/lib/photo-place.ts`, `widgets/app-shell/ui/device-status.tsx`, `shared/ui/status-slot.tsx`, `pages/calendar/ui/calendar-page.tsx` | F1의 계산, F4, F7 |
| 2 | 을: 같은 부품, 하루, 돌아보기 | `entities/day-record/ui/photo-status/*`, `ui/photo-diary/`의 `day-photo-add`, `photo-failure`(삭제), `photo-diary`, `photo-grid`, `photo-viewer`, `tile-focus`, `pages/calendar/ui/day-page.tsx`, `day/day-over.tsx`, `day/day-photo-row.tsx`, `pages/calendar/model/use-day-scroll.ts`, `pages/review/ui/review-page.tsx` | F1의 화면, F2, F3, F6의 하루와 돌아보기, F8 |
| 2 | 병: 사진첩과 기록 | `pages/album/ui/`의 `album-page`, `album-photo-add`, `moment-card`, `moments-section`, `month-page`, `month-page-door`, 새 `pages/album/model/use-held-photos.ts`, `entities/insight/model/use-moments.ts`, `use-month-insight.ts`, `queries.ts`, 새 `reread-album.ts`, `entities/insight/index.ts`, `widgets/app-shell/ui/app-shell.tsx`, `shared/ui/memories-stack.tsx`, `pages/rejected/model/use-records.ts`, `pages/rejected/ui/rejected-page.tsx`, `record-row.tsx` | F5, F6의 카드와 윗줄 |
| 3 | 합침(한 사람) | `docs/design/decisions/decisions.json`과 생성 표, `docs/design/system/`의 `components.md`, `copy.md`, `motion.md`, `.canon/specs`의 시나리오, `shared/ui/index.ts` | 문서와 확인 |

- 갑과 을은 서로의 파일을 고치지 않는다. 을과 병은 계약의 서명만 보고 짓는다. `shared/outbox/index.ts`, `settling.ts`, `use-add-photos.ts`, `sync.tsx`는 계약 커밋 뒤에는 갑의 파일이다.
- `shared/ui/index.ts`에 내보낼 것이 생기면 계약 단계에서 함께 적거나 합치는 이가 맡는다.
- `alertAlign`은 을이 정의를, 병이 쓰는 곳을 지운다. 타입 검사는 셋이 다 들어간 뒤에 통과한다.
- `photo-intake.ts`(558줄)와 `outbox.ts`(521줄)는 600줄 한도에 가깝다. 묶음과 지우기는 새 파일에 둔다.
- 시험과 빌드는 샌드박스나 CI에서 돌린다. 각자 자기 시험 파일만 고친다.

| 맡는 이 | 시험(`apps/web/test`) |
| --- | --- |
| 갑 | 새 상태 선택기 시험, 새 사진 줄 규칙 시험, 새 앱 바 시험, `status-slot-dom`, `design-appbar-browser`, `offline-status-dom`, `offline-cache-dom`, `flicker-writes-dom`, `calendar-status-feedback-dom`, `outbox-audit-dom`, `support/status` |
| 을 | `photo-pick-dom`, `photo-places-dom`, `photo-places-restart-dom`, `photo-places-windows-dom`, `photo-place-focus-dom`, `photo-order-dom`, `photo-sending-dom`, `photo-strip-browser`, `photo-tiles-dom`, `photo-grid-move-browser`, `day-scroll-notice-browser`, `day-scroll-wide-browser`, `day-content-browser`, `day-content-dom`, `day-review-dom`, `support/photos`, `support/photo-order`, 새 하루 줄과 시트 시험 |
| 병 | `rejected-dom`, `rejected-flow-dom`, `rejected-words-dom`, `moments-dom`, `insight-web`, 새 윗줄과 카드 시험 |

## 5. 결정과 문서의 바꿈

### D88

| 지금의 문장 | 처리 |
| --- | --- |
| 올라가는 중인 사진은 `아직 올리지 못한 기록`이 아니고 머리의 상태 슬롯은 말하지 않는다 | 그대로 |
| 올리기가 실패한 사진부터 센다 | 바꿈: 모든 날의 못 올린 사진(보내기 실패, 저장 실패, 알 수 없는 문제, 서버 거절, 못 줄임, 못 읽음)을 사진의 상태로 따로 센다. 거절된 사진은 반영하지 못한 기록 수에서 뺀다 |
| 연결이 없으면 상태 슬롯 규칙대로 수에 든다 | 그대로 |
| 못 올렸다는 줄은 사진 칸 아래에서 200ms에 열리고 닫히며 일기가 자리를 내준다 | 삭제. 상태 칸(늘 잡힌 자리)과 실패 시트가 말한다 |
| `다시 해보기`는 다시 해서 될 일에만 있다 | 그대로 두고 기기 저장 실패를 적는다 |
| 열 수 없는 사진과 너무 큰 사진에는 `닫기`만 있다 | 바꿈: `다른 사진 고르기`와 `지우기` |

D28에는 사진의 예외를 더한다. D40, D83, D89, D139는 바꾸지 않는다.

### `components.md`의 상태 슬롯

| 지금의 규칙 | 바꿈 |
| --- | --- |
| 기기의 상태는 앱 바의 고정 자리 하나만 쓴다 | 사진의 진행과 못 올림은 사진 곁의 상태 칸도 말한다 |
| 우선순위: 오류, 연결 없음, 안 보낸 기록, 로그아웃 대기, 새로 열기 | 사진 실패를 거절과 같은 자리(맨 앞)에 둔다. 색은 늘 오류다 |
| 수는 수가 있는 첫 상태의 것 | 그대로. 사진 실패가 맨 앞이면 사진 장수만 |
| 누르면 시트에 상태마다 한 줄 | 사진 실패 하나뿐이면 시트 없이 옮긴다 |
| 상태 목록이 바뀔 때 한 번 읽는다 | 새 사진 실패는 같은 목록이어도 다시 읽는다 |
| 화면 표의 `반영하지 못한 기록` | 사진 줄은 시트를 연다. 대기 줄은 사진 칸과 같은 말 |

`copy.md`의 `사진을 못 올림` 행은 상태 칸, 시트, 기록 줄의 문구와 새 확인 창 제목으로 고친다. `motion.md`의 못 올림 줄 문단은 지운다.

## 6. 시나리오 id 초안

subject `record`, 새 파일 `area=record/photo-status.feature`, 태그 `@flow:photo-status.F*`.

| id | 흐름 | 경우 | 내용 |
| --- | --- | --- | --- |
| `record.photo-status.01` | F1 | happy | 줄이는 중, 올리는 중, 올렸어요가 차례로 보이고 3초 뒤 빈다 |
| `record.photo-status.02` | F1 | edge | 여러 상태가 겹치면 순위대로 하나만 말하고 수는 못 올린 전부다 |
| `record.photo-status.03` | F1 | edge | 10초를 넘기면 `시간이 걸려요 n/m` |
| `record.photo-status.04` | F1 | failure | 올리기 실패와 자동 재시도 성공에서 목록과 일기가 움직이지 않는다 |
| `record.photo-status.05` | F1 | failure | 360px, 402px, 글자 150%에서 말이 잘리지 않고 상태에 따라 줄 높이가 바뀌지 않는다 |
| `record.photo-status.06` | F2 | happy | `다시 해보기` 한 번에 그날의 다시 할 사진이 올라간다 |
| `record.photo-status.07` | F2 | failure | 다시 끊기면 같은 자리에 남고 단추가 다시 눌린다 |
| `record.photo-status.08` | F3 | happy | 원인마다 이유와 단추 |
| `record.photo-status.09` | F3 | happy | `다른 사진 고르기`가 같은 순서에 들어간다 |
| `record.photo-status.10` | F3 | failure | 취소하면 남고, 지운 사진은 다시 켜도 없다 |
| `record.photo-status.11` | F3 | failure | 답만 못 받은 attach를 지워도 사진이 돌아오지 않고 거절 기록이 늘지 않는다 |
| `record.photo-status.12` | F3 | edge | `다음 사진`과 `첫 사진`, 줄은 제자리 |
| `record.photo-status.13` | F3 | failure | 시트를 연 채 올라가면 닫히지 않고 단추가 아무것도 지우지 않는다 |
| `record.photo-status.14` | F4 | happy | 다른 탭에서 눌러 가장 최근 실패한 날의 사진이 보이고 뒤로 가면 돌아온다 |
| `record.photo-status.15` | F4 | edge | 다른 상태가 함께 있으면 `지금 상태` 시트를 거친다 |
| `record.photo-status.16` | F4 | edge | 840px 이상 달력에서는 곁의 하루가 바뀐다 |
| `record.photo-status.17` | F4 | failure | 거절된 사진은 한 번만 세고 연결 대기는 빨간 수에 안 든다 |
| `record.photo-status.18` | F4 | failure | 크게 보기를 연 동안의 실패는 알림 한 번이고 닫은 뒤 앱 바에 있다. 앱 바가 보이는 화면에서는 알림이 없다 |
| `record.photo-status.19` | F5 | happy | 거절된 사진이 다시 켠 뒤에도 그 자리에 있고 시트에서 다시 보낸다 |
| `record.photo-status.20` | F5 | failure | 다른 계정에는 거절된 사진이 안 보인다 |
| `record.photo-status.21` | F6 | happy | 다섯 자리에서 같은 상태 칸과 시트 |
| `record.photo-status.22` | F6 | failure | 154px 카드의 높이가 그대로이고 단추가 가리지 않으며 올라가도 카드가 새로 생기지 않는다 |
| `record.photo-status.23` | F7 | failure | 연결 없이 고르고 닫았다 켜도 자리와 순서가 남는다 |
| `record.photo-status.24` | F8 | failure | 실패는 한 번 읽고, 새 실패는 다시 한 번 읽는다 |
| `record.photo-status.25` | F8 | happy | 누른 것이 사라진 뒤의 초점 |
| `record.photo-status.26` | F3 | happy | 못 읽은 칸에서 여러 장을 고르면 같은 묶음의 못 읽은 칸을 앞에서부터 채우고 남는 사진만 맨 뒤 |
| `record.photo-status.27` | F3 | failure | 다른 창에서 지운 사진의 열린 시트 단추는 아무것도 바꾸지 않는다 |
| `record.photo-status.28` | F2 | edge | 자동 재시도 중에는 `!`, 알약, 장수가 그대로이고 고리가 없다 |
| `record.photo-status.29` | F6 | edge | 카드가 창 밖일 때 윗줄에서 고르면 윗줄이 말하고 스크롤해도 옮겨 가지 않는다 |
| `record.photo-status.30` | F5 | failure | 기록 화면의 올라간 줄과 거절된 줄은 다시 열기 전까지 자리를 지킨다 |
| `record.photo-status.31` | F6 | edge | 돌아보기에서 연결 없이 떼기만 하면 상태 칸이 `아직 올리지 못했어요`를 말한다 |
| `record.photo-status.32` | F1 | failure | 못 올린 날에 새 사진을 더해도 못 올린 칸과 장수가 남는다 |
| `record.photo-status.33` | F2 | failure | 누른 직후 연결이 끊기면 연결 대기가 되고 연결되면 올라간다 |
| `record.photo-status.34` | F3 | failure | 새 사진을 읽거나 저장하지 못하면, 또 담는 동안 앱을 닫으면 옛 사진이 남는다 |
| `record.photo-status.35` | F3 | failure | 실패 두 장 중 하나를 바꾸면 새 사진이 올라간다 |
| `record.photo-status.36` | F3 | failure | 고르는 동안 대상이 올라가거나 바뀌면 고른 사진은 맨 뒤에 붙는다 |
| `record.photo-status.37` | F3 | failure | `지우기`를 저장하지 못하면 알리고 사진과 시트를 둔다 |
| `record.photo-status.38` | F3 | edge | 연결 없이 못 올린 사진을 지우면 안 보낸 기록이 생기지 않는다 |
| `record.photo-status.39` | F4 | failure | 못 올린 사진을 떼면 장수가 줄고 되돌리면 다시 보내며, 뒤의 사진은 막히지 않는다 |
| `record.photo-status.40` | F4 | failure | 저장에 실패한 사진이 앱 바 수에 든다 |
| `record.photo-status.41` | F6 | happy | 올라간 뒤 사진첩에 돌아오면 카드에 있다 |
| `record.photo-status.42` | F6 | failure | 머무는 동안 폴더와 `이 달의 한 장`의 아래가 밀리지 않는다 |
| `record.photo-status.43` | F6 | failure | 연결 없이 처음 보는 달에서는 윗줄이 말한다 |
| `record.photo-status.44` | F5 | edge | 사진을 바꾼 기록 줄은 그 자리에 있고 초점이 남는다 |

고쳐 써야 하는 시나리오:

| id | 바뀌는 것 |
| --- | --- |
| `record.photo.09` | 거절 이유는 시트에서 보이고 사진은 그날에 남는다 |
| `record.photo.15`, `.19`, `.20` | 띠의 `다시 해보기` 대신 상태 칸 |
| `record.photo.21`, `.22`, `.23`, `.24`, `.27` | 띠 대신 시트와 상태 칸. 못 읽은 칸은 `다른 사진 고르기` |
| `record.photo.25` | `닫기`가 없고 확인 창의 말이 바뀐다 |
| `app.photo.03`, `.07`, `.09` | 띠 대신 상태 칸과 시트 |
| `app.design.29`, `.30`, `.73` | 사진 실패 상태, 바로 옮기기, 수 |
| `app.design.82` | 칸의 글과 띠 |
| `app.review.22` | 다시 해보기의 자리 |
| `app.offline.25` | 사진 & 일기 머리의 말이 상태 칸으로 옮겨 간다 |
| `app.offline.40` | 거절 동안 사진이 그날에 보인다 |
| `schedule.day-scroll.24` | 탭 막대 위의 실패 줄이 없어진다 |

## 7. 깨질 시험

| 파일(`apps/web/test`) | 까닭 |
| --- | --- |
| `photo-places-dom`, `photo-places-restart-dom`, `photo-places-windows-dom` | 띠를 찾아 `다시 해보기`, `닫기`, `지우기`를 누른다 |
| `photo-place-focus-dom` | 띠의 단추 뒤 초점 |
| `photo-pick-dom` | 띠의 글과 단추(`app.photo.01`, `.03`, `.07`, `app.review.22`) |
| `photo-order-dom`, `support/photo-order` | 올리기 실패 띠로 다시 보낸다 |
| `photo-sending-dom` | 칸의 글과 올리기 실패 띠(`app.design.82`, `app.photo.09`, `.10`) |
| `photo-strip-browser` | 띠가 열리고 닫히는 동안의 밀림을 잰다. 띠 시험은 D40 시험으로 바꾸고 작은 그림이 또렷해지는 시험은 남긴다 |
| `status-slot-dom`, `design-appbar-browser`, `support/status` | 상태의 종류와 누름 |
| `rejected-dom`, `rejected-flow-dom` | 사진 줄의 단추와 앱 바 수를 단언하면 바뀐다 |
| `offline-status-dom`, `offline-cache-dom`, `flicker-writes-dom`, `calendar-status-feedback-dom`, `outbox-audit-dom`, `update-guard-dom`, `unsent`, `record-web`, `shell-browser` | 사진 첨부나 상태 자리를 참조한다. 돌려서 확인한다 |
| `day-scroll-notice-browser`, `day-scroll-wide-browser`, `day-content-browser`, `day-content-dom`, `day-review-dom` | 빈 상태 자리와 탭 막대 위 실패 줄, 사진 문구의 단언 |

## 8. 앞의 리뷰 지적이 닫힌 곳

| 지적 | 닫힌 곳 |
| --- | --- |
| P1: 띠가 없어지면 못 읽은 묶음을 다시 채울 길이 없다 | brief F3의 `못 읽음 … 누른 칸부터 채운다`, F3 인수 기준의 세 칸 확인. 이 메모 3절의 `batch`, 시나리오 `.26` |
| P2: 창이 둘일 때가 없다 | 창끼리 알리기는 하지 않는다. brief `Out of scope` 마지막 줄, F3과 F5의 다른 창 시트 규칙, F7 실패 경로와 인수 기준. 시나리오 `.27` |
| P3: 자동 재시도 중의 모양 | brief F2의 `자동 재시도 중에는` 줄, 시나리오 `.28` |
| P3: D28 예외가 거절을 빠뜨렸다 | brief `Questions and assumptions`의 D28 줄 |

2라운드의 지적:

| 지적 | 닫힌 곳 |
| --- | --- |
| 2.1 낡은 캐시를 쥔다 | brief F6의 `사진첩이 쥐고 놓는 것` 표, 3절의 `낡음`, `.41` |
| 2.2 폴더와 `이 달의 한 장`이 밀린다 | 같은 표와 F6 인수 기준, 3절의 쓰는 곳 셋, `.42` |
| 2.3 떼기가 줄을 멈춘다 | 3절 `사진 줄 규칙`, `.35` |
| 2.4 뗀 사진이 앱 바에 남는다 | brief F3의 `떼기`, F4 인수 기준, 3절의 표, `.39` |
| 2.5 바꾸다 사진을 잃는다 | brief F3의 한 번에 바꾸기와 실패 경로, 3절 `바꾸기`, `.34` |
| 2.6 고른 사진이 버려진다 | brief F3의 `고르는 동안` 줄, `.36` |
| 2.7 지운 사진이 안 보낸 기록으로 남는다 | brief F3의 `지운 사진은` 줄, 3절의 `ignoreMissing`, `.38` |
| 2.8 저장 실패가 앱 바에서 빠진다 | brief F4의 첫 줄과 인수 기준, `.40` |
| 2.9 못 읽은 달에서 아무도 말하지 않는다 | brief F6 윗줄 표, `.43` |
| 2.10 저장 실패 경로 | brief F3 실패 경로와 인수 기준, `.34`, `.37` |
| 2.11 담당과 계약 | 4절의 표 |
| 2.12 바꾼 줄의 초점 | brief F5의 `바꾼 줄은`, F8 초점 표, `.44` |

## 9. 남은 위험

- 올리기 실패는 메모리에만 있다. 다시 켠 직후에는 다시 보내는 중으로 보이고, 다시 실패해야 앱 바의 수가 선다.
- 상태 칸 120px를 늘 비워 두어 384px에서 사진이 두 장 반 보인다.
- 좁은 상태 칸의 `1장 ›`에는 `못 올렸어요`라는 글이 없다.
- 윗줄이 말하기로 한 날의 카드는 그동안 조용해, 그 카드로 스크롤한 뒤에는 앱 바의 수만 보인다.
- 사진첩에 머무는 동안에는 다른 기기에서 더한 사진도 카드에 없다. 다음에 들어오면 보인다.
- 일기를 고친 직후 뒤 읽기가 닿기 전에, 덮어 맞출 수 없는 변경(새 카드 등)으로 들어오면 읽는 모양이 잠깐 선다.
- 답만 못 받은 attach를 서버가 떼기보다 늦게 처리하면 지운 사진이 다시 보일 수 있다. 그때는 한 번 더 뗀다.
- 그림은 데스크톱 headless 브라우저로 그렸다. 실기기, 기기 글꼴, 실제 올리기 속도, 화면 낭독기는 확인하지 않았다.
