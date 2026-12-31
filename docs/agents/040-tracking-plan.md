# 트래킹 플랜: PostHog 이벤트와 속성

웹 앱이 PostHog에 보내는 이벤트와 속성의 정본이다. 코드의 정본은 `apps/web/src/shared/telemetry/events.ts`이고(이벤트 이름과 속성 이름은 그 파일에만 쓴다), 이 문서는 이름을 정한 규칙과 이유, 각 이벤트가 언제 나가는지를 적는다. 이벤트를 더하거나 바꿀 때는 이 문서를 먼저 고친다. `apps/web/test/telemetry.test.ts`가 이 문서에 없는 이벤트와 `events.ts` 밖에 쓰인 이벤트 이름을 막는다.

PostHog를 어디서 어떻게 보는지는 `docs/agents/030-telemetry.md`에 있다.

## 이름 규칙 (Segment식)

Segment의 "Object Action" 형식을 따른다.

| 대상 | 규칙 | 예 |
|---|---|---|
| 이벤트 | `Object Action`: 사물 명사 + 과거형 동사. Title Case 영어. 일어난 일을 적고, 눌린 것을 적지 않는다 | `Plan Created`, `Routine Sticker Added`, `Photo Upload Failed` |
| 실패 이벤트 | 하려던 일 + `Failed`, 서버가 거절한 쓰기는 `Sync Write Rejected` | `Photo Reduce Failed` |
| 속성 | `snake_case` 영어 | `plan_category`, `duration_ms` |
| 참·거짓 속성 | `has_…`(가졌다), `is_…`(상태이다) | `has_time`, `is_repeat` |
| 개수·길이·시간 | `…_count`, `…_ms` | `routine_count`, `char_count` |
| 고르는 값 | 짧은 소문자 영어 낱말, 한글·공백 없음 | `plan_placement: "someday"` |
| 변경된 항목 | 바뀐 필드의 이름 목록, 값은 없음 | `changed_fields: ["title", "when"]` |

PostHog가 정한 이름은 그대로 쓴다: `$pageview`(화면 바뀜), `$pageleave`, `$exception`, `$identify`. 웹 분석과 오류 추적이 이 이름을 읽는다.

## 사람과 방문

- **distinct_id**: 서버의 내부 사용자 id. 로그인 전에는 PostHog가 만든 익명 id이고, 로그인하면 `identify`가 같은 사람으로 잇는다. 로그아웃(`User Signed Out`)과 세션 끝(`User Session Ended`)에서 `reset`한다.
- **person 속성**: `email`, `name`(표시 이름), `is_operator`. 사람에게만 붙고 이벤트 속성에는 붙지 않는다.
- **super properties**(모든 이벤트에 붙는다): `app_build`(빌드한 커밋), `contract_version`, `display_mode`(`standalone`은 설치한 앱, `browser`는 탭), `screen_class`(`compact` 600px 미만, `medium` 840px 미만, `expanded` 840px 이상. 앱 레이아웃의 창 크기 등급과 같은 값이다), `is_dev`(dev Worker의 빌드).
- 화면 바뀜 `$pageview`의 `screen` 속성은 주소가 아니라 라우트 패턴(`/_app/day/$date/`)이다.

## 이벤트

### 앱

| 이벤트 | 언제 | 속성 |
|---|---|---|
| `App Opened` | 앱이 열릴 때마다 | `is_installed` |
| `App Updated` | 지난번 열었던 빌드와 다른 빌드로 열 때 | `previous_build` |
| `App Update Failed` | 서비스 워커를 등록하지 못했거나, 새 빌드를 찾지 못했거나, 새 빌드의 설치가 버려졌을 때. 브라우저가 온라인이라고 할 때만, 앱을 한 번 여는 동안 같은 실패는 한 번 | `failure_stage`(`register` 등록, `check` 새 빌드 찾기, `install` 설치), `error_name`(설치는 브라우저가 까닭을 알리지 않아 `WorkerGivenUp`), `kept_file_count` |
| `App Update Interrupted` | 새 빌드를 아직 설치하는 중에 앱이 뒤로 갔을 때. 앱을 한 번 여는 동안 한 번. 남은 파일은 다음에 이어 받는다 | `install_ms`(페이지가 설치를 본 때부터 지난 시간. 앱을 열기 전에 시작한 설치는 연 뒤부터 잰다), `kept_file_count`(2초마다 미리 센 수. 아직 못 셌으면 없다) |

`kept_file_count`는 기기가 갖고 있는 앱 파일의 수다. 열려 있는 빌드의 파일과 새 빌드에서 이미 받은 파일을 함께 센다. 여는 때마다 늘면 설치가 이어지고 있고, 그대로면 막혀 있다.

### 로그인

| 이벤트 | 언제 | 속성 |
|---|---|---|
| `User Signed In` | Google에서 돌아와 로그인이 확인됐을 때 | `sign_in_method` |
| `User Signed Out` | 로그아웃을 눌렀을 때 | |
| `User Session Ended` | 서버가 로그인이 끝났다고(401) 또는 초대가 취소됐다고(403) 했을 때 | `end_reason`: `expired`, `revoked` |

### 일정·할 일·이벤트

일정과 할 일과 이벤트는 같은 항목이다. 무엇인지는 만들 때(`Plan Created`)의 `item_kind`로만 알 수 있다. 그 뒤의 쓰기는 항목의 id만 갖고 있어 종류를 모른다.

| 이벤트 | 언제 | 속성 |
|---|---|---|
| `Plan Created` | 항목을 적었을 때 | `item_kind`(`todo`, `plan`, `event`), `plan_category`, `plan_placement`(`date`, `someday`), `has_time`, `has_place`, `has_note`, `has_parent` |
| `Plan Updated` | 항목을 고쳤을 때 | `is_repeat`, `changed_fields` |
| `Plan Deleted` | 항목을 지웠을 때 | |
| `Plan Completed` | 함으로 바꿨을 때(반복 일정의 하루 포함) | `is_repeat` |
| `Plan Reopened` | 함을 안함으로 되돌렸을 때 | `is_repeat` |
| `Plan Postponed` | 미뤘을 때 | `is_repeat`, `target_placement` |
| `Plan Move Reverted` | 미룬 것을 되돌렸을 때 | `is_repeat`, `is_correction`(바로 되돌리기) |
| `Plan Time Recorded` | 실제 걸린 시간을 적었을 때 | `is_repeat` |
| `Plan Repeat Created` | 반복을 걸었을 때 | `from_existing`(이미 있는 일정에서) |
| `Plan Repeat Ended` | 반복을 끝냈을 때 | |
| `Plan Occurrence Skipped` | 반복의 하루를 뺐을 때 | |
| `Todo Placed` | 날짜 없는 할 일을 날짜에 놓았을 때 | `has_time` |
| `Todo Attached` | 할 일을 일정·이벤트에 묶었을 때 | `parent_kind`(`item`, `occurrence`) |
| `Todo Detached` | 묶음에서 풀었을 때 | |
| `List Reordered` | 하루, 언젠가, 일정에 묶인 할 일, 다가오는 날의 순서를 바꿨을 때 | `list_kind`: `day`, `someday`, `children`, `upcoming` |

### 루틴

| 이벤트 | 언제 | 속성 |
|---|---|---|
| `Routine Created` | 루틴을 만들었을 때 | `weekday_count` |
| `Routine Updated` | 고쳤을 때 | `changed_fields` |
| `Routine Archived` | 보관했을 때 | |
| `Routines Reordered` | 순서를 바꿨을 때 | `routine_count` |
| `Routine Sticker Added` | 스티커를 붙였을 때 | |
| `Routine Sticker Removed` | 스티커를 뗐을 때 | |
| `Routine Rest Started` | 쉬는 기간을 시작했을 때 | `routine_count`, `has_end` |
| `Routine Rest Ended` | 쉬는 기간을 끝냈을 때 | |
| `Routine Rest Extended` | 쉬는 기간을 늘렸을 때 | |

### 기록

| 이벤트 | 언제 | 속성 |
|---|---|---|
| `Day Mood Chosen` | 그날의 감정을 골랐을 때 | |
| `Day Mood Cleared` | 감정을 지웠을 때 | |
| `Day Line Written` | 한 줄을 적었을 때 | `is_cleared`, `char_count` |
| `Day Diary Written` | 일기를 적었을 때 | `is_cleared`, `char_count` |
| `Day Memo Written` | 하루의 메모를 적었을 때 | `is_cleared`, `char_count` |
| `Day Review Completed` | 돌아보기를 마치고 그날의 카드에 닿았을 때(이미 기록을 남긴 날을 카드부터 열어 보기만 할 때는 나가지 않는다) | |
| `Emotion Created` | 감정을 만들었을 때 | |
| `Emotion Updated` | 감정을 고쳤을 때 | `changed_fields` |
| `Emotion Hidden` / `Emotion Shown` | 감정을 숨기거나 다시 보였을 때 | |
| `Emotion Deleted` | 사람이 더한 감정을 삭제했을 때 | |
| `Emotions Reordered` | 감정 순서를 바꿨을 때 | |
| `Photo Attached` | 사진을 그날에 붙였을 때 | |
| `Photo Detached` | 사진을 뗐을 때 | |

### 설정·데이터·초대

| 이벤트 | 언제 | 속성 |
|---|---|---|
| `Setting Changed` | 하루 시작 시각이나 사는 곳을 바꿨을 때 | `setting_name`: `day_start`, `home_region` |
| `Notifications Toggled` | 알림을 켜거나 껐을 때 | `is_enabled` |
| `Export Requested` | 내보내기를 요청했을 때 | |
| `Import Applied` | 가져오기를 적용했을 때 | |
| `Feedback Sent` | 제보를 보냈을 때(기기에 담아 둔 것도 담을 때) | `feedback_kind` |
| `Invite Created` / `Invite Deleted` | 초대를 만들거나 취소했을 때 | |

### 실패

실패는 이벤트와 함께 PostHog의 오류 추적에도 예외(`$exception`)로 간다. 이벤트는 개수를, 예외는 스택을 본다.

| 이벤트 | 언제 | 속성 |
|---|---|---|
| `Sync Write Rejected` | 서버가 기기에 담아 둔 쓰기를 거절했을 때 | `write_operation`, `error_code`, `http_status`, `server_request_id` |
| `Photo Reduce Failed` | 사진을 줄이지 못했을 때. 고른 파일을 담기 전에 앱이 닫혀 다음에 열 때 못 읽은 자리가 될 때도(`failure_stage: resume`, 파일 속성 없음) | `error_name`, `failure_reason`(`format` 열 수 없는 형식, `size` 시간·크기 초과, `other` 그 밖. 화면 배너와 같은 구분이다), `failure_stage` |
| `Photo Upload Failed` | 사진이 올라가지 못했을 때(연결 없음은 브라우저가 온라인이라고 할 때만) | `error_code`, `http_status`, `server_request_id` |
| `Read Refresh Failed` | 읽기가 서버의 5xx나 기기의 오류로 실패했을 때(연결 없음은 아니다) | `query_name`, `error_code`, `http_status`, `server_request_id` |
| `Device Write Failed` | 기기 저장소가 쓰기를 담지 못했을 때(저장소가 닫혔거나 답하지 않거나 자리가 없을 때). 고른 사진의 자리를 적지 못하거나 지우지 못한 것은 `write_operation: photos.slot` | `write_operation`, `error_name`(`StoreSilent`, `StoreClosed`, `QuotaExceededError`) |

`error_code`는 서버의 실패 코드이고, 연결 없음은 `network`, 기기 안의 오류는 `client`이다. `server_request_id`는 서버 응답의 `meta.requestId`여서 Workers Logs의 그 요청 줄로 바로 간다(`030-telemetry.md`).

## 보내지 않는 것

사진, 일기·한 줄·제목·메모·루틴 이름·감정 이름 같은 사람이 쓴 글은 어떤 이벤트에도 어떤 속성에도 없다. 글은 길이(`char_count`)와 비었는지(`is_cleared`)만, 항목은 종류와 있고 없음만 센다. 자동 캡처(클릭·입력)는 꺼 두었다. 이메일과 표시 이름은 person 속성에만 있다. 세션 리플레이는 모든 입력과 모든 글을 별표로 가리고 그림은 막는다.

## 새 이벤트를 더할 때

1. 이 문서의 표에 이름·시점·속성을 적는다. 이름은 `Object Action`이어야 하고, 이미 있는 사물 이름(`Plan`, `Routine`, `Day`, `Photo`…)을 먼저 쓴다.
2. `events.ts`의 `Event`와 `EventProps`에 더한다.
3. 사람이 한 쓰기이면 `write-events.ts`의 표에 더한다(웹이 보내는 쓰기가 표에 없으면 컴파일이 안 된다). 그 밖의 행동이면 일어나는 곳에서 `telemetry.track(Event.…, {…})`를 부른다.
