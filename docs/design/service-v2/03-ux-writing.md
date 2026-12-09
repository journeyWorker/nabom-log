# 나봄로그 화면 문구

화면 문구를 쓰는 원칙과, 지금 앱의 문구 611개를 하나씩 판정한 교체표다. 이 문서를 읽으면 어떤 문구를 왜 바꾸는지와 새 화면에 들어갈 문장을 알 수 있다.

또뚱이는 시를 전공했다. 낱말 하나가 어색하면 알아채고, 기계가 쓴 문장을 사람이 쓴 문장과 구별한다. 그래서 문구는 기능 설명보다 엄격하게 본다.

- 화면 구조: `01-service-map.md`, 상태와 전환: `02-flows.md`
- 지금 쓰는 규칙: `docs/design/system/copy.md`. 이 문서는 그 규칙을 유지하고 W1~W8을 더한다. 겹치는 곳은 이 문서를 따른다. 바뀌는 곳은 하나다. 규칙 9는 완료 순간에 느낌표를 허용하지만 W6은 허용하지 않는다.
- 판정 결과: 유지 391개, 교체 183개, 삭제 37개.

## 1. 지금 문구에서 걸리는 것

지금 문구 611개를 읽으며 센 것이다.

| 걸리는 것 | 개수 | 예 |
|---|---|---|
| 같은 상투구의 반복 | `연결을 확인하고 다시 시도해 주세요`류 16개 | 불러오지 못한 화면마다 같은 문장이 붙는다 |
| 원인과 처리를 기계적으로 이은 문장 | `…라 원래대로 돌렸어요` 11개 | `이미 다른 날로 옮겨 간 일정이라 원래대로 돌렸어요. 옮겨 간 날에서 다시 해 주세요.` |
| 앱 내부를 가리키는 낱말 | `반영` 18개, `기기` 16개, `올리지 못한` 12개, `폐기` 11개, `서버` 10개 | `서버에는 반영된 적이 없어서 지우면 이 기기에서 사라져요.` |
| 화면이 자기를 설명하는 문장 | 5개 | `CLI·MCP용 열쇠예요. 값은 만들 때 한 번만 보여요.`, `보냄: 받았어요 · 전달됨: 만드는 사람이 보고 있어요 · 반영됨: 고쳤어요` |
| 한 화면에 같은 문장 | 앞날의 하루 화면 | `아직 오지 않은 날이라 남길 수 없어요`가 감정, 루틴, 사진 & 일기 아래에 세 번 나온다 |
| 뜻이 둘로 읽히는 낱말 | 1개 | `반복할 일을 골라 주세요`의 `일`이 날짜인지 할 일인지 모호하다 |
| 진단 값의 노출 | 제안·불편 화면 | `형식 1`, `저장 방식: 임시`, `올리지 못한 기록 수 0` |

## 2. 원칙

**W1. 라벨만 둔다.** 버튼과 칸에는 이름만 쓴다. 화면이 무엇을 하는 곳인지, 버튼을 누르면 어떻게 되는지 설명하는 문장을 두지 않는다. 문장은 상태와 실패에만 쓴다. 설명이 필요해 보이면 라벨을 고친다. `만들기` 아래에 열쇠가 무엇인지 설명하는 대신 버튼을 `접근 키 만들기`로 쓴다.

**W2. 또뚱이의 일로 말한다.** 앱 안에서 일어나는 일을 가리키는 낱말을 쓰지 않는다. 또뚱이에게는 기록이 저장됐는지, 아직인지, 안 됐는지만 있다.

| 쓰지 않는 말 | 쓰는 말 |
|---|---|
| 서버, 서버에서, 서버가 | 쓰지 않는다. 주어 없이 `저장되지 않았어요` |
| 반영하지 못한 기록 | 저장되지 않은 기록 |
| 아직 올리지 못한 기록 | 저장을 기다리는 기록 |
| 올리다(기록에) | 저장하다. `올리다`는 사진에만 쓴다 |
| 이 기기 | 이 휴대폰(휴대폰에서), 이 컴퓨터(그 밖에서) |
| 다른 기기에서 | 다른 곳에서 |
| 동기화, 요청, 대기, 형식, 회차 | 쓰지 않는다 |
| 원래대로 돌렸어요 | 일어난 일만 말한다. 되돌린 것은 화면에서 보인다 |

**W3. 한 번만 말한다.** 같은 문장을 한 화면에 두 번 쓰지 않고, 화면마다 같은 꼬리 문장을 붙이지 않는다. 불러오지 못한 화면은 제목 한 줄(`이 달을 불러오지 못했어요`)과 `다시 시도` 버튼이면 된다. 원인을 아는 경우에만 두 번째 문장을 쓴다.

**W4. 일어난 일 한 문장, 할 일 한 문장.** 실패는 두 문장을 넘지 않는다. 첫 문장은 일어난 일, 둘째 문장은 할 수 있는 일이다. 원인과 처리를 `…라 …했어요`로 한 문장에 묶지 않는다. 할 일이 없으면 한 문장으로 끝낸다.

**W5. 일상의 낱말을 쓴다.** `폐기`는 `지우기`, `만료일`은 `…까지`, `종료일`은 `끝나는 날`, `상세`는 `열기`다. 뜻이 둘로 읽히는 낱말은 바꾼다. 한 개념에는 한 낱말만 쓴다(미루다, 해내다, 추가, 삭제, 버리기, 보관, 지우기는 `copy.md` 규칙 3의 뜻 그대로다).

**W6. 축하는 사실로 말한다.** 해낸 순간에는 해낸 것을 말한다: `오늘 계획 5개, 다 해냈어요`. `대단해요`, `최고예요`, `화이팅` 같은 평가와 응원을 쓰지 않는다. 느낌표와 이모지를 쓰지 않는다(D16 유지). 똥구리의 말만 예외이고, 그 말은 승상이 직접 고쳐 쓰는 자리다(§4.7).

**W7. 표기.**

| 대상 | 표기 | 예 |
|---|---|---|
| 날짜(목록, 흔적) | 월/일과 요일 | `11/27 금` |
| 날짜(제목) | 월 일 요일 | `11월 26일 목요일` |
| 시각 | 오전·오후와 12시간 | `오전 9:00`, `오후 7:30` |
| 시간 범위 | 줄표, 같은 오전·오후는 한 번 | `오후 7:30 – 9:30`, `오전 11:00 – 오후 1:00` |
| 날짜 범위 | 줄표 | `11/28 – 11/30` |
| 남은 날 | D-숫자 | `D-18`, 당일은 `오늘` |
| 개수 | 숫자와 단위 | `3개`, `2장`, `4일` |
| 조사 | 받침에 맞춘다 | `'운동'을 보관했어요`, `11/27 금으로 미뤘어요` |
| 사용자가 쓴 말 | 작은따옴표 | `'독서 모임' 삭제` |
| 구분 | 가운뎃점 | `해냄 4 · 미룸 1` |

**W8. 소리 내어 읽어 걸리지 않게 쓴다.** 한 문장은 두 줄(390px에서 50자)을 넘지 않는다. `~하는 중이에요`보다 `~하고 있어요`를 쓴다. 같은 종결어미가 세 줄 연달아 놓이지 않게 한다. 명사를 겹쳐 쌓지 않는다(`내보내기 상태` → `내보내기`).

검사에 더할 금지어: 지금의 `연체`, `실패`, `놓쳤`, `깨졌`에 `서버`, `동기화`, `폐기`, `만료`, `반영하지 못`, `이 기기`를 더한다. `반영함`(내가 보낸 제안의 상태)과 `기기`(제안·불편에 함께 보내는 정보, 테마의 `기기 설정대로`)는 그대로 쓴다.

## 3. 지금 문구의 교체표

`규칙` 칸은 바꾸는 이유다. W1~W8은 §2의 원칙, `IA`는 화면 구조가 바뀌어서(`01-service-map.md`), `F5`·`F8`은 `02-flows.md`의 규칙 때문이다. `(지움)`은 그 문구가 화면에서 없어진다는 뜻이다. 표 아래의 `유지`는 그대로 쓰는 문구다.


### 3.1 로그인과 초대 (`auth`, 17개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `deniedTitle` | 초대된 계정이 아니에요 | 초대받은 계정이 아니에요 | W5 |
| `revokedDetail` | 다시 초대받기 전에는 들어올 수 없어요. 이 기기에 쓴 기록은 그대로 있어요. | 다시 초대받으면 들어올 수 있어요. 이 휴대폰에 쓴 기록은 그대로 있어요. | W2 |
| `logoutPending` | 아직 올리지 못한 기록 {count}개가 있어요. 로그아웃하면 이 기기에 남고, 같은 계정으로 다시 로그인하면 올라가요. | 아직 저장을 기다리는 기록이 {count}개 있어요. 로그아웃해도 이 휴대폰에 남아 있다가, 같은 계정으로 다시 로그인하면 저장돼요. | W2 |
| `inviteAdd` | 초대 추가 | 초대하기 | W5 |

유지 13개: `google` Google로 로그인 · `failedTitle` 로그인하지 못했어요 · `failedDetail` 다시 눌러 주세요. · `deniedDetail` 초대받은 Google 계정으로 다시 로그인해 주세요. · `deniedAction` 다른 계정으로 로그인 · `revokedTitle` 초대가 취소됐어요 · `logout` 로그아웃 · `invites` 초대 · `inviteEmail` 이메일 · `inviteRevoke` 초대 취소 · `inviteEmpty` 초대한 사람이 아직 없어요 · `inviteInvalid` 이메일 주소를 확인해 주세요 · `inviteDuplicate` 이미 초대한 이메일이에요

### 3.2 내보내기와 가져오기 (`backup`, 99개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `export.intro` | 일정, 루틴, 감정, 일기를 기록 파일 하나로 받아요. | (지움) | W1 |
| `export.request` | 기록 내보내기 | 기록 파일 만들기 | W5 |
| `export.requestAgain` | 새로 내보내기 | 새로 만들기 | W5 |
| `export.requesting` | 요청하는 중 | (지움) | F5 |
| `export.pending` | 기록 파일을 만드는 중이에요 | 기록 파일을 만들고 있어요 | W8 |
| `export.photosNext` | 다음 사진 받기 | 남은 사진 받기 | W5 |
| `export.help.bundle` | 가져오기에서 고르는 파일 | 나봄로그로 다시 가져올 때 쓰는 파일 | W2 |
| `export.help.photos` | 가져오기에서 함께 고르는 사진 묶음 | 기록 파일과 함께 가져오는 사진 | W2 |
| `export.help.someday` | 언젠가 목록을 다른 캘린더 앱에서 여는 파일 | 다른 캘린더 앱에서 여는 언젠가 목록 | W8 |
| `export.buildFailedDetail` | 잠시 뒤 다시 시도해 주세요. | 잠시 뒤에 다시 만들어 주세요. | W3 |
| `export.expired` | 받을 수 있는 기간이 지났어요. 다시 내보내 주세요. | 받을 수 있는 날이 지났어요. 새로 만들어 주세요. | W5 |
| `export.requestError` | 내보내기를 시작하지 못했어요. 연결을 확인하고 다시 시도해 주세요. | 기록 파일을 만들지 못했어요. 잠시 뒤에 다시 눌러 주세요. | W3 |
| `export.receiveError` | 받지 못했어요. 연결을 확인하고 다시 시도해 주세요. | 파일을 받지 못했어요. 다시 눌러 주세요. | W3 |
| `export.loadTitle` | 내보내기 상태를 불러오지 못했어요 | 내보내기를 불러오지 못했어요 | W2 |
| `export.loadDetail` | 연결을 확인하고 다시 시도해 주세요. | (지움) | W3 |
| `export.photoPartSaved` | 사진 {done}/{total}장을 받았어요. 나머지는 다음 파일로 받아요. | 사진 {total}장 중 {done}장을 받았어요. 남은 사진은 다음 파일에 담겨요. | W8 |
| `export.photosWaiting` | 아직 올라가지 않은 사진 {count}장은 담지 않았어요 | 아직 저장을 기다리는 사진 {count}장은 빠졌어요 | W2 |
| `export.photosMissing` | 서버에서 찾지 못한 사진 {count}장은 담지 않았어요 | 찾지 못한 사진 {count}장은 빠졌어요 | W2 |
| `offline` | 연결이 없어서 지금은 할 수 없어요. 연결되면 다시 해 주세요. | 연결되면 할 수 있어요 | W3 |
| `import.pickHelp` | 내보내기에서 받은 기록 파일(.json)을 골라요. 지금 기록에 더해져요. | (지움) | W1 |
| `import.checking` | 파일을 확인하는 중이에요 | 파일을 읽고 있어요 | W8 |
| `import.tooLarge` | 파일이 너무 커서 읽을 수 없어요. 나봄로그에서 내보낸 기록 파일을 골라 주세요. | 파일이 너무 커요. 나봄로그에서 내보낸 기록 파일을 골라 주세요. | W4 |
| `import.format` | 나봄로그의 기록 파일이 아니거나 버전이 달라요. 내보낸 기록 파일을 골라 주세요. | 나봄로그의 기록 파일이 아니에요. 내보내기에서 받은 파일을 골라 주세요. | W2 |
| `import.unreadable` | 파일을 읽을 수 없어요. 다른 파일을 골라 주세요. | 파일을 읽지 못했어요. 다른 파일을 골라 주세요. | W4 |
| `import.uploadError` | 파일을 올리지 못했어요. 연결을 확인하고 다시 골라 주세요. | 파일을 보내지 못했어요. 다시 골라 주세요. | W3 |
| `import.gone` | 미리보기를 닫았거나 7일이 지나 가져올 수 없어요. 파일을 다시 골라 주세요. | 미리보기를 닫았거나 7일이 지났어요. 파일을 다시 골라 주세요. | W4 |
| `import.loadTitle` | 가져오기 상태를 불러오지 못했어요 | 가져오기를 불러오지 못했어요 | W2 |
| `import.loadDetail` | 연결을 확인하고 다시 시도해 주세요. | (지움) | W3 |
| `import.otherAccountTitle` | 다른 계정에서 내보낸 파일 | 다른 계정의 파일이에요 | W8 |
| `import.otherAccountConfirm` | 이 파일을 내 기록에 더해요 | 내 기록에 더하기 | W1 |
| `import.otherAccountNeeded` | 다른 계정의 파일이에요. 확인을 체크하면 가져올 수 있어요. | '내 기록에 더하기'를 체크하면 가져올 수 있어요 | W3 |
| `import.exportedAt` | 내보낸 시각 {when} | {when}에 내보냄 | W8 |
| `import.range` | 기록 날짜 {from} ~ {to} | {from} – {to}의 기록 | W7 |
| `import.nothingToAddReason` | 더해질 기록이 없어서 가져올 수 없어요. | (지움) | W3 |
| `import.notEntered` | 들어오지 않는 기록 {count}개 | 가져오지 않는 기록 {count}개 | W5 |
| `import.reason.plugin-off` | 꺼진 기능의 기록 | 지금 쓰지 않는 기능의 기록 | W2 |
| `import.reason.newer-version` | 더 새로운 버전의 기록 | 더 새 버전의 나봄로그에서 쓴 기록 | W8 |
| `import.reason.subject-missing` | 이어질 기록이 없는 기록 | 속한 일정이나 루틴이 없는 기록 | W2 |
| `import.restoreAgain` | 다시 시도 | 이어서 가져오기 | W5 |
| `import.closeError` | 닫지 못했어요. 연결을 확인하고 다시 시도해 주세요. | 닫지 못했어요. 다시 눌러 주세요. | W3 |
| `import.photoPackError` | 사진 묶음을 읽을 수 없어요. 다른 파일을 골라 주세요. | 사진 묶음을 읽지 못했어요. 다른 파일을 골라 주세요. | W4 |
| `import.confirmDetail` | 되돌릴 수 없어요. 지금 기록은 그대로 두고 파일의 기록만 더해요. | 지금 기록은 그대로 두고 파일의 기록을 더해요. 더한 뒤에는 되돌릴 수 없어요. | W4 |
| `import.applyError` | 가져오기를 시작하지 못했어요. 연결을 확인하고 다시 시도해 주세요. | 가져오기를 시작하지 못했어요. 다시 눌러 주세요. | W3 |
| `import.busy` | 다른 가져오기가 진행 중이에요. 끝난 뒤 다시 해 주세요. | 먼저 시작한 가져오기가 아직 끝나지 않았어요. 끝난 뒤에 다시 해 주세요. | W5 |
| `import.digest` | 미리보기와 다른 파일이에요. 파일을 다시 골라 주세요. | 미리보기에서 본 파일과 달라요. 파일을 다시 골라 주세요. | W8 |
| `import.progressLost` | 진행 상황을 읽지 못했어요. 서버가 이어서 가져오니 연결이 돌아오면 다시 열어 주세요. | 어디까지 가져왔는지 읽지 못했어요. 가져오기는 계속되고 있으니 연결되면 다시 열어 주세요. | W2 |
| `import.failedDetail` | 다시 시도하면 이어서 가져와요. | 멈춘 곳부터 이어서 가져올 수 있어요. | W8 |
| `import.donePhotosLeftTitle` | 기록은 가져왔어요. 사진 {count}장은 올리지 못했어요 | 기록은 가져왔어요. 사진 {count}장이 남았어요 | W8 |
| `import.added` | 추가된 기록 {count}개 | 더한 기록 {count}개 | W5 |
| `import.photosUploading` | 사진 올리는 중 {done}/{total}장 | 사진 {done}/{total}장 올리는 중 | W7 |
| `import.photoReason.unreadable` | 사진 묶음에서 읽을 수 없는 사진이에요 | 사진 묶음에서 읽지 못한 사진이에요 | W4 |
| `import.photoReason.refused` | 서버가 받지 않은 사진이에요 | 받을 수 없는 사진이에요 | W2 |
| `import.photoReasonCount.unreadable` | 사진 묶음에서 읽을 수 없는 사진 {count}장 | 사진 묶음에서 읽지 못한 사진 {count}장 | W4 |
| `import.photoReasonCount.refused` | 서버가 받지 않은 사진 {count}장 | 받을 수 없는 사진 {count}장 | W2 |

유지 45개: `export.title` 내보내기 · `export.readyUntil` {date}까지 받을 수 있어요 · `export.receive` 기록 파일 받기 · `export.photos` 사진 받기 · `export.calendar` 캘린더 파일 받기 · `export.someday` 언젠가 파일 받기 · `export.help.calendar` 다른 캘린더 앱에서 여는 파일 · `export.received.bundle` 기록 파일을 받았어요 · `export.received.calendar` 캘린더 파일을 받았어요 · `export.received.someday` 언젠가 파일을 받았어요 · `export.buildFailedTitle` 기록 파일을 만들지 못했어요 · `export.photoProgress` 사진 {done}/{total}장 받는 중 · `export.photosSaved` 사진 {count}장을 받았어요 · `export.photosNone` 받을 사진이 없어요 · `import.title` 가져오기 · `import.pick` 기록 파일 고르기 · `import.pickAnother` 다른 파일 고르기 · `import.unchanged` 지금 기록은 바뀌지 않았어요. · `import.addsTitle` 더해질 기록 · `import.nothingToAdd` 더해질 기록이 없어요 · `import.kind.plans` 일정 {count}개 · `import.kind.routines` 루틴 {count}개 · `import.kind.stickers` 스티커 {count}개 · `import.kind.emotions` 감정 {count}개 · `import.kind.diaries` 일기 {count}개 · `import.kind.photos` 사진 {count}개 · `import.alreadyThere` 이미 있는 기록 {count}개 · `import.reason.subject-exists` 지금 기록과 겹치는 기록 · `import.reason.sticker-taken` 이미 스티커가 붙은 자리의 기록 · `import.reason.other` 그 밖의 기록 · `import.reasonLine` {reason} {count}개 · `import.restore` 가져오기 · `import.close` 닫기 · `import.photoPick` 사진 묶음 고르기 · `import.photoRepick` 사진 묶음 다시 고르기 · `import.photoPicked` {name} · 사진 {count}장 · `import.confirmTitle` 기록을 가져올까요? · `import.applying` 가져오는 중 · `import.progress` {done}/{total} · `import.failedTitle` 가져오기가 중간에 멈췄어요 · `import.doneTitle` 가져왔어요 · `import.photosUploaded` 올린 사진 {count}장 · `import.photoReason.network` 연결이 끊겨 올리지 못한 사진이에요 · `import.photoReasonCount.network` 연결이 끊겨 올리지 못한 사진 {count}장 · `import.photosRetry` 사진 다시 올리기

### 3.3 캘린더 (`calendar`, 15개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `more` | +{count}개 | +{count} | W7 |
| `stale` | 연결이 없어 마지막으로 본 모습이에요 | (지움) | F8 |
| `loadTitle` | 캘린더를 불러오지 못했어요 | 이 달을 불러오지 못했어요 | W5 |
| `loadDetail` | 연결을 확인하고 다시 시도해 주세요. | (지움) | W3 |
| `addToday` | 오늘 일정 추가 | (지움) | IA |
| `importRecords` | 기록 가져오기 | (지움) | IA |

유지 9개: `gridLabel` {year}년 {month}월 캘린더 · `cellLabel` {month}월 {day}일, 일정 {count}개, 해낸 일 {done}개 · `cellLabelEmpty` {month}월 {day}일 · `cellToday` 오늘 · `cellPostponed` 미룬 일 {count}개 · `cellBonus` 보너스 스티커 {count}개 · `cellRoutine` 루틴 스티커 {count}개 · `cellMood` 감정 {name} · `cellPhoto` 사진 있음

### 3.4 공통 (`common`, 46개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `menu` | 메뉴 | (지움) | IA |

유지 45개: `appName` 나봄로그 · `close` 닫기 · `cancel` 취소 · `save` 저장 · `delete` 삭제 · `add` 추가 · `retry` 다시 시도 · `back` 뒤로 · `undo` 되돌리기 · `loading` 불러오는 중 · `today` 오늘 · `prevMonth` 이전 달 · `nextMonth` 다음 달 · `weekdayShort.0` 일 · `weekdayShort.1` 월 · `weekdayShort.2` 화 · `weekdayShort.3` 수 · `weekdayShort.4` 목 · `weekdayShort.5` 금 · `weekdayShort.6` 토 · `weekdayLong.0` 일요일 · `weekdayLong.1` 월요일 · `weekdayLong.2` 화요일 · `weekdayLong.3` 수요일 · `weekdayLong.4` 목요일 · `weekdayLong.5` 금요일 · `weekdayLong.6` 토요일 · `monthTitle` {year}년 {month}월 · `monthShort` {month}월 · `fullDate` {month}월 {day}일 {weekday} · `shortDate` {month}/{day} · `shortDateWeekday` {month}/{day} {weekday} · `category.todo` 할 일 · `category.appointment` 약속 · `category.anniversary` 기념일 · `category.important` 중요일정 · `category.fixed` 고정일정 · `status.done` 함 · `status.open` 안함 · `status.postponed` 미룸 · `tab.calendar` 캘린더 · `tab.someday` 언젠가 · `tab.growth` 성장 & 사진첩 · `tabBar` 탭 · `someday` 언젠가

### 3.5 하루와 일정 (`day`, 39개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `back` | 캘린더로 | (지움) | IA |
| `ahead` | 아직 오지 않은 날이라 남길 수 없어요 | (지움) | W3 |
| `detail` | {title} 상세 | {title} 열기 | W5 |
| `recurring` | 매월 반복 | (지움) | IA |
| `formTitleAdd` | 일정 추가 | (지움) | IA |
| `cannotCancel` | {date}에 이미 해낸 일이라 미룸을 취소할 수 없어요 | {date}에 이미 해낸 일이라 취소할 수 없어요 | W3 |
| `cannotCancelSomeday` | 언젠가에서 이미 해낸 일이라 미룸을 취소할 수 없어요 | 이미 해낸 일이라 취소할 수 없어요 | IA |
| `deleteDetail` | 일정과 캘린더의 자리가 사라져요. | 이 일정이 캘린더에서 사라져요. | W8 |
| `stale` | 연결이 없어 마지막으로 본 모습이에요 | (지움) | F8 |
| `goneDetail` | 다른 기기에서 지웠거나 다른 날로 미뤘을 수 있어요. | 지웠거나 다른 날로 미룬 일정일 수 있어요. | W2 |
| `goneBack` | 하루로 돌아가기 | 그날로 돌아가기 | W5 |

유지 28개: `sectionSchedule` 일정 · `summaryDone` {total}개 중 {done}개 해냄 · `summaryPostponed` 미룸 {count} · `summaryBonus` 보너스 스티커 {count} · `add` 일정 추가 · `rowDone` {title}, 함 · `rowOpen` {title}, 안함 · `rowPostponed` {title}, {to}{ro} 미룸 · `toggleToDone` 함으로 바꾸기 · `toggleToOpen` 안함으로 바꾸기 · `postponedMark` 미룸 · `trace` → {to} · `traceSomeday` → 언젠가 · `from` {date}에서 미룸 · `early` 일찍 해냄 · `more` 더 해냄 · `formTitleEdit` 일정 · `titleLabel` 제목 · `categoryLabel` 카테고리 · `dateLabel` 날짜 · `postpone` 미루기 · `cancelPostpone` 미룸 취소 · `viewDate` {date} 보기 · `postponedToast` {to}{ro} 미뤘어요 · `postponedSomedayToast` 언젠가로 미뤘어요 · `canceledToast` 미룸을 취소했어요 · `deleteTitle` '{title}' 삭제 · `gone` 지워진 일정이에요

### 3.6 미루기 시트 (`deferral`, 7개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `pickerHint` | 내일부터 고를 수 있어요 | (지움) | W1 |

유지 6개: `label` 미루기 · `tomorrow` 내일 · `pickDate` 날짜 고르기 · `someday` 언젠가 · `close` 닫기 · `pickerBack` 뒤로

### 3.7 오류 (`errors`, 24개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `loadDetail` | 연결을 확인하고 다시 시도해 주세요. | (지움) | W3 |
| `saveDetail` | 저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요. | 저장하지 못했어요. 다시 눌러 주세요. | W3 |
| `gone` | 지워진 일정이라 줄에서 뺐어요 | 이미 지워진 일정이에요 | W4 |
| `sameDay` | 같은 날로는 미룰 수 없어요 | 다른 날을 골라 주세요 | W4 |
| `conflict` | 서버에서 받지 않아 원래대로 돌렸어요. 잠시 뒤 다시 해 주세요. | 저장되지 않아 처음대로 돌려놨어요. 잠시 뒤에 다시 해 주세요. | W2 |
| `itemConflict` | 다른 기기에서 이미 바뀐 일정이라 원래대로 돌렸어요. 화면을 확인하고 다시 해 주세요. | 다른 곳에서 먼저 고친 일정이에요. 지금 모습을 보고 다시 고쳐 주세요. | W4 |
| `conflictExists` | 이미 올라간 일정이라 한 번만 남겼어요. | 같은 일정이 이미 있어서 하나만 남겼어요. | W2 |
| `conflictSomedayDone` | 날짜가 없는 일정이라 해내지 못했어요. 날짜로 올린 뒤 다시 해 주세요. | (지움) | IA |
| `conflictMoved` | 이미 다른 날로 옮겨 간 일정이라 원래대로 돌렸어요. 옮겨 간 날에서 다시 해 주세요. | 이미 다른 날로 미룬 일정이에요. 미룬 날에서 해 주세요. | W4 |
| `conflictDone` | 이미 해낸 일정이라 원래대로 돌렸어요. | 이미 해낸 일정이에요. | W4 |
| `conflictNotMoved` | 미룬 적 없는 일정이라 원래대로 돌렸어요. | 미룬 적이 없는 일정이에요. | W4 |
| `conflictChainDone` | 미룬 날에 이미 해낸 일정이라 미룸을 그대로 뒀어요. | 미룬 날에 이미 해내서 미룸을 그대로 뒀어요. | W8 |
| `conflictChainEnded` | 반복이 그 날을 더는 만들지 않아 미룸을 취소하지 못했어요. | 반복이 끝난 날이라 미룸을 취소하지 못했어요. | W2 |
| `seriesConflict` | 이미 만들어진 반복 일정이라 한 번만 남겼어요. | 같은 반복 일정이 이미 있어서 하나만 남겼어요. | W2 |
| `seriesGone` | 지워졌거나 그 날에는 없는 반복 일정이라 줄에서 뺐어요 | 지워졌거나 그날에는 없는 반복 일정이에요 | W4 |
| `invalid` | 받을 수 없는 날짜나 제목이라 원래대로 돌렸어요. 내용을 확인하고 다시 해 주세요. | 날짜나 제목을 저장할 수 없었어요. 내용을 보고 다시 해 주세요. | W4 |
| `deviceFull` | 이 기기에 저장하지 못했어요. 저장 공간을 확인해 주세요. | 이 휴대폰에 저장할 자리가 없어요. 저장 공간을 비워 주세요. | W2 |
| `notFoundTitle` | 찾을 수 없는 화면이에요 | 없는 화면이에요 | W8 |
| `unsupportedDetail` | 기록은 이 기기에 남아 있어요. 새로 열면 이어서 올라가요. | 쓴 기록은 이 휴대폰에 그대로 있어요. 새로 열면 이어서 저장돼요. | W2 |

유지 5개: `loadTitle` 불러오지 못했어요 · `titleRequired` 제목을 적어 주세요 · `notFoundDetail` 주소가 바뀌었을 수 있어요. · `unsupportedTitle` 새 버전이 나왔어요 · `reload` 새로 열기

### 3.8 제안·불편 (`feedback`, 48개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `attachedPending` | 올리지 못한 기록 수 | 저장을 기다리는 기록 | W2 |
| `stateDelivered` | 전달됨 | 보는 중 | W5 |
| `stateDone` | 반영됨 | 반영함 | W5 |
| `stateLoadDetail` | 마지막으로 안 상태를 보여 줘요. | (지움) | W3 |
| `devicePersisted` | 저장 방식: 영구 | 기록 보관: 안전함 | W2 |
| `deviceNotPersisted` | 저장 방식: 임시 | 기록 보관: 브라우저가 지울 수 있음 | W2 |
| `osOther` | 기기 종류 알 수 없음 | 알 수 없는 기기 | W8 |
| `reread` | 다시 읽기 | 새로 고침 | W5 |
| `unreadNote` | 상태를 새로 읽지 못했어요. 마지막으로 안 상태를 보여 줘요. | 새로 읽지 못했어요. 마지막으로 읽은 모습이에요. | W8 |
| `stateLegend` | 보냄: 받았어요 · 전달됨: 만드는 사람이 보고 있어요 · 반영됨: 고쳤어요 | (지움) | W1 |
| `attachedBuild` | {build} · 형식 {contract} | {build} ({contract}) | W2 |
| `tooManyKept` | 글은 반영하지 못한 기록에 남겨 뒀어요. | 쓴 글은 저장되지 않은 기록에 남겨 뒀어요. | W2 |
| `notTaken` | 받지 못했어요. 글은 반영하지 못한 기록에 남겨 뒀어요. | 보내지 못했어요. 쓴 글은 저장되지 않은 기록에 남겨 뒀어요. | W2 |
| `offlineNote` | 연결이 없어요. 보내면 이 기기에 두었다가 연결되면 올려요. | 연결이 없어요. 지금 보내면 연결될 때 전해져요. | W2 |
| `stateWaiting` | 올리는 중 | 보내는 중 | W2 |

유지 33개: `entry` 제안·불편 보내기 · `title` 제안·불편 보내기 · `kindLabel` 종류 · `kindIdea` 제안 · `kindBug` 불편 · `textLabel` 내용 · `attachedScreen` 보던 화면 · `attachedVersion` 앱 버전 · `attachedErrors` 최근 오류 · `attachedDevice` 기기 · `attachedNone` 없음 · `send` 보내기 · `needKind` 종류를 골라 주세요 · `needText` 내용을 적어 주세요 · `sentToast` 보냈어요 · `sentList` 내가 보낸 제안·불편 · `sentEmpty` 보낸 제안·불편이 아직 없어요 · `stateSent` 보냄 · `tooMany` 오늘은 더 보낼 수 없어요. 내일 다시 보내 주세요. · `stateLoadTitle` 보낸 제안·불편을 불러오지 못했어요 · `deviceInstalled` 설치한 앱 · `deviceBrowser` 브라우저 · `restore` 이 내용 다시 쓰기 · `attachedTitle` 함께 보내는 정보 · `osIos` iOS · `osAndroid` Android · `attachedSize` 화면 {width}×{height} · `attachedLanguage` 언어 {language} · `attachedZone` 시간대 {zone} · `attachedNever` 일정 제목, 일기, 감정, 사진, 이메일은 보내지 않아요. · `offlineToast` 연결되면 보낼게요 · `waitingToast` 다시 보낼게요 · `seeSent` 보낸 것 보기

### 3.9 성장 & 사진첩 (`growth`, 33개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `banner.loadDetail` | 연결을 확인하고 다시 시도해 주세요. | (지움) | W3 |
| `monthPage.loadDetail` | 연결을 확인하고 다시 시도해 주세요. | (지움) | W3 |
| `card.loadDetail` | 연결을 확인하고 다시 시도해 주세요. | (지움) | W3 |
| `moodDays` | {days}일 | {name} {days}일 | W1 |
| `empty` | 아직 모인 기록이 없어요 | 아직 쌓인 기록이 없어요 | W5 |
| `back` | 성장 & 사진첩으로 | (지움) | IA |
| `stale` | 연결이 없어 마지막으로 본 모습이에요 | (지움) | F8 |
| `moments.moreFailedTitle` | 이전 달을 불러오지 못했어요 | 지난 달을 불러오지 못했어요 | W5 |
| `moments.loadDetail` | 연결을 확인하고 다시 시도해 주세요. | (지움) | W3 |

유지 24개: `line.planned` 계획한 일 {total}개 중 {done}개 해냄 · `line.recovered` 다시 챙긴 일 {count} · `line.bonus` 보너스 스티커 {count} · `banner.loadTitle` 이 달의 숫자를 불러오지 못했어요 · `monthPage.open` 이 달의 한 장 · `monthPage.title` {month}월의 한 장 · `monthPage.green` 이번 달도 초록해. · `monthPage.loadTitle` 사진을 불러오지 못했어요 · `monthPage.pair` 또뚱이와 똥구리 · `card.routines` 루틴 성취 · `card.plans` 일정 · `card.moods` 감정 분포 · `card.recovered` 다시 챙긴 일 · `card.loadTitle` 이 달의 기록을 불러오지 못했어요 · `routineRow` {name} {occurrences}일 중 {stuck}일 · `recoveredRow` {day} 해냄 · `moments.title` 사진첩 · `moments.more` 더 보기 · `moments.none` 이 달에는 남긴 사진과 일기가 없어요 · `moments.previous` 지난 달 보기 · `moments.loadTitle` 사진첩을 불러오지 못했어요 · `moments.open` {date} 열기 · `moments.morePhotos` +{count} · `moments.monthHeading` {year}년 {month}월

### 3.10 홈 화면에 추가 (`install`, 8개)

유지 8개: `title` 홈 화면에 추가 · `button` 앱 설치 · `iosTitle` 홈 화면에 추가 · `iosStep1` 아래의 공유 버튼을 눌러요 · `iosStep2` '홈 화면에 추가'를 골라요 · `iosStep3` 오른쪽 위의 '추가'를 눌러요 · `dismiss` 닫기 · `iosOpen` 설치 방법

### 3.11 조사 (`josa`, 8개)

유지 8개: `euroAfterConsonant` 으로 · `euroOtherwise` 로 · `eulAfterConsonant` 을 · `eulOtherwise` 를 · `eunAfterConsonant` 은 · `eunOtherwise` 는 · `igaAfterConsonant` 이 · `igaOtherwise` 가

### 3.12 메뉴 (`menu`, 4개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `title` | 메뉴 | (지움) | IA |
| `rejected` | 반영하지 못한 기록 | 저장되지 않은 기록 | W2 |

유지 2개: `settings` 설정 · `logoutTitle` 로그아웃할까요?

### 3.13 감정과 일기 (`record`, 41개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `sectionMood` | 감정 | 오늘의 감정 | IA |
| `sectionDiary` | 사진 & 일기 | 오늘의 일기 | IA |
| `moodGroup` | 대표 감정 | 감정 | W5 |
| `saved` | 저장했어요 | (지움) | W3 |
| `unsent` | 아직 올리지 못했어요 | 연결되면 저장돼요 | W2 |
| `rejectedText` | 반영하지 못했어요 | 저장되지 않았어요 | W2 |
| `photoReducing` | 사진 줄이는 중 | 사진 준비하는 중 | W2 |
| `photoReduceFailed` | 사진 {count}장을 줄이지 못했어요. 다른 사진으로 다시 골라 주세요. | 사진 {count}장을 붙이지 못했어요. 다른 사진을 골라 주세요. | W2 |
| `rejectedEmotionMissing` | 목록에 없는 감정이라 원래대로 돌렸어요. 감정을 다시 골라 주세요. | 목록에서 빠진 감정이에요. 감정을 다시 골라 주세요. | W4 |
| `rejectedEmotionConflict` | 숨겼거나 이미 있는 감정이라 원래대로 돌렸어요. 감정 관리에서 확인해 주세요. | 숨겼거나 같은 이름이 있는 감정이에요. 감정 관리에서 봐 주세요. | W4 |
| `rejectedPhotoMissing` | 올라간 사진을 찾지 못해 날에 붙이지 못했어요. 사진을 다시 골라 주세요. | 사진을 붙이지 못했어요. 사진을 다시 골라 주세요. | W2 |
| `rejectedPhotoConflict` | 이미 다른 날에 붙은 사진이라 원래대로 돌렸어요. 그 날에서 뗀 뒤 다시 붙여 주세요. | 다른 날에 붙어 있는 사진이에요. 그날에서 뗀 뒤 다시 붙여 주세요. | W4 |
| `rejectedPhotoInvalid` | 사진을 올리지 못했어요. 다른 사진으로 다시 골라 주세요. | 사진을 올리지 못했어요. 다른 사진을 골라 주세요. | W8 |
| `rejectedPhotoTooLarge` | 사진이 너무 커서 올리지 못했어요. 다른 사진으로 다시 골라 주세요. | 사진이 너무 커요. 다른 사진을 골라 주세요. | W4 |

유지 27개: `manage` 감정 관리 · `change` 바꾸기 · `lineLabel` 한 줄 · `diaryLabel` 일기 · `count` {count}/{max} · `photoAdd` 사진 추가 · `photoOpen` 사진 {n} 크게 보기 · `photoViewer` 사진 · `photoDetach` 떼기 · `photoDetached` 사진을 뗐어요 · `photoUploading` 올리는 중 · `photoLoadFailed` 사진을 열지 못했어요 · `manageTitle` 감정 관리 · `emotionAdd` 감정 추가 · `emotionEdit` {name} 고치기 · `emotionFormAdd` 감정 추가 · `emotionFormEdit` 감정 고치기 · `up` {name} 위로 · `down` {name} 아래로 · `hide` 숨기기 · `show` 다시 보이기 · `hidden` 숨김 · `nameLabel` 이름 · `emojiLabel` 이모지 · `nameBlank` 이름을 적어 주세요 · `nameTooLong` 이름은 8자까지 쓸 수 있어요 · `emojiOne` 이모지를 하나만 적어 주세요

### 3.14 저장되지 않은 기록 (`rejected`, 61개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `title` | 반영하지 못한 기록 | 저장되지 않은 기록 | W2 |
| `pendingTitle` | 아직 올리지 못한 기록 {count}개 | 저장을 기다리는 기록 {count}개 | W2 |
| `rejectedTitle` | 반영하지 못한 기록 {count}개 | 저장되지 않은 기록 {count}개 | W2 |
| `empty` | 반영하지 못한 기록이 없어요 | 저장되지 않은 기록이 없어요 | W2 |
| `copyFailed` | 복사하지 못했어요. 글을 눌러 선택해서 복사해 주세요. | 복사하지 못했어요. 글을 길게 눌러 복사해 주세요. | W8 |
| `resent` | 올릴 기록에 다시 넣었어요 | 다시 보냈어요 | W2 |
| `deleteDetail` | 서버에는 반영된 적이 없어서 지우면 이 기기에서 사라져요. | 저장된 적이 없는 기록이라, 지우면 어디에도 남지 않아요. | W2 |
| `deleteDetailText` | 서버에는 반영된 적이 없어서 지우면 글도 이 기기에서 사라져요. 글은 먼저 복사해 둘 수 있어요. | 저장된 적이 없는 기록이라, 지우면 쓴 글도 사라져요. 글은 먼저 복사해 둘 수 있어요. | W2 |
| `loadDetail` | 이 기기에서 기록을 읽지 못했어요. 다시 시도해 주세요. | (지움) | W3 |
| `expired` | 너무 오래 올리지 못해 받을 수 없어요. 다시 보낼 수 있어요. | 연결되지 않은 채 너무 오래 지났어요. 다시 보내면 저장돼요. | W2 |
| `reused` | 다른 기기의 기록과 맞지 않아 반영하지 못했어요. 이 기록은 지워 주세요. | 다른 곳에서 쓴 기록과 겹쳐서 저장되지 않았어요. 이 기록은 지워 주세요. | W2 |
| `operatorOnly` | 운영자만 할 수 있어서 반영하지 못했어요. 이 기록은 지워 주세요. | 운영자만 할 수 있는 일이에요. 이 기록은 지워 주세요. | W2 |
| `inviteExists` | 이미 초대한 이메일이라 반영하지 못했어요. 이 기록은 지워 주세요. | 이미 초대한 이메일이에요. 이 기록은 지워 주세요. | W2 |
| `inviteGone` | 이미 취소된 초대라 반영하지 못했어요. 이 기록은 지워 주세요. | 이미 취소된 초대예요. 이 기록은 지워 주세요. | W2 |
| `clock` | 기기의 시계가 서버와 많이 달라 받을 수 없어요. 시계를 확인한 뒤 이 기록은 지우고 다시 해 주세요. | 이 휴대폰의 시계가 맞지 않아 저장되지 않았어요. 시계를 맞춘 뒤 이 기록은 지우고 다시 해 주세요. | W2 |
| `textInvalid` | 받을 수 없는 날짜나 글이라 반영하지 못했어요. 글을 복사해 둔 뒤 지우고 다시 써 주세요. | 날짜나 글을 저장할 수 없었어요. 글을 복사해 두고, 이 기록은 지운 뒤 다시 써 주세요. | W2 |
| `textRefused` | 서버에서 받지 않아 반영하지 못했어요. 글을 복사해 둔 뒤 지우고 다시 써 주세요. | 저장되지 않았어요. 글을 복사해 두고, 이 기록은 지운 뒤 다시 써 주세요. | W2 |
| `kind.revertMove` | 미룸 되돌리기 | 미룸 취소 | W5 |
| `kind.restCreate` | 쉬기 만들기 | 쉬기 | W5 |

유지 42개: `resend` 다시 보내기 · `resendTomorrow` 내일부터 다시 보낼 수 있어요 · `delete` 지우기 · `copyText` 글 복사 · `viewDay` {date} 보기 · `copied` 복사했어요 · `deleteTitle` {kind} 기록을 지울까요? · `loadTitle` 불러오지 못했어요 · `menuCount` {count}개 · `dailyLimit` 오늘은 더 보낼 수 없어요. 내일 다시 보내 주세요. · `kind.planItemCreate` 일정 추가 · `kind.planItemUpdate` 일정 고치기 · `kind.planItemDelete` 일정 삭제 · `kind.complete` 함으로 바꾸기 · `kind.reopen` 안함으로 바꾸기 · `kind.move` 일정 미루기 · `kind.seriesCreate` 반복 일정 추가 · `kind.seriesDelete` 반복 일정 삭제 · `kind.occurrenceExclude` 이 날만 삭제 · `kind.feedback` 제안·불편 보내기 · `kind.inviteCreate` 초대 추가 · `kind.inviteDelete` 초대 취소 · `kind.routineCreate` 루틴 추가 · `kind.routineUpdate` 루틴 고치기 · `kind.routineArchive` 루틴 보관 · `kind.routineReorder` 루틴 순서 바꾸기 · `kind.stickerCreate` 스티커 붙이기 · `kind.stickerDelete` 스티커 떼기 · `kind.restEnd` 쉬기 끝내기 · `kind.restExtend` 더 쉬기 · `kind.mood` 감정 고르기 · `kind.moodClear` 감정 지우기 · `kind.line` 한 줄 쓰기 · `kind.diary` 일기 쓰기 · `kind.emotionCreate` 감정 추가 · `kind.emotionUpdate` 감정 고치기 · `kind.emotionHide` 감정 숨기기 · `kind.emotionShow` 감정 다시 보이기 · `kind.emotionReorder` 감정 순서 바꾸기 · `kind.photoAttach` 사진 붙이기 · `kind.photoDetach` 사진 떼기 · `kind.other` 기록

### 3.15 반복 (`repeat`, 11개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `label` | 매월 반복 | 반복 | IA |
| `dayLabel` | 매월 며칠 | (지움) | IA |
| `dayRequired` | 반복할 일을 골라 주세요 | 반복할 날을 골라 주세요 | W5 |
| `thisOnly` | 이 날만 삭제 | 이 일정만 | IA |
| `thisOnlyDetail` | 이 날의 일정만 사라지고 다른 달은 그대로예요. | 이 날의 일정만 사라져요. | W8 |
| `all` | 전체 삭제 | 모든 일정 | IA |
| `allDetail` | 오늘부터 모든 회차가 사라져요. 이미 한 일과 지난 기록은 남아요. | 오늘부터의 일정이 모두 사라져요. 이미 해낸 일과 지난 기록은 남아요. | W2 |

유지 4개: `dayOption` {day}일 · `lastDay` 말일 · `deleteTitle` '{title}' 삭제 · `badge` 반복

### 3.16 루틴과 쉬기 (`routine`, 71개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `manage` | 루틴 관리 | (지움) | IA |
| `daysRequired` | 요일을 하나 이상 골라 주세요 | 요일을 골라 주세요 | W8 |
| `goneDetail` | 다른 기기에서 보관했거나 지웠을 수 있어요. | (지움) | W3 |
| `goneBack` | 루틴 보러 가기 | 루틴으로 돌아가기 | W5 |
| `archiveDetail` | 오늘부터 루틴과 캘린더의 앞날에서 빠져요. 지난 스티커는 남아요. | 오늘부터 캘린더에 나오지 않아요. 붙인 스티커는 남아요. | W8 |
| `archiveDetailStuck` | 오늘 붙인 스티커는 남고 내일부터 빠져요. 지난 스티커도 남아요. | 내일부터 캘린더에 나오지 않아요. 붙인 스티커는 남아요. | W8 |
| `openRoutine` | {name} 고치기 | {name} 열기 | IA |
| `restStart` | 시작일 | 시작하는 날 | W5 |
| `restLast` | 종료일 | 끝나는 날 | W5 |
| `restEndRequired` | 종료일이나 다시 볼 날을 정해 주세요 | 끝나는 날이나 다시 볼 날을 정해 주세요 | W5 |
| `restReviewBefore` | 다시 볼 날은 시작일 뒤로 골라 주세요 | 다시 볼 날은 시작하는 날보다 뒤여야 해요 | W5 |
| `restRangeBackwards` | 종료일은 시작일 뒤로 골라 주세요 | 끝나는 날은 시작하는 날보다 뒤여야 해요 | W5 |
| `restSticker` | '{name}'에 {date} 스티커가 붙어 있어요. 그 스티커를 뗀 뒤에 쉴 수 있어요. | '{name}'에 {date} 스티커가 있어요. 스티커를 떼면 쉴 수 있어요. | W8 |
| `restArchived` | 보관한 루틴은 쉴 수 없어요. | (지움) | IA |
| `restPeriodRange` | {from} ~ {to} | {from} – {to} | W7 |
| `restAskingToday` | 다시 볼 날이 오늘이에요 | 오늘 다시 보기로 한 날 | W5 |
| `restAskingPast` | 다시 볼 날이 지났어요 | 다시 보기로 한 날 {date} | W4 |
| `restMadeToast` | '{names}' 쉬기를 만들었어요 | '{names}' 쉬기로 했어요 | W5 |
| `archivedToast` | '{name}' 보관했어요 | '{name}'{eul} 보관했어요 | W7 |
| `rejected.routine` | 이미 보관했거나 바뀐 루틴이라 원래대로 돌렸어요. 화면을 확인하고 다시 해 주세요. | 보관했거나 다른 곳에서 먼저 고친 루틴이에요. 지금 모습을 보고 다시 해 주세요. | W4 |
| `rejected.routineGone` | 찾을 수 없는 루틴이라 줄에서 뺐어요. | 지금은 없는 루틴이에요. | W4 |
| `rejected.sticker` | 그 날에 이미 스티커가 있어서 한 번만 남겼어요. | 그날에 이미 스티커가 있어서 하나만 남겼어요. | W8 |
| `rejected.stickerGone` | 이미 뗀 스티커라 점선 그대로 뒀어요. | 이미 뗀 스티커예요. | W4 |
| `rejected.rest` | 스티커가 붙은 날이 들어 있거나 이미 끝난 쉬기라 원래대로 돌렸어요. 스티커를 뗀 뒤에 다시 해 주세요. | 스티커를 붙인 날이 들어 있거나 이미 끝난 쉬기예요. 스티커를 떼고 다시 해 주세요. | W4 |
| `rejected.restGone` | 찾을 수 없는 쉬기라 목록에서 뺐어요. | 이미 끝났거나 취소한 쉬기예요. | W4 |

유지 46개: `section` 루틴 · `add` 루틴 추가 · `more` 더 해냄 붙이기 · `moreTitle` 더 해냄 · `rowDone` {name}, 함 · `rowOpen` {name}, 안함 · `rowMore` {name}, 더 해냄 · `nameLabel` 이름 · `colorLabel` 색 · `daysLabel` 요일 · `color.green` 초록 · `color.coral` 주황 · `color.yellow` 노랑 · `color.blue` 파랑 · `color.purple` 보라 · `nameRequired` 이름을 적어 주세요 · `nameTooLong` 이름은 {max}자까지 쓸 수 있어요 · `formTitleEdit` 루틴 고치기 · `gone` 보관했거나 없는 루틴이에요 · `archive` 보관 · `archiveTitle` '{name}' 보관 · `up` {name} 위로 · `down` {name} 아래로 · `everyDay` 매일 · `rest` 쉬기 · `restToday` 오늘 하루 · `restRange` 기간 · `restRoutines` 루틴 · `restReview` 다시 볼 날 · `restUnset` 정하지 않음 · `restRoutinesRequired` 쉴 루틴을 골라 주세요 · `restTitle` 쉬기 · `restPeriodFrom` {from}부터 · `restComing` 예정 · `restGoing` 쉬는 중 · `restAsking` 다시 볼 날 · `restAskingOn` 다시 볼 날 {date} · `restEndedToast` '{names}' 쉬기를 끝냈어요 · `restCanceledToast` '{names}' 쉬기를 취소했어요 · `restMoreToast` '{names}' 다시 볼 날을 {date}{ro} 옮겼어요 · `archivedList` 보관한 루틴 {count}개 · `restEnd` 쉬기 끝내기 · `restCancel` 쉬기 취소 · `restMore` 더 쉬기 · `restMoreTitle` 다시 볼 날 · `pickDay` 날짜 고르기

### 3.17 설정 (`settings`, 4개)

유지 4개: `title` 설정 · `export` 내보내기 · `import` 가져오기 · `tokens` 접근 키

### 3.18 언젠가 (`someday`, 16개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `add` | 언젠가 추가 | 언젠가에 적기 | W5 |
| `discardDetail` | 목록에서 사라져요. | 언젠가에서 사라져요. | W5 |
| `loadTitle` | 목록을 불러오지 못했어요 | 언젠가를 불러오지 못했어요 | W5 |
| `detail` | {title} 상세 | {title} 열기 | W5 |
| `gone` | 버렸거나 올린 일이에요 | 버렸거나 날짜로 올린 일이에요 | W5 |
| `goneDetail` | 다른 기기에서 버렸거나 날짜로 올렸을 수 있어요. | (지움) | W3 |

유지 10개: `title` 언젠가 · `empty` 적어 둔 일이 아직 없어요 · `from` {date}에서 미룸 · `promote` 날짜로 올리기 · `discard` 버리기 · `discardTitle` '{title}' 버리기 · `promotedToast` {to}{ro} 올렸어요 · `goneBack` 언젠가로 돌아가기 · `titleLabel` 제목 · `sub` {category} · {from}

### 3.19 언젠가에서 기다리는 일 (`suggest`, 7개)

유지 7개: `title` 언젠가에서 기다리는 일 · `row` 언젠가에서 기다리는 일 {count}개 · `more` 외 {count}개 · `pickDate` 날짜 고르기 · `pickReason` 올릴 일을 골라 주세요 · `close` 닫기 · `movedToast` {count}개를 {to}{ro} 올렸어요

### 3.20 연결과 저장 상태 (`sync`, 5개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `pending` | 아직 올리지 못한 기록 {count}개 | 저장을 기다리는 기록 {count}개 | W2 |
| `rejected` | 반영하지 못한 기록 {count}개 | 저장되지 않은 기록 {count}개 | W2 |
| `offline` | 연결이 없어요 | 연결 없음 | F8 |
| `logoutWaiting` | 로그아웃 대기 | 로그아웃을 마치는 중 | W5 |
| `logoutWaitingDetail` | 연결이 돌아오면 서버에서도 로그아웃해요. | 연결되면 로그아웃이 끝나요. | W2 |


### 3.21 접근 키 (`tokens`, 47개)

| 키 | 지금 | 바꿈 | 규칙 |
|---|---|---|---|
| `intro` | CLI·MCP용 열쇠예요. 값은 만들 때 한 번만 보여요. | (지움) | W1 |
| `create` | 만들기 | 접근 키 만들기 | W1 |
| `limit` | 접근 키는 다섯 개까지 만들 수 있어요. 쓰지 않는 키를 폐기하면 다시 만들 수 있어요. | 접근 키는 다섯 개까지예요. 쓰지 않는 키를 지우면 새로 만들 수 있어요. | W5 |
| `expiredTitle` | 만료된 키 | 기한이 지난 키 | W5 |
| `offline` | 연결이 없어서 지금은 만들거나 폐기할 수 없어요. 연결되면 다시 해 주세요. | 연결되면 만들거나 지울 수 있어요 | W3 |
| `loadDetail` | 연결을 확인하고 다시 시도해 주세요. | (지움) | W3 |
| `state.expiring` | 곧 만료 | 곧 끝남 | W5 |
| `state.expired` | 만료 | 기한 지남 | W5 |
| `expires` | 만료일 {date} | {date}까지 | W5 |
| `revoke` | 폐기 | 지우기 | W5 |
| `revokeNamed` | ‘{name}’ 폐기 | ‘{name}’ 지우기 | W5 |
| `revokeTitle` | ‘{name}’ 폐기 | ‘{name}’ 지우기 | W5 |
| `revokeDetail` | 이 접근 키로 보내는 요청은 바로 거절돼요. 되돌릴 수 없어요. | 지우면 이 키는 바로 쓸 수 없게 돼요. 되돌릴 수 없어요. | W2 |
| `issued.copyFailed` | 복사하지 못했어요. 값을 눌러 선택한 뒤 직접 복사해 주세요. | 복사하지 못했어요. 값을 길게 눌러 복사해 주세요. | W8 |
| `error.limit` | 접근 키는 다섯 개까지 만들 수 있어요. 쓰지 않는 키를 폐기한 뒤 다시 만들어 주세요. | 접근 키는 다섯 개까지예요. 쓰지 않는 키를 지운 뒤 만들어 주세요. | W5 |
| `error.invalid` | 받을 수 없는 이름이에요. 1~20자로 적고 다시 만들어 주세요. | 이름은 1~20자로 적어 주세요. | W4 |
| `error.signedOut` | 로그인이 끝나서 만들지 못했어요. 다시 로그인한 뒤 새로 만들어 주세요. | 로그인이 끝나서 만들지 못했어요. 다시 로그인한 뒤 만들어 주세요. | W8 |
| `error.offline` | 연결이 끊겨 값을 받지 못했어요. 목록에 새 키가 생겼다면 폐기하고 다시 만들어 주세요. | 연결이 끊겨 값을 받지 못했어요. 목록에 새 키가 생겼으면 지우고 다시 만들어 주세요. | W5 |
| `error.revokeGone` | 이미 폐기됐거나 없는 키예요. 목록을 새로 읽었어요. | 이미 지웠거나 없는 키예요. | W2 |
| `error.revokeSignedOut` | 로그인이 끝나서 폐기하지 못했어요. 다시 로그인한 뒤 폐기해 주세요. | 로그인이 끝나서 지우지 못했어요. 다시 로그인한 뒤 지워 주세요. | W5 |
| `error.revokeOffline` | 연결이 끊겨 폐기했는지 확인하지 못했어요. 연결을 확인하고 목록을 본 뒤 다시 폐기해 주세요. | 연결이 끊겨 지워졌는지 알 수 없어요. 연결된 뒤 목록을 보고 남아 있으면 다시 지워 주세요. | W4 |
| `error.revoke` | 폐기하지 못했어요. 잠시 뒤 다시 폐기해 주세요. | 지우지 못했어요. 잠시 뒤에 다시 지워 주세요. | W5 |

유지 25개: `title` 접근 키 · `empty` 만든 접근 키가 없어요 · `loadTitle` 접근 키를 불러오지 못했어요 · `mode.label` 권한 · `mode.read` 읽기만 · `mode.write` 읽기와 쓰기 · `dateWithYear` {year}/{month}/{day} · `created` 만든 날 {date} · `lastUsed` 마지막으로 쓴 날 {date} · `neverUsed` 쓴 적 없음 · `form.title` 접근 키 만들기 · `form.name` 이름 · `form.submit` 만들기 · `issued.title` 접근 키를 만들었어요 · `issued.value` 값 · `issued.copy` 복사 · `issued.copied` 복사했어요 · `issued.once` 닫으면 이 값을 다시 볼 수 없어요 · `issued.close` 닫기 · `error.nameRequired` 이름을 적어 주세요 · `error.create` 만들지 못했어요. 잠시 뒤 다시 만들어 주세요. · `leave.title` 값을 복사하지 않았어요 · `leave.detail` 닫으면 다시 볼 수 없어요 · `leave.close` 닫기 · `leave.stay` 돌아가기

## 4. 새 화면의 문구

`01-service-map.md`에서 새로 생긴 화면과 상태에 들어가는 문구다. 중괄호는 바뀌는 값이다.

### 4.1 캘린더

| 자리 | 문구 |
|---|---|
| 탭 | `캘린더` · `루틴` · `언젠가` · `성장 & 사진첩` |
| 보기 전환 | `월` · `주` |
| 머리(월·주 보기) | `2026년 11월` · `11/22 – 11/28` · `오늘` · `＋`(이름 `일정 추가`) |
| 머리(일 보기) | `‹ 11월`(이름 `11월로 돌아가기`) · `오늘` · `＋` · 날짜 제목 `11월 26일 목요일` |
| 주 날짜 줄의 날짜(스크린리더) | `11월 27일 금요일` · `11월 26일 목요일, 오늘, 선택됨` |
| 넘기는 버튼의 이름(스크린리더) | `이전 달` · `다음 달` · `이전 주` · `다음 주` |
| 달 고르기 시트 | `달 고르기` |
| 일 보기 묶음 | `일정` · `루틴` |
| 일정 숫자 | `5개 중 3개 해냄` · `미룸 1` · `보너스 스티커 1` |
| 루틴 숫자 | `2개 중 1개` |
| 시각 머리 | `오전 9:00` · `오후 7:30 – 9:30`(시간이 없는 일정에는 머리가 없다) |
| 한 줄 추가 | 칸 `일정 추가` · 버튼 `자세히` |
| 지난 날에 남은 일 | 카드 `지난 날에 남은 일 {count}개` · 시트 제목 `지난 날에 남은 일` · 줄 `11/25 수 · 방 정리` · 동작 `그날 했어요` · `오늘로` · `날짜 고르기` · `언젠가` |
| 주 보기의 날 | `26 목 · 오늘` · `25 금 · 크리스마스` · `쉼` |
| 여러 날 일정 | `제주 여행 (11/28 – 11/30)` |
| 다가오는 날 | `다가오는 날` · `D-18` · `오늘` |
| 반복 표시(줄) | `매월 넷째 목` |
| 불러오지 못함 | `이 날을 불러오지 못했어요` · `이 주를 불러오지 못했어요` · `이 달을 불러오지 못했어요` |

빨간 날 이름은 Google 공개 휴일 캘린더의 이름을 쓰되 아래만 바꿔 보인다(D36). 2026-11-26에 받은 데이터의 이름이다.

| 데이터의 이름 | 화면 |
|---|---|
| 새해첫날 | 새해 첫날 |
| `쉬는 날 `로 시작하는 이름(쉬는 날 삼일절, 쉬는 날 어린이날 등), 추석 (대체공휴일), 석가탄신일 대체공휴일 | 대체공휴일 |
| 그 밖(설날, 설날 연휴, 삼일절, 노동절, 어린이날, 부처님오신날, 현충일, 제헌절, 광복절, 추석, 추석 연휴, 개천절, 한글날, 크리스마스, 대통령 선거, 국회의원선거일, 지방선거일, 새로 들어오는 임시공휴일의 이름) | 데이터 그대로 |

월 보기 칸에서 한 줄에 들어가지 않는 세 이름은 두 줄로 적는다: `부처님`/`오신날`, `국회의원`/`선거일`, `대통령`/`선거`.

### 4.2 일정 화면

| 자리 | 문구 |
|---|---|
| 화면 이름 | `일정` |
| 칸 | `제목` · `날짜` · `시간` · `반복` · `카테고리` · `메모` |
| 시간 | `종일` · `시간 지정` · `시작` · `끝` · `끝 날짜` |
| 시각 고르기 | `오전` · `오후` · `완료` |
| 끝이 시작보다 이름 | `끝은 시작보다 뒤여야 해요` |
| 지난 날의 안함인 일정의 날짜 칸 | `지난 날의 일정은 미루기로 옮길 수 있어요` |
| 동작 | `저장` · `미루기` · `미룸 취소` · `삭제` |
| 반복 시트 | `반복` · `안 함` · `매일` · `매주 {요일}` · `매월 {일}일` · `매월 말일` · `매월 {몇째} {요일}` · `매월 마지막 {요일}` · `매년 {월}월 {일}일` · `직접 정하기` |
| 몇째 | `첫째` · `둘째` · `셋째` · `넷째` · `마지막` |
| 직접 정하기 | `주기` · `일` · `주` · `월` · `년` · `{n}일마다` · `{n}주마다` · `{n}개월마다` · `요일` |
| 끝 | `끝` · `없음` · `날짜까지` · `횟수` |
| 고른 규칙을 읽어 주는 줄 | `매월 넷째 목요일 · 다음 12월 24일` · `2주마다 월·목 · 2027년 3월 1일까지` · `매주 토요일 · 10번` · `매월 31일 · 31일이 없는 달은 건너뜀` |
| 범위 시트(고칠 때) | 제목 `반복 일정 고치기` · `이 일정만` · `이 일정부터` · `모든 일정` |
| 범위 시트(지울 때) | 제목 `'{title}' 삭제` · `이 일정만` 이 날의 일정만 사라져요. · `이 일정부터` 이 날부터의 일정이 사라져요. 앞의 기록은 남아요. · `모든 일정` 오늘부터의 일정이 모두 사라져요. 이미 해낸 일과 지난 기록은 남아요. |

### 4.3 루틴과 쉬기

| 자리 | 문구 |
|---|---|
| 루틴 탭 | `루틴` · `추가` · `보관한 루틴 {count}개` |
| 루틴이 없을 때 | `아직 루틴이 없어요` · `루틴 추가` |
| 요일 요약 | `매일` · `월 수 금` · `월~금` |
| 이번 주 칸(스크린리더) | `월요일, 스티커 붙임` · `금요일, 계획됨` · `쉬는 날` |
| 스티커판 | `고치기` · `11월 11일 중 11일` · `쉬는 기간` · `보관` |
| 일 보기의 루틴 줄 | `쉬기` · `쉬는 날` · `되돌리기` |
| 쉬기 시트 | `쉬기` · `오늘 하루`(오늘이 아닌 날에서는 `이 날 하루`) · `기간` · `시작하는 날` · `끝나는 날` · `다시 볼 날` · `정하지 않음` |
| 쉰 뒤 | `'스트레칭' 쉬기로 했어요` · `되돌리기` |
| 쉬는 중 | `쉬는 중` · `예정` · `오늘 다시 보기로 한 날` · `쉬기 끝내기` · `더 쉬기` |

### 4.4 언젠가

| 자리 | 문구 |
|---|---|
| 적는 칸 | `언젠가에 적기` |
| 칸 | `제목` · `메모` · `카테고리` |
| 동작 | `저장` · `날짜로 올리기` · `오늘 했어요` · `버리기` |
| 올린 뒤 | `11/28 토로 올렸어요` · `되돌리기` |
| 오늘 했어요 뒤 | `오늘 한 일로 남겼어요` · `되돌리기` |
| 빈 목록 | `적어 둔 일이 아직 없어요` |

### 4.5 감정과 일기

| 자리 | 문구 |
|---|---|
| 일 보기의 문(오늘) | `오늘의 감정 고르기` |
| 일 보기의 문(지난 날) | `이 날의 감정 고르기` |
| 남긴 뒤의 카드 | `설렘 · 모임 책을 정했다` · `사진 2 · 일기` |
| 단계 이름 | `11월 26일 목요일` · `오늘의 감정` · `한 줄` · `오늘의 일기`(지난 날은 `이 날의 감정`, `이 날의 일기`) |
| 오늘 한 일 | `해냄 5 · 미룸 1 · 루틴 2` |
| 버튼 | `다음` · `이 감정으로` · `닫기` |
| 얼굴 줄(스크린리더) | `설렘, 9개 중 3번째` |
| 얼굴 줄의 끝 칸 | `감정 관리` |
| 일기 | `사진 추가` · `1,820 / 2,000` |
| 사진을 붙이지 못함 | `이 사진은 붙이지 못했어요. 다른 사진을 골라 주세요.` |
| 감정을 읽지 못함 | `감정을 불러오지 못했어요` · `다시 시도` |

한 줄과 일기 칸에는 안내 글(placeholder)을 넣지 않는다. 빈 칸에 미리 적힌 문장은 쓰는 사람의 첫 문장을 방해한다.

### 4.6 달성 피드백

| 순간 | 문구 |
|---|---|
| 하루 완료, 모두 함 | `오늘 계획 5개, 다 해냈어요` |
| 하루 완료, 미룸이 섞임 | `오늘 계획을 다 챙겼어요` · `해냄 4 · 미룸 1` |
| 연속 기록 | `연속 4일` |
| 하루 완료의 버튼 | `오늘의 감정 고르기` · `닫기` |
| 성장 탭 | `연속 기록` · `지금 4일` · `가장 길었던 12일` |
| 보너스 | `일찍 해냄` · `더 해냄`(유지) |

### 4.7 똥구리의 말

연속 기록의 마디에 똥구리가 하는 말이다. 반말이고 한 줄이다. 아래 초안을 그대로 쓰고, 승상이 나중에 자기 말로 고친다(D37).

| 마디 | 초안 |
|---|---|
| 3일 | 사흘 내리 해냈네 |
| 7일 | 일주일을 꼬박 |
| 14일 | 두 주째야 |
| 30일 | 한 달을 채웠어 |
| 50일 | 쉰 날 |
| 100일 | 백 일이야. 초록해 |
| 200일 | 이백 날 |
| 365일 | 일 년이야. 초록초록해 |

`초록해`는 이 달의 한 장(D19)과 100일, 365일에만 나온다.

### 4.8 설정

| 묶음 | 문구 |
|---|---|
| 화면 이름 | `설정` |
| 나 | `또뚱이` · 계정 이메일 · `로그아웃` |
| 캘린더 | `한 주의 시작` · `일요일` · `월요일` |
| 달성 피드백 | `진동` · `소리` |
| 화면 | `테마` · `기기 설정대로` · `밝게` · `어둡게` |
| 감정 | `감정 관리` |
| 기록 | `내보내기` · `가져오기` · `저장되지 않은 기록` |
| 의견 | `제안·불편 보내기` · `내가 보낸 제안·불편` |
| 그 밖 | `접근 키` · `초대` · `버전 {build}` |

### 4.9 로그인과 상태

| 자리 | 문구 |
|---|---|
| 로그인 | `Google로 로그인` |
| 로그인이 끝남 | `다시 로그인해 주세요` |
| 연결 없이 로그인 화면 | `연결되면 로그인할 수 있어요` |
| dev Worker의 로그인 화면(D39) | `테스트 계정으로 들어가기` · `run id` · `run id를 입력해 주세요.` · 또뚱이, 승상, 빈 계정 버튼 |
| 상태 알약 | `연결 없음` · `연결 없음 · 저장을 기다리는 기록 3개` · `저장하는 중` · `저장되지 않은 기록 1개` |
| 서버를 기다리는 버튼이 꺼진 이유 | `연결되면 할 수 있어요` |
| 10초 넘는 기다림 | `시간이 걸리고 있어요` · `그만두기` |
| 내가 보낸 제안·불편의 상태 | `보냄` · `보는 중` · `반영함`(제안) · `고침`(불편) |

## 5. 쓰기 전에 보는 여섯 가지

1. 이 문장이 없으면 또뚱이가 막히는가. 막히지 않으면 지운다.
2. 서버, 동기화, 폐기 같은 앱 안의 말이 들어 있는가.
3. 같은 화면이나 옆 화면에 같은 문장이 있는가.
4. 일어난 일과 할 일이 각각 한 문장인가.
5. 또뚱이가 쓰는 말(함, 안함, 미룸, 언젠가, 다시 챙긴 일, 캘린더, 성장 & 사진첩)을 바꾸지 않았는가.
6. 소리 내어 읽었을 때 걸리는 데가 있는가.
