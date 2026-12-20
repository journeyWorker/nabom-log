# 컴포넌트

이 문서를 읽으면 화면을 만들 때 쓸 부품과 그 상태를 찾고, 받은 shadcn 파일을 갱신할 때 다시 입힐 편집과 부품 사이의 약속, 검사가 막는 것을 안다. 설계의 근거는 `docs/design/ds-v2/`에 있다.

**부품의 바탕은 Avara UI이고 동작은 Radix 하나다**(D92). shadcn/ui의 Radix 계열과 Avara UI에서 받은 파일을 `shared/ui`에 두고 제품 부품으로 쓴다. 포커스, 오버레이 격리, 키보드는 Radix가 맡고 날짜 격자는 `DayCalendar`를 쓴다. 앱에서 React Aria, `@internationalized/date`, Base UI를 import하지 않는다. vivid CLI의 peer 설치는 허용한다. 애니메이션 라이브러리는 `motion` 하나다(D97).

- 화면(pages, widgets, features, entities, app, routes)은 `radix-ui`와 `react-day-picker`를 직접 import하지 않는다. `shared/ui`의 부품을 쓴다. 생 `<button>`, `<input>`, `<select>`, `<textarea>`, `<a>`와 DOM 요소의 `onClick`도 쓰지 않는다(`interaction-via-shared-ui`). 부품의 `onClick`은 된다. `ui/*.tsx`는 파일당 400줄 이하다.
- 부품의 props는 DOM과 Radix의 이름이다: `onClick`, `disabled`, `open`, `onOpenChange`, `checked`, `onCheckedChange`, `onValueChange`, `pending`. 옛 이름(`onPress`, `isDisabled`, `isOpen`)을 받아 주는 어댑터는 없다.
- 크기와 색 이름은 [tokens.md](tokens.md)에서만 고른다. 새 부품을 더할 때는 아래 "직접 만든 것"에 이유를 먼저 적는다.
- 모든 부품과 상태를 한 화면에서 본다: 개발 서버의 `/dev/gallery`([README](README.md#갤러리)).

## 상태

누르는 부품은 일곱 상태를 가진다. 상태는 모양과 글자와 색이 함께 말한다(회색으로 봐도 구별된다).

| 상태 | 표현 |
|---|---|
| 기본 | |
| 누름 | `active:`. `Button`은 1px 내려가고 면이 어두워진다(`hover:`는 호버가 되는 포인터에서만 켜지고, 터치에서는 `active:`만 보인다). 주 동작(`size="primary"`)은 3px 내려가며 아래 가장자리가 사라진다. 줄(`Item`)은 `accent` 면이 된다. 100ms ease-out |
| 포커스 | `:focus-visible`의 링. `Pressable`은 `ring-2 ring-ring`, `Button`은 `ring-[3px] ring-ring/50`. 클릭 뒤에는 나오지 않는다 |
| 비활성 | 불투명도 50%, 눌림 없음(`disabled`). **이유는 옆에 글자로 말한다**(예: 종류를 고르기 전의 `보내기` 옆 "종류를 골라 주세요") |
| 진행 중 | 기다리는 동안 채움과 글자가 40%로 옅어지고 글자 옆에 도는 표시가 붙고 눌림 반응이 없다. `aria-busy`, 포커스는 남는다 |
| 선택됨 | `selected` 면이나 `primary` 테두리, `aria-pressed`·`aria-checked`·`data-checked` |
| 오류 | 입력은 `destructive` 테두리와 아래 한 줄(`aria-invalid`). 줄은 제목이 `destructive` 글자. 읽기 오류는 `ErrorState` |

화면의 데이터 상태: 없음(첫 사용), 읽는 중(틀 유지), 빈, 하나, 여럿, 오류, 연결 없음·마지막으로 본 모습.

## 목록

| 컴포넌트 | 크기 | 변형·상태 | 쓰는 곳 |
|---|---|---|---|
| `AppBar` | 높이 56 + 위 safe area, 각짐 | 큰 제목(탭의 첫 화면)과 뒤로+제목(들어간 화면), 오른쪽 동작 둘까지 | 모든 화면의 머리줄. 아래 "AppBar와 SectionTitle" |
| `SectionTitle` | `text-subtitle` 17px 굵게 | 장식 없음. 레벨 2 제목 | 일정, 루틴, 감정 같은 묶음의 이름 |
| `Button` | `touch` 44, `primary` 52 | `default`(주 동작), `secondary`, `outline`, `ghost`, `destructive`, `destructive-text`, `link`. `pending` | 보내기, 저장, 삭제 |
| `IconButton` | 44 원 | `outline`(펜 테두리), `ghost`. `label` 필수 | ‹ ›, 뒤로, 더 보기 |
| `Pressable` | 최소 44×44 | 모양 없음. 포커스 링과 44px만 | 줄·칸·표시가 누름을 받는 곳 |
| `Item` | `default` 48 이상, `compact` 44, `card` | Avara `item`: 앞의 그림, 제목(두 줄까지), 보조 줄, 끝의 표시. 누르면(`onClick`, `render`) 줄 전체가 대상이고 `accent` 면. `selected`(`selected-mark`), `invalid`, `pending`, `disabled` | 설정과 관리 화면의 줄, 할 일의 줄, 빈 화면의 카드(`card`) |
| `RoundAction` | 원 64 + 라벨 | 눌림 scale 0.95 | 미룸 시트의 내일, 날짜 고르기, 언젠가 |
| `BottomSheet` | 위 모서리 28 | 시트 어디서든 끌어 닫기, 배경·Esc | 고르기만 하는 일: 미룸, 날짜 고르기, 추천에서 올리기, 설치 안내 |
| `PageShell` | 화면 전체, 본문 `max-w-md`, 머리줄 아래 24px(`formtop`) | `AppBar`(뒤로+제목)는 제자리, 본문만 오른쪽에서 들어온다. 탭 막대를 가린다. `foot`이면 맨 아래에 고정 막대가 있고 그 안은 `PageFoot`가 채운다(키보드 위에 붙는다) | 글을 쓰는 양식(D32) 전부와 그 밖에는 쓰지 않는다. 아래 "탭 막대 규칙" |
| `FullLayer`, `FullLayerBody` | 화면 전체, 탭 막대 위 | 오른쪽에서 들어오는 모달 층. `still`이면 종이는 제자리 | 일 보기 층, 사진 뷰어, 이 달의 한 장 |
| `ConfirmDialog` | 폭 최대 384 | 채운 빨강 동작 버튼들 + 취소 | 삭제, 버리기, 반복 삭제, 로그아웃 |
| `Toasts`/`showToast` | 최소 높이 44 | 동작 버튼 있으면 6초, 없으면 5초. 손가락·포커스가 있으면 멈춤 | 되돌리기, 보냈어요 |
| `TextField`, `TextArea` | 높이 44, 입력 16px | 포커스, 오류, 글자 수 | 제목, 내용, 이메일 |
| `Card` | 모서리 `group` 22 | Avara `card`: `card` 면에 `shadow-raised`(`flat`이면 `tile` 면). 머리·본문·꼬리 | 설정의 이름 카드와 줄 묶음, 할 일의 묶음, 성장 카드, 여는 중의 틀 |
| `Avatar` | 56 원 | Avara `ui-avatar`(Radix `Avatar`). 사진이 없으므로 이름의 첫 글자를 `brand` 옅은 면에. 읽는 이에게는 숨긴다 | 설정 맨 위 이름 카드 |
| `Command`, `CommandGroup`, `CommandItem` | 찾는 칸 48, 줄은 `Item` | Avara `command`를 창이 아닌 페이지 안에 둔 것. 칸이 포커스를 쥐고 화살표가 남은 줄을 옮기고 Enter가 고른다(`combobox`, `aria-activedescendant`). 고른 줄은 `selected-mark`. 거르기는 부르는 쪽이 한다 | 동네 찾기 |
| `CopyButton` | `Button`의 크기 | Avara `copy-button`: 복사 그림과 말. 복사되면 2초 동안 체크와 `복사했어요`(바뀐 말은 `aria-live`로 읽힌다). 막히면 `onCopy(false)`로 부르는 쪽이 직접 복사하는 길을 말한다 | 만든 접근 키 |
| `StepperDots`, `StepperContent` | 점 12 | Avara `stepper`: 점이 이어진 머리(제자리)와 옆에서 24px·200ms 들어오는 본문 | 회고의 다섯 걸음, 가져오기의 네 걸음(머리만: 걸음이 저절로 바뀌는 곳은 본문을 움직이지 않는다) |
| `Segmented` | 높이 44 | 하나만 고르는 줄. 라디오 그룹이라 화살표가 옮기고 고른다 | 제안/불편, 기간 |
| `ChoiceGroup`·`Choice` | 높이 44(최소) | 호출부가 모양을 그리는 라디오 그룹. 포커스 링만 가진다 | 감정 얼굴 |
| `ToggleGroup` | 높이 44(최소) | `type="single"`(한 번 고른 것은 다시 눌러도 남는다)이나 `type="multiple"`. 고른 칸은 `data-state="on"` | 카테고리·색·요일 고르기 |
| `RoundCheck`, `Checkbox` | 지름 28(`mark`)·`sticker` | `checked`, `onCheckedChange` | 일정 고르기, 추천 올리기 |
| `TimePicker`, `TimePickerSheet` | 줄 44, 다섯 줄이 보이는 칸 | 오전·오후, 시, 분(5분 단위) 세 칸(`listbox`)과 `완료`. 손가락으로 돌리면 가운데 줄이 고른 값이고, 화살표·Home·End·숫자로도 고른다. 끝에는 `끝 시각 비우기`. 칸 위의 끌기는 시트를 끌지 않는다 | 시작·끝 고르기. 한 칸(`TimeColumn`을 `TimeColumns`에)만 쓰는 하루 시작 시각(오전 12시~11시, `저장`) |
| `ExternalLink` | 최소 높이 44 | `http(s)` 주소를 새 탭으로(`noopener noreferrer`). 읽는 이름에 새 탭을 말한다 | 메모의 주소 |
| `DayCalendar` | 칸은 달력 탭과 같은 `DayCell`(D60) | 위아래로 이어 스크롤, 좌우 쓸기로 한 달, 탭이 곧 선택(`day`), 시작–끝(`range`), 보기만(`look`) | 달력 탭과 날짜를 고르는 모든 곳(D63) |
| `FilePick` | 트리거가 정한다 | 기기의 파일 고르기 | 사진 추가, 기록 가져오기 |
| `Progress` | 트랙 높이 8 | 진행 줄 | 사진 받는 중, 복원 |
| `Alert`, `ErrorState` | 그림 44 자리 | Avara `alert`(soft): 그림, 제목, 한 줄, 단추. `tone`은 `info`·`brand`·`success`·`warning`·`error`이고 오류는 `role="alert"`. `ErrorState`는 원인 한 줄과 `다시 시도` | 말 거는 한 줄, 들어올 수 없음(로그인), 정하지 못함(하루 시작 시각·동네), 읽기 오류, 로그아웃 대기 |
| `Accordion` | 머리 44 이상 | Avara `ui-accordion`(Radix). 여닫기 200ms, 꺾쇠가 돈다 | 해낸 일 접기, 시간 없는 띠, 보낼 내용 보기 |
| `EmptyStart`(`shared/ui/empty-start.tsx`) | 모이는 것의 한 줄 + 첫 행동 버튼 하나(그림은 말 거는 화면에만) | 아무것도 시작하지 않은 계정의 사진첩(`오늘 기록 남기기`, 오늘의 회고)과 성장 탭의 기록이 없는 달. 성장 탭은 어느 달이든 같은 카드이고 문장은 그 달을 짚지 않는다(`해낸 일정과 루틴, 감정이 달마다 여기 모여요`). 이번 달의 첫 행동은 `오늘 일정 추가`, 다른 달은 `이번 달 보기`다. 원리를 설명하지 않는다 |
| `Skeleton`, `Spinner` | | 틀 유지, reduced motion이면 멈춤 | 읽는 중 |
| 탭 막대 | 높이 64 + safe area, 각짐 | 고정. 선택: `selected` 면의 알약(아이콘과 글자 `selected-foreground`) | 캘린더, 언젠가, 성장 |

### AppBar와 SectionTitle

- `AppBar`는 글자만 쓴 고정 막대다. 높이는 `appbar`(56px)에 위쪽 safe area를 더한 값이고, 모서리가 없고(`rounded-none`) 화면과 같은 `background` 위에 선다. 기울기, 테이프, 종이결, 형광 밑줄, 손글씨 제목이 없다. 제목은 기기 글꼴(`font-sans`)의 레벨 1 제목이다.
- `position: sticky; top: 0`이라 그것을 담은 스크롤하는 것의 맨 위에 붙는다. 스크롤하면(첫 픽셀부터) 아래에 `border` 선이 생기고 `data-scrolled`가 켜진다. 화면을 옮겨도 머리줄과 탭 막대는 제자리이고 제목과 버튼만 바뀐다(`PageShell`은 머리줄과 종이를 두고 본문만 움직인다).
- **탭의 첫 화면**(월, 언젠가, 성장)은 왼쪽에 큰 제목(`text-display`)이다. **들어간 화면**은 왼쪽에 뒤로(`backLabel`, `onBack`)와 제목(`text-title`)이고, 오른쪽 `actions`는 둘까지다. 동작이 더 많으면 묶어서 하나로 만든다(월의 이전·다음·더 보기는 한 묶음이다). 둘까지라는 제한은 타입도 검사도 막지 않는다.
- `SectionTitle`은 `text-subtitle`(17px) 굵은 글자이고 그 둘레에 아무것도 그리지 않는다. 화면의 이름(머리줄 20px)과 묶음의 이름이 크기로 갈린다. `id`는 그것이 이름 붙이는 구역의 `aria-labelledby`에 쓴다.
- **상태 슬롯**: `AppBar`의 제목과 `actions` 사이에 `data-slot="status-slot"`이 늘 있다(44×44, 상태가 없으면 비어 있되 크기는 그대로). 머리줄은 상태가 있든 없든 같은 높이·같은 자리라 **상태 표시는 다른 요소를 움직이지 않는다**(규칙; 아래 "상태 슬롯"). 머리줄의 높이(safe area)가 바뀌면 스크롤하는 요소의 `scroll-padding-top`이 따라 바뀐다.
- **첫 포커스**: 제목(`h1`)은 `tabIndex=-1`이고 링을 그리지 않는다. 화면을 열면(`PageShell`, `FullLayer`) 포커스가 제목에 가고, Tab은 제목 다음의 컨트롤로 간다. 글 칸이 스스로 포커스를 청한 양식은 그 칸이 가진다. Esc와 닫은 뒤 포커스 복귀는 그대로다.

### 상태 슬롯

**규칙: 상태 표시는 다른 요소를 움직이지 않는다.** 연결 없음, 올리지 못한 기록, 반영하지 못한 기록 같은 기기의 상태는 흐름 안에도, 화면 위에 떠서도 그리지 않는다. 앱 바의 고정 자리(`StatusSlot`) 하나만 쓴다. 이유: 띠가 본문 위에 떠 있으면 누르려던 줄을 가렸고(N1), 머리줄 아래 한 줄로 바꾸어 본문을 내리면 누르려던 줄이 밀려 다른 줄이 눌리고 깜빡임으로 읽혔다(디자인 리뷰 C-408은 이 결정으로 뒤집혔다). 슬롯은 44×44가 늘 있으므로 상태가 생기고 바뀌고 사라져도 제목·동작·본문·탭 막대의 `top/left/width`가 그대로다(`app.design.29`: 실제 Chrome에서 없음 → 연결 없음 → 대기 → 오류 → 없음을 잰다).

- **배치**: 제목 오른쪽 끝에 슬롯, 그 오른쪽에 `actions`. 슬롯은 이웃의 간격(4px)을 먹어 제목에 44px만 더 쓴다(머리줄 오른쪽 안쪽 여백은 4px). 제목은 자리가 모자라면 공백에서 줄을 바꾼다(머리줄은 자란다). 가장 빡빡한 달력의 다른 달(제목 + 슬롯 + `오늘` + 이전·다음 + 메뉴)은 360px에서도 제목이 잘리지 않는다: **월 머리줄의 제목은 올해의 달이면 `10월`, 다른 해면 `2025년 10월`**(`formatMonthHead`; 다른 해는 `AppBar`의 `compact`로 20px에 놓고, 글꼴이 넓어(Linux·Android의 Noto Sans CJK) 자리에 안 들어가면 공백에서 두 줄(연도 위, 월 아래)로 접는다. 말줄임으로 자르지 않는다. 읽는 이의 이름은 `aria-label`의 완전한 `2026년 10월`; 달력·성장 머리줄, `app.design.31`; 실제 앱 360px에서 `scrollWidth == clientWidth` 확인).
- **누를 수 있는 모양**: 슬롯의 원에 가는 테두리(`border-current/30`)가 있고 누르면 95%로 눌린다. 44×44 자리와 32px 원은 그대로다(밀림 0, `app.design.29`). **연결이 끊긴 순간의 한 줄**: 상태가 처음 연결 없음이 되는 순간에만 한 번, **머리줄 안**의 제목 오른쪽·슬롯 왼쪽 빈 자리(`StatusBubble`, 머리줄 높이 그대로)에 알약(`data-slot="status-bubble"`, `absolute`, `pointer-events-none`, `role="status"`)이 `연결이 없어요. 마지막으로 본 모습이에요`를 3초 말하고 사라진다. 제목의 글자 너비를 뺀 남는 폭 안에서만 그리고(오른쪽 끝이 슬롯의 왼쪽), 폭이 모자라면 문구는 그대로 두고 말줄임으로 줄이며, 56px보다 좁으면 그리지 않는다(문구는 읽는 사람에게 남는다). 그래서 제목·동작·슬롯·본문 어디도 덮지 않고 아무것도 밀지 않으며 입력을 막지 않는다(360px·390px 실측 겹침 0, `app.design.40`). 머리가 여럿 겹친 때(일 보기 층 아래의 월 머리줄)는 맨 위 머리 하나에만 있다. 이미 끊긴 채 연 앱은 이 한 줄이 없다(슬롯과 시트가 말한다). 슬롯의 live region은 더 짧은 `연결이 없어요`를 읽는다(`app.design.33`). **연결 없음은 서버에 닿지 못했을 때만 말한다**: `navigator.onLine`이 거짓이거나 읽기가 기다리거나 `NetworkError`로 끝난 때(`readCouldNotBeMade`, `shared/api`). 서버가 답한 오류(`ApiError`, 4xx·5xx)는 연결 없음이 아니다(`app.design.39`). **반영하지 못한 기록의 표시는 `!` 느낌표(삼각형, `IconAlert`)**로, 올리지 못한 기록의 ⓘ와 모양으로도 갈린다(색만으로 말하지 않는다; 문구에는 느낌표가 없다, `app.design.37`).
- **우선순위·표시**: 위 목록의 순서. 가장 높은 것의 색과 표시, 수는 첫 번째로 수가 있는 상태의 것, 둘 이상이면 작은 점.
- **상세**: 누르면 시트에 상태마다 한 줄. 문구는 `messages/ko/sync.json`(`sync_status_title`, `sync_open_list` 등)과 기존 `errors_*`.
- **알림**: 슬롯 옆의 `role="status"`(오류는 `role="alert"`) 보이지 않는 글이 상태 목록이 바뀔 때 한 번 읽힌다.
- **띠는 없다**: `BandStack`, 머리줄 아래 띠 자리(`band-slot.tsx`의 `HeadBands`, `PageBand`, `PageBands`, `useJoinedBand`), `Collapse`로 높이를 움직이던 띠, `--spacing-bandroom`을 모두 지웠다. `Banner`는 화면 안의 안내(설치 안내 등)에만 쓴다. 각 섹션이 자기 줄 안에서 아직 올리지 못했음을 말하는 자리(`UnsentMark`)는 줄 안에 고정이라 그대로다.


### Button

- 모양 `variant`가 눈을 끄는 세기를 정한다([tokens.md](tokens.md)의 "눈을 끄는 층"): `default`는 채운 초록(주 동작, 한 화면에 하나), `secondary`는 도토리 옅은 면(**보너스·보상이 걸린 동작에만**: `더 해냄 붙이기`), `outline`은 card 면에 1px 선(그 밖의 보조 동작), `ghost`는 글자만(목록 줄의 동작과 묶음 옆의 이동), `destructive`는 채운 빨강이고 확인 창에서만 쓴다. `destructive-text`는 붉은 글자만 있는 위험한 동작이고 **위험한 동작이 하나뿐인 화면**(일정 상세의 `삭제`)에만 둔다. 목록의 줄마다 있는 `폐기`, 초대 `취소`, 거절된 기록의 `지우기`는 `ghost`다.
- `size`: `touch`(h-44, 화면의 기본), `primary`(h-54, `font-bold`, 눌림 턱 없는 초록 알약, D96), 아이콘은 `icon-touch`(44). shadcn의 `default`(36), `sm`(32), `xs`(24), `lg`(40)와 `icon`류는 44px에 못 미치므로 화면은 `touch`나 `primary`를 쓴다. 크기를 안 주면 36px이 된다(검사가 막지 않고, 테스트가 모든 화면의 누를 곳을 읽는다 — `app.design.10`).
- **`pending`**(기다리는 버튼): `shared/ui/index.ts`의 `Button`은 `waiting-button.tsx`의 것이다. 누르면 무엇을 기다리는 버튼은 `pending={기다리는 중인가}`(true나 false)를 받는다. 기다리는 동안 클릭도 폼의 Enter도 가지 않고(`aria-disabled`, 포커스는 남는다), `aria-busy`가 붙고, 채움과 글자가 40%로 옅어지고, 글자 옆에 도는 표시가 붙는다. 표시는 글자의 폭 밖에 있어서 기다림이 시작되고 끝날 때 글자가 움직이지 않는다. 기다림이 끝나면 표시는 투명으로 자리만 남는다. 화면은 버튼에 기다림의 모양을 따로 그리지 않는다. **양식도 함께 잠긴다**: 버튼의 `<form>`(양식이 `<form>`이 아닌 화면은 `PageShell`의 본문, 곧 `data-form-scope`) 안의 다른 칸과 버튼이 50%로 옅어지고(`[data-locked]`), 포커스도 키도 누름도 받지 않고(`inert`, 글 칸은 읽기 전용, 버튼은 `disabled`, 라디오·토글은 `aria-disabled`), 양식은 `aria-busy`가 된다. 쓴 글은 지워지지 않고, 기다림이 끝나면(성공이든 저장되지 않았든) 모두 풀리며 잠기던 때 포커스가 있던 칸은 포커스를 되찾는다.
- 기다리는 핸들러가 이중 제출을 막는 것은 `useSingleFlight`가 따로 맡는다: 두 번째 눌림이 첫 눌림이 그려지기 전에 오면 `pending`만으로는 막지 못한다.

### Pressable과 Item

- `Pressable`은 모양이 없는 누름 대상이다. 포커스 링과 44px(`min-h-target min-w-target`)만 가지고 `className`으로 모양을 쓴다. 44px은 특이성 없이(`[:where(&)]:`) 써서 부르는 쪽의 `min-h-row`나 `min-h-28`이 이긴다(`cn`은 `min-h-target`과 `min-h-28`을 같은 속성으로 알지 못한다). 눌림은 `hover:`와 `active:`로, 안쪽은 `group-hover:`와 `group-active:`로 쓴다.
- `Item`(Avara `item`)은 눌리는 한 줄이다: 앞의 자리(44px, 표시나 스티커), 제목(두 줄까지), 보조 줄, 끝(개수나 상태). 줄 끝에 쉐브론을 붙이지 않는다(시각 방향 v4: 꺾쇠는 달과 주를 넘길 때만 쓴다). 가장자리에서 가장자리까지 가는 줄이라 각지고(`rounded-none`) 줄 사이의 선은 부르는 쪽의 `border-b`다. `render`로 링크가 된다. `spread`는 옆에 다른 조작이 있는 줄(체크를 누르고 그 옆 줄)이라서 눌림 면이 줄 전체를 덮는다. `card`는 날 카드처럼 줄이 아니라 눌리는 카드일 때다(`tile` 면, 모서리 `group`). 상태는 `selected`, `invalid`(제목이 오류 색), `pending`(옅어지고 끝에 도는 표시, 누름 없음), `disabled`다.

### 층과 시트

- `FullLayer`는 위의 층이 모달이어서 뒤(탭 막대 포함)를 읽는 이도 Tab도 닿지 못하게 숨기고(`aria-hidden`), 포커스는 안(첫 조작 대상인 뒤로)으로 갔다가 닫히면 열었던 칸으로 돌아오고, Esc로 닫힌다. 바깥을 누르는 일은 없다. 탭 막대(`z-30`)를 덮고(`z-35`) 페이지(`z-40`) 아래다. `className`이 종이(스크롤하는 요소 자체)다. 아이폰의 키보드가 레이아웃을 줄이지 않으므로 `VisualViewport`의 높이에 맞춘다. 닫히는 동안 보일 내용은 부르는 쪽이 쥐고 있어야 한다.
- `BottomSheet`는 Avara `ui-sheet`(Radix `Dialog`) 위에 바닥 고정, 폰 폭, 위 모서리(`sheet`), 손잡이 36×4, safe area, 90% 안 스크롤을 입힌 것이다. 끌어 닫기는 `motion`의 drag(`useSheetDrag`)이고, 키보드 위로 붙기는 VisualViewport(`useVisibleArea`)가 준다. 이름은 `DrawerTitle`이 붙인다. 포털의 각 부분에 `data-top-layer`를 달아 `PageShell`이 inert로 만들지 않게 하고, 토스트를 누르는 일은 시트 바깥으로 치지 않는다(`keepToasts`).

### 탭 막대와 옆 내비게이션

탭은 다섯이다: 캘린더, 하루, 할 일, 성장, 사진첩(`widgets/app-shell`의 `TABS`). 탭마다 아이콘과 이름이 함께 있고, 켜진 탭은 초록 알약(`selected` 면, `foreground` 글자, 굵기 800)이고 `aria-current="page"`다. 켜진 탭은 주소의 경로만으로 정해진다(달이나 날짜 search는 상관없다).

- **탭 막대**(폭 840px 미만): 좌우와 아래(safe area 위)에서 12px 떠 있는 흰 알약(`card`, `shadow-float`)이고 폭은 400px에서 멈춘다. 안쪽 여백 6px, 높이 64px 이상(글자를 키우면 높아진다). 이름은 줄을 바꿀 뿐 잘리지 않는다. 막대는 높이를 재서 `html`의 `--bar-room`에 적는다(높이 + 12px + 16px = 92px). 화면의 바닥 틀(`pb-above-bar`), 토스트(`bottom-above-bar`), `scroll-padding-bottom`이 그 값과 safe area를 쓴다.
- **옆 내비게이션**(폭 840px 이상, `useWide`): 같은 다섯 탭이 왼쪽 80px 열에 선다(한 칸 64×60px, 위 여백 16px, 흰 면과 `shadow-float`, 맨 아래에 설정의 톱니). 화면은 열 오른쪽(`pl-rail`)에서 시작하고 양식이 열려도 열과 화면의 자리는 그대로다(숨는 것은 아래 막대뿐). 내용보다 먼저 있어 Tab이 먼저 닿는다. 어두운 화면에서는 그림자 대신 위쪽 1px 밝은 선이다(`--float-shadow`). 접고 펼칠 때 어느 쪽이 서는지만 바뀌고 켜진 탭은 바뀌지 않는다. 열의 틀과 단 나누기는 adaptive-layout 일감이다.
- **막대가 양식에서**: 90px 내려가며 옅어지고(`duration-fast`, `ease-in`; Tailwind의 `translate-y-*`는 `translate` 속성이라 전환도 `translate`를 이름으로 건다) 양식이 닫히면 100ms 늦게 올라온다. 사라진 막대는 눌리지 않고(`inert`) 여백(`--bar-room`)도 없다. 움직임을 줄인 기기에서는 바로 바뀐다.
- **기억**: 탭은 마지막으로 보인 주소(달, 날, 쓰는 화면이 아닌 목록)와 스크롤 위치를 앱이 열려 있는 동안 기억한다(`useTabs`). 새로 열면 하루 탭의 오늘이다. 켜진 탭을 다시 누르면 그 탭의 처음으로 돌아가고(캘린더의 이번 달, 하루의 오늘), 이미 처음이면 맨 위로만 스크롤하며 주소와 기록은 그대로다. 탭을 옮기면 기록에 한 칸이 생겨 뒤로 키가 앞서 있던 탭으로 간다.
- **돌아온 화면**: 탭이 기억한 화면이 탭의 첫 화면이 아니라 루틴 관리나 설정, 양식 같은 한 겹 위의 화면이면, 그 탭의 첫 화면을 먼저 기록에 올리고 그 위에 그 화면을 올린다. 그래서 돌아온 화면에서 서는 탭은 들어온 탭이고(다녀온 탭이 아니다), 그 탭을 다시 누르면 첫 화면이고, 뒤로도 첫 화면이다. 주소로 바로 연 루틴 관리나 설정의 뒤로(뒤에 기록이 없을 때)는 서 있는 탭의 첫 화면이다(`useLitRoot`).
- **톱니**: 폭 840px 미만에서 설정은 성장 탭의 것이라 성장이 켜진다. 폭 840px 이상에서는 톱니가 어느 탭에서든 열 수 있는 옆 내비게이션의 것이라 설정과 그 아래 화면에서는 톱니 하나만 켜지고 탭은 켜지지 않는다. 들어온 탭은 기억해 두어 뒤로가 그리로 간다.
- **옆 내비게이션과 양식·대화상자**: 840px 이상에서 양식과 대화상자 옆의 옆 내비게이션은 눌린다. 스크림은 옆 내비게이션 오른쪽에서 시작한다(`data-side-nav`는 양식이 뒤를 막을 때 남겨 두는 것). 탭을 누르면 한 번에 그 탭으로 간다. 양식에서 바꾼 것이 있으면 다른 나가는 길과 같이 `저장하지 않고 나갈까요?`를 먼저 묻는다(`useLeaveAsk`, D105·D112). 양식(`PageShell`)은 어느 폭에서나 Esc로 머리의 뒤로처럼 한 층만 닫히고, 그 아래 대화상자는 다음 Esc에 닫힌다.
- **글자 크기**: `<meta name="text-scale" content="scale">`가 있어 Android Chrome(146 이상)이 시스템 글꼴 크기를 `1rem`에 반영한다. `html`의 글자 크기는 정하지 않는다. 막대와 옆 내비게이션은 높이를 재서 `--bar-room`에 적는다.
- **좁은 폭(200px 안팎)**: 머리줄은 `min-h-appbar`로 56px이고 이름이 두 줄이 되면 자란다(말줄임 없음). 줄 끝의 입력 칸은 10rem 아래로 줄지 않고, 자리가 없으면 표시와 단추 아래 한 줄로 내려간다.
- 뒤로는 어느 화면에서나 화살표(`IconArrowLeft`)이고 꺾쇠(`IconChevronLeft/Right`)는 달과 주를 넘길 때만 쓴다. 하루 보기는 탭의 첫 화면이라 뒤로가 없고, 일정 상세는 주소로 바로 열어도 그날의 하루 화면이 윗자리다.

한 규칙이다: **글을 쓰는 양식은 탭 막대를 가리고(막대가 그려지지 않는다), 목록과 보는 화면은 탭 막대를 보인다.** 양식의 틀은 `PageShell`이다. 한 화면 안에서 목록이 양식으로 바뀌는 곳(감정 관리의 한 감정)은 양식이 되는 순간 `PageShell`이 목록 위에 덮이고, 그동안 막대는 inert다.

| 라우트 | 종류 | 탭 막대 |
|---|---|---|
| `/calendar`, `/day`, `/day/$date`, `/someday`, `/growth`, `/album` | 탭의 첫 화면 | 보임 |
| `/`(앱의 첫 주소) | 하루 탭의 오늘로 보낸다 | |
| `/settings`, `/settings/tokens`, `/routines`, `/moods`, `/feedback-sent`, `/rejected`, `/invites` | 목록·보는 화면(성장 탭의 톱니에서 들어간다) | 보임 |
| `/day/$date/items/$id` | 하루의 한 줄의 일정 화면. 600px부터 하루 오른쪽 단, 그 아래에서는 하루 위의 전체 화면 | 600px 아래에서 없음, 600px부터 보임 |
| `/someday/$id` | 언젠가의 일정 양식 | 없음 |
| `/routines/new`, `/routines/$id`, `/routines/rest`(쉬기) | 루틴 양식 | 없음 |
| `/settings/tokens/new`, `/feedback`, `/settings/export`, `/settings/import` | 접근 키·제안·내보내기·가져오기 양식 | 없음 |
| `/moods`의 한 감정(추가·고치기) | 양식(목록 위에 덮임) | 가림(inert) |

양식의 본문은 머리줄 아래 24px(`formtop`)에서 시작하고 첫 칸은 모든 양식에서 81px(56 + 1 + 24)에 선다(`PageShell`이 한 곳에서 정하고, 초안 안내는 첫 칸 이름표 줄 안이라 높이를 더하지 않는다). 테스트가 라우트마다 어느 쪽인지 읽는다(`app.design.24`, `app.tabs.04`).

## 넓은 화면의 틀

구간은 창의 폭으로 정한다(`useWindowClass`): 600px 미만 좁음, 600~839px 중간, 840px 이상 넓음. 창의 높이가 480px 미만이면 폭과 상관없이 한 단이고 탭은 옆 내비게이션이다. 배치는 스타일로만 바꾼다. 같은 요소가 폭마다 다른 모양을 입을 뿐이라 접고 펼칠 때 적던 글, 커서, 열린 화면이 남는다(`app.layout.15`, `17`). Tailwind 변형 `two:`(600px 이상, 높이 480px 이상), `expanded:`(840px), `three:`(1200px)가 `index.css`에 있고 `useWindowClass`가 같은 숫자를 읽는다.

| 이름 | 어디 | 규칙 |
|---|---|---|
| `Columns` | `shared/ui` | 한 단, 두 단(반씩, 840px부터 오른쪽이 360~400px), 1200px부터 세 단(왼쪽 320px). 창 가장자리와 단 사이 24px, 단마다 따로 스크롤, 한 단의 줄은 560px에서 멈춘다. 곁단에 열린 것(`sideOpen`)은 좁은 창에서 한 화면이 되고, 열린 것이 없고 `sideAlways`도 아니면 곁단은 그려지지 않는다. 탭마다 단에 무엇이 오는지는 그 화면의 일감이 정한다 |
| `PageShell` | `shared/ui` | 600px부터 가운데 대화상자(폭 560px, 높이 창의 80%까지, 뒤는 `stage-overlay`). 같은 요소의 스타일 변경이다 |
| 탭에서 들어간 화면(설정, 루틴, 감정, 보낸 제안, 반영하지 못한 기록, 초대) | `AppShell` | 600px부터 같은 화면이 대화상자다(`opensAsDialog`). 가로로 가운데, 위쪽은 창 높이의 10% 아래에 붙어 서서 내용이 들어와 높이가 바뀌어도 머리가 움직이지 않는다(D144). 뒤의 화면은 눌리지 않는다. 840px 밑에서는 아래 탭 막대도 스크림 아래라 눌리지 않고, 840px부터는 스크림이 옆 내비게이션 오른쪽에서 시작해 옆 내비게이션이 양식 옆에서처럼 눌린다. Esc로 닫으면 연 곳(톱니)으로 초점이 돌아간다. 다른 층(시트, 확인 창)이 떠 있으면 Esc는 그 층의 것이다 |
| `BottomSheet` | `shared/ui` | 600px부터 폭 360px의 작은 창이고 손잡이가 없다. 누른 것을 가리지 않는 쪽(`placeBeside`: 오른쪽, 없으면 왼쪽, 없으면 가운데. 위쪽 절반이면 위에서 아래로, 아래쪽 절반이면 아래에서 위로)에 서고 창의 가장자리에서 24px 안으로 들어가지 않는다. 창이 바뀌면 다시 놓인다 |
| 탭 막대와 옆 내비게이션 | `widgets/app-shell` | 바뀔 때 200ms 동안 새로 오는 쪽이 또렷해진다(움직임을 줄이면 바로). 설정의 톱니는 옆 내비게이션 맨 아래에 있고 성장 탭의 머리에는 그리지 않는다 |

삭제 확인은 어느 폭에서나 가운데 창(`ConfirmDialog`)이고 폭은 400px까지다.

## 하루 탭: 목록과 시간표

`pages/calendar`의 `DayPage`(`ui/day/*`). 하루는 두 보기로 본다(D100). `목록`은 그날의 일을 시간과 상관없이 한 목록으로 보이고, `시간표`는 하루의 시간 전체를 보이며 일정은 시작과 끝에 맞춘 블록이다. 처음 쓰는 기기는 목록으로 열고, 고른 보기는 기기에 남아(`nabom.prefs.v1`의 `dayView`) 다른 날과 다시 연 앱도 그 보기로 연다. 위에서 아래로: 머리, 설치 안내(있을 때), 주간 띠, 날짜 줄, 그리고 보기의 본문(목록, 또는 시간 없는 띠와 시간 축). 머리(주간 띠, 날짜 줄)는 고정이고 보기를 바꾸면 본문만 바뀐다. 그 아래는 **스크롤 하나**(`data-slot="day-scroll"`)다: 시간표에서는 시간 없는 띠가 시간 축 위에 제 높이대로 있고(안쪽 스크롤 상자도 높이 제한도 없다: 띠는 아무것도 잘리지 않는다) 같은 스크롤에서 시간 축이 이어진다. 본 자리는 날과 보기마다 앱이 열려 있는 동안 기억한다. 화면은 창 높이에서 `--bar-room`을 뺀 높이이고(그 아래에 쉘의 `pb-above-bar`가 붙어 창 전체는 스크롤되지 않는다) 두 단 이상에서는 `Columns`의 단 높이가 같은 값이다. 달력 옆의 하루도 같은 화면이다.

| 자리 | 규칙 |
|---|---|
| 머리 | `AppBar`(`compact`): 제목 `11월 넷째 주`(그 주의 달과 몇째 주, 일요일 시작, 1일이 든 주가 첫째), 오른쪽에 `오늘`(오늘이 아닐 때), `‹ ›`(한 주 이전·다음, 같은 요일로). 꺾쇠는 주와 달을 넘길 때만 쓴다 |
| 주간 띠 | 7칸. 고른 날은 2px `selected-outline`, 오늘은 초록 원, 일요일과 공휴일의 숫자는 `holiday`. 날을 누르면 그날(`/day/$date`, 오늘은 `/day`)로 `replace`한다. 띠를 옆으로 48px 넘게 밀면 한 주(짧거나 위아래가 더 큰 밀기는 원래 주로 돌아온다, `turnOfDrag`). 오늘 이후의 날은 놓을 자리이기도 하다(작은 달력의 날 칸과 같은 규칙, D104): 언젠가의 줄을 끌어 오면 그 날에 `drop-over` 점선이 서고 놓으면 그날에 시간 없이 놓인다. 놓기 모드(줄을 눌러 든 때)에는 날의 이름이 `12월 3일 목요일에 놓기`가 되고 누르면 그날에 시간 없이 놓는다(그날로 가지 않는다). 지난 날은 놓을 자리가 아니고 누르면 그날이 열린다 |
| 날짜 줄 | 폭이 달라도 같다. 첫 줄은 날짜(h2)와 오른쪽 끝의 **돌아보기 단추**(얼굴 그림 + `돌아보기` 글자, 높이 44px, 감정이 있으면 그 얼굴, 없으면 그려진 얼굴, 앞날은 자리만). 그 아래 줄 전체에 그날의 해낸 수와 오른쪽 끝의 공휴일 이름(줄 높이 `h-5`를 처음부터 잡아 둔다. 해낸 수는 384px에서도 `미룸`, `보너스 스티커`까지 잘리지 않는다), 그 아래 날씨의 자기 줄(`h-6`, 날씨 칸과 `날씨 볼 동네 고르기`: 날씨가 없으면 칸은 너비가 없어 동네 고르기가 날짜와 같은 왼쪽 끝에서 시작한다, C-656)과 그 오른쪽 끝의 **보기 고르기**(`Segmented`, `목록`·`시간표`, 이름 `하루 보기`, 너비 136px, 높이 52px)가 있다. 고른 표시(`selected-mark`)는 누른 칸으로 200ms에 미끄러지고 움직임 줄이기에서는 바로 선다(D86). 앱이 열리는 동안(`DayPending`)에도 그 자리를 같은 크기로 잡아 둔다. 날씨는 단추 곁에 없어 단추의 일로 읽히지 않는다. 자리는 비어 있어도 있어 채워도 아무것도 밀리지 않는다. 돌아보기 단추는 회고(`/day/$date/review`)로 간다 |
| 목록 | 루틴 줄 아래에 그날의 줄이 모두 적은 순서로 선다(일정은 제 id, 반복의 그날 줄은 규칙의 id 순): 시간 없는 일, 시간을 정한 일, 여러 날 일정, 미룬 흔적, 일찍 해낸 일. 시간을 정한 줄은 제목 아래에 시간(`오후 2:30 – 3:30`, 해낸 일정은 실제 시간)을 적고 화면 낭독기는 제목 뒤에 읽는다. 접지 않고 시간순으로 다시 세우지 않는다. 줄의 동그라미, 누르기, 왼쪽으로 밀기, 길게 누르기는 띠의 줄과 같다(`PlanRow`). 끝에 `일정 추가` 줄이 있고 적은 일은 시간 없는 일로 끝 줄이 된다. 일이 없는 날은 루틴 줄과 적는 줄만 있다. 600px부터 오른쪽 단의 언젠가 줄을 목록 위에 놓으면 그날의 시간 없는 일이 된다 |
| 시간 없는 띠 | 루틴 줄(`RoutineSection` 그대로, routine-row가 옮긴다), 여러 날 일정(맨 위), 시간 없는 일(셋까지, 나머지는 `N개 더`: 눌러 펴고(`aria-expanded`) 같은 버튼이 `접기`가 된다. 펼침은 사용자가 일으킨 변화라 아래가 200ms로 자리를 내주고 돌려준다, D40), 끝의 `일정 추가` 줄(다른 묶음과 같은 `AddLine`, 시간 없는 일을 쓴다. `자세히` 없음, C-643). 줄을 쓰면 접힌 것이 펴져 새 줄이 쓴 자리에 보이고, 한 번 펴 둔 날은 일정 화면에서 돌아와도 펴져 있다. 미룬 일의 흔적은 시각이 있어도 이 띠의 줄이다. 하루는 창의 `main` 하나이고 600px부터 옆에 열린 일정은 이름 `일정 상세`의 `complementary`(같은 요소의 역할만 바뀌어 접고 펴도 쓰던 것이 남는다)이며, 600px 밑에서는 일정이 `main`이다 |
| 시간표로 열기 | 시간표의 하루는 시간 없는 띠를 지나 **시간 축에서** 열린다(오늘이면 지금 1시간 전, 아니면 첫 일정의 1시간 전이나 오전 8시가 든 시각). 그 시각의 줄이 맨 위(띠 줄 40px 아래 `LABEL_LEAD` 18px)에 서서 **라벨이 온전히** 보이고 `지금` 줄이 곧 보인다. 띠가 위로 지나가 있는 동안 한 줄 `루틴 1/3 · 시간 없는 일 1/2`(루틴 수는 그날 회차 있는 루틴만 세고 요일 없는 루틴은 붙인 날에만 `+1`, C-645)(시간 없는 일이 없으면 루틴만, 둘 다 없으면 `시간 없는 일 펼치기`)이 축 위에 붙어 있고(`sticky`, 자리를 차지하지 않는다) 누르면 스크롤이 띠 맨 위로 간다. 띠는 접히지 않는다(`inert`도 없다): 쓰던 글은 그대로다. 띠가 읽히며 자라는 동안(루틴은 일정보다 늦게 온다) 사람이 스크롤을 만지기 전에는 그 키만큼 스크롤을 더해 시각이 내려가지 않는다(`overflow-anchor: none`으로 브라우저의 보정을 끈다) |
| 시간 축 | 하루 시작 시각(설정, 기본 오전 6시, D65)부터 다음 시작 시각까지 24시간이다(예: 오전 6시 … 다음 날 오전 5시). 한 시간 56px(`--spacing-hour`)에 점선, 한 시간마다 누르는 자리(`오후 2시, 비어 있음, 일정 넣기`). 자정을 지난 칸은 같은 축 아래쪽에 이어지고(그 줄 왼쪽, 시간 이름 옆에 다음 날의 날짜 이름표 `12/11 금`, 시작이 0시면 없다. 이름표는 오른쪽 끝의 `지금` 알약과 겹치지 않는다) 축 끝 아래에 `다음 날 보기` 줄이 있어 누르면 다음 날 하루 보기가 열리고(이어 붙이지 않는다, C-651) 그 시각의 일정은 그 하루의 날짜에 붙는다. 하루는 한 축뿐이라 스크롤로 다음 날이 이어 붙지 않는다(다른 날은 주간 띠). 일정은 자정을 넘지 못해, 자정 앞에서 시작하면 오후 11시 55분까지다. 처음 자리는 오늘이면 지금의 한 시간 전, 다른 날이면 첫 일정의 한 시간 전, 일정이 없으면 오전 8시이고 모두 축 안(시작이 8시 이후면 시작 시각)이다. 본 자리는 날마다 앱이 열려 있는 동안 기억한다. 날짜에 놓기의 시간 축도 같은 축이다 |
| 블록 | 면은 종류의 옅은 색(`kind-*-soft`), 왼쪽에 동그라미(함·안함, 자리는 그대로), 제목(굵게), 시간. 끝이 없으면 한 시간. 누르는 영역은 44px 이상(짧은 일정은 44px로 그려 옆 일정이 포개지지 않게 옆 열에 선다). 겹치면 좌우로 서고 셋 이상은 둘과 `+N`(눌러 모두 펴고 `접기`). 블록을 누르면 일정 화면이 열린다 |
| 지금 선 | 오늘에만. 선은 블록 뒤(`z-0`)에서 시간 이름 열 오른쪽(`pl-12`)부터 가고, `지금` 알약은 선의 오른쪽 끝에서 블록 위(`z-20`)에 선다(일정이 진행 중이어도 보인다). 누를 수 없고 둘의 가운데는 지금의 분이다. 시각 이름은 선 가까이에서도 가리지 않고, 축은 끝에 다음 하루가 시작하는 시각의 이름과 줄(`axis-end`)이 있다. 새벽(시작 시각 전)에는 어제의 하루가 오늘이라 선이 어제 축의 아래쪽(자정 뒤)에 선다 |
| 새 블록 | 빈 자리를 누르면 누른 시각을 30분 단위로 내린 자리에 한 시간 길이로(다음 일정이 가까우면 거기까지, 일정 안이면 그 끝에서, 15분 아래로는 줄지 않고 자정을 넘지 않는다) 블록이 생기고 블록이 제목 칸이다(`InlineField`). 화면 가운데 입력 창은 없다. Enter는 약속으로 그 시간에 쓴다. 제목 없이 나가거나 Esc는 사라지고 아무 말도 없다. 적고 나간 것(키보드가 내려갈 때)은 남긴다 |
| 두 단 | 600px부터 오른쪽 단은 다음 일감(날짜에 놓기)의 자리이고 지금은 비어 있다. 쉘은 이 화면의 너비를 자르지 않는다(`fillsWindow`). 접고 펼칠 때 같은 요소이고 축의 자리와 쓰던 글이 그대로다 |

**일정 화면은 하루의 한 부분이다**(D57). `/day/$date/items/$id`는 하루와 같은 화면(`routes/_app.day.tsx`)이 그리고, 그 화면의 오른쪽 단(`Columns`의 `side`)에 일정 화면(`EntryDetailPage`, `PageShell placement="side"`)이 열린다. 600px 아래에서는 같은 요소가 하루 위의 전체 화면이다(`Columns`의 `sideOpen`: 하루는 감춰질 뿐 그려져 있다). 600px부터 일정 화면은 단 안에 흐름대로 서고(`two:static`), 머리의 나가는 표시는 `×`(닫기, 하루로 돌아간다)이며, 하루는 눌릴 수 있다(`inert`로 막지 않는다). 다른 블록을 누르면 `replace`로 자리를 바꾼다. 하루의 축은 가려졌다 다시 그려질 때 본 자리로 돌아간다.

만들 때는 제목만 있다(`자세히` 없음, 새 일정 양식 없음). 반복, 메모, 장소, 시간 고치기는 만든 뒤 블록을 눌러 여는 일정 화면에서 한다. 일정 화면의 `매월 반복` 줄은 시트를 열고, 시트의 `반복으로 바꾸기`가 서버의 한 번의 쓰기(`plan-items.repeat`)로 그 일정을 그 날부터 매월 같은 날의 규칙의 첫 날로 바꾼다(일정은 없어지고 매달린 할 일은 놓인다). 날은 일정의 날이라 고르지 않는다. 화면에서 고친 것이 저장되기 전에는 줄이 기다린다. 한 날의 일정(한 일정도)에만 줄이 있고, 미룬 적이 있는 일정과 여러 날의 일정에는 없다. 그래도 서버가 거절하면(다른 기기에서 미뤘을 때) 반복의 말로 알려 준다: `미룬 적이 있는 일정은 반복으로 바꿀 수 없어요`, `여러 날의 일정은 반복으로 바꿀 수 없어요`. 반복 쓰기를 둘로 나누는 길(규칙을 만들고 일정을 지움)은 없다 — 한쪽만 닿으면 일정이 둘이 된다.

## 도메인 컴포넌트

| 이름 | 어디 | 규칙 |
|---|---|---|
| 달력 칸 | `pages/calendar` | 칸 하나가 누름 대상(약 55×72). 안은 스티커 자리 20px을 2×3으로, 최대 6자리(넘으면 5개 + `+N개`). 순서: 해낸 일정, 도토리, 점선 자리. 루틴 스티커는 자리를 쓰지 않고 자리 아래 한 줄의 12px 점(그 루틴의 색을 루틴 점 토큰 `routine-dot-<색>`으로, 흰 테두리 없음)이다 — 큰 스티커는 계획한 일과 보너스만 센다. 높이가 모자라면 일정 한 줄이 감정 얼굴 줄과 루틴 점보다 먼저다(D114). 날짜 줄 오른쪽 끝에 그 날의 감정 얼굴(20px), 사진이 있으면 오른쪽 아래에 작은 사진 표시 하나(일기 표시는 없다). 제목 글자 없음. 오늘은 초록 원 안의 날짜(오늘에만). 미룬 일의 `→ 27`은 마지막 스티커 자리 바로 다음 줄(4px)에 붙는다. 키보드 포커스는 칸 안쪽 오프셋의 2px 링 |
| 일정 줄 | `pages/calendar` | 높이 48. 왼쪽 표시 28(안함 점선, 함 스티커, 미룸 펜 화살표), 제목, 꼬리표, 줄 끝 `>` 44. 취소선·흐림 없음 |
| 미룸 시트 | `pages/calendar` | 목적지를 고르기 전에는 화살표가 없다. 날짜 고르기는 같은 시트 안에서 달력으로 바뀐다 |
| 일정 화면 | `pages/calendar` | 추가와 고치기가 한 화면(`ScheduleEditor`). 칸 순서: 제목, 날짜, 시간(`종일 \| 시간 지정`, 아래에 `시작`·`끝` 또는 `끝 날짜` 줄이 180ms에 열린다), 반복(새 일정만), 카테고리, 메모. 그 아래 `미루기`·`삭제`, 고정 막대(`PageFoot`)에 `저장`. 세 버튼은 늘 같은 요소·같은 자리이고 켜지고 꺼지기만 한다: `저장`은 바뀐 것이 없거나 제목이 비거나 끝이 시작보다 이르면 꺼지고(이유는 막대 위 한 줄에 자리를 잡아 둔다), `미루기`는 안함인 일정에서만 켜지며 함인 일정에서는 그리지 않고 자리(`h-11`)만 둔다. 날이 지난 안함 일정은 날짜 줄이 잠기고 `지난 날의 일정은 미루기로 옮길 수 있어요`가 아래에 선다. `저장`은 `type="submit" form=…`에 `pending`을 받아 기다리는 동안 날짜·시간·끝 날짜·반복·카테고리·메모와 `미루기`·`삭제`까지 양식 전체가 잠긴다(`form-lock.ts`). `미루기`는 `outline`, `삭제`는 `destructive-text`다. 미룸 줄과 반복의 회차는 읽기만 하고 `미룸 취소`나 `미루기`·`삭제`가 있다 |
| 한 줄 추가 | `pages/calendar` | 하루 탭의 목록 끝(시간표에서는 시간 없는 띠 끝)의 `일정 추가` 칸(`DayAddLine`). Enter가 그날의 종일 일정을 만들어 목록의 끝 줄로 세우고 칸은 비워진 채 포커스를 지킨다. 빈 제목은 아무 일도 없고 문구도 없다. `자세히`는 없다(D47) |
| 일 보기의 시각 | `pages/calendar` | 목록에서 시간을 정한 줄은 제자리(적은 순서)에 서고 시각은 제목 아래 한 줄(`오전 9:00`, `오후 7:30 – 9:30`)이다. 여러 날 일정은 첫날부터 마지막 날까지 모든 날에 줄이 있고 제목에 `(11/28 – 11/30)`이 붙으며 숫자에는 마지막 날에만 센다. 줄이 자리를 옮기는 길이: 줄이 생기거나 사라지면 180ms, 같은 줄이 새 시각의 자리로 가면 250ms |
| 월 띠 | `pages/calendar` | 여러 날 일정은 칸 사이를 잇는 6px 선(카테고리 색, 함이면 50%)이다. 날짜 숫자 아래에 달에서 가장 깊은 겹침만큼(최대 2줄) 자리를 두고, 겹치는 일정은 다른 줄이다. 시작 칸은 왼쪽이, 마지막 칸은 오른쪽이 둥글고 주를 넘어 이어지는 칸은 평평하다. 스티커 자리와 숫자는 마지막 날 칸에 있다. 한계: 선에는 글자가 없고(칸의 읽는 이름에 `여러 날 일정 n개`) 셋째 겹침부터는 그리지 않는다 |
| 추천 카드 | `pages/calendar` | 새 주·새 달 첫 열기에 한 번. 캐릭터·소리·알림 없음 |
| 설치 안내 | `features/install-guide` | 설치한 앱·닫은 기기에서는 없음. Android는 `앱 설치`, iOS는 순서 세 줄. 화면이 열릴 때 이미 알 수 있는 것만 보인다: Chrome이 설치할 수 있다고 뒤늦게(`beforeinstallprompt`) 알리면 읽고 있는 화면을 밀지 않고 다음에 하루 화면이 열릴 때 있다(D40) |
| 공휴일 이름 | `pages/calendar`(`day-page.tsx`) | 하루 페이지 본문 맨 위에 `holiday` 색 14px 한 줄(`한글날`, 이름은 서버가 이미 화면 이름으로 다듬는다). 이 줄은 **공휴일이 아닌 날에도 20px 자리가 있다**(`data-slot="holiday-name"`, 비어 있음): 공휴일 읽기가 하루 페이지의 읽기보다 늦게 와도 아래 줄이 밀리지 않는다. 월 칸은 붉은 숫자 + 접근성 이름 `공휴일 한글날` 그대로(`app.design.36`) | |
| 루틴 섹션 | `entities/routine` | 하루 페이지의 `루틴`. 그 날 회차가 있는 루틴과 요일 없는 루틴(D68: 매일, 만든 날 앞의 날도)마다 그 루틴 색의 옅은 면과 색 고리 동그라미(일정·할 일의 동그라미와 같은 규칙, C-644), 누르면 확인 없이 같은 색의 진한 스티커가 붙고 다시 누르면 떨어진다. 한 줄에 다 안 들어가면 같은 높이로 옆으로 스크롤하고 가려진 끝이 흐려진다. 앞날은 동그라미가 흐리고 눌러도 붙지 않으며 문장도 없다(날짜가 말한다). 요일 있는 루틴의 회차 아닌 날에 `더 해냄`으로 남은 옛 스티커는 같은 색 스티커로 보이고, 뗄 때 `이 날 기록을 지울까요?`를 묻는다(다시 붙일 수 없다). `쉬기`는 요일 있는 루틴이 있을 때만 있다. 연결이 없을 때 쓰기가 기기에 남아 있으면 머리 줄의 정해진 자리에 `아직 올리지 못했어요`가 뜨고 아래는 밀리지 않는다. 회차 없는 날(쉬는 날, 계획에 없는 요일)은 줄도 문장도 없다. 연속 기록·알림 없음 |
| 일찍 해냄의 도토리 | `entities/routine` | 앞날의 일정을 일찍 해내면 도토리가 붙고 똥구리가 한 번 손을 흔든다(`BonusMoment`). 하루 보기에 루틴 `더 해냄` 단추는 없다(D68) |
| 루틴 관리·쉬기 | `pages/routines` | 추가, 고치기(이름 1~8자, 색 5종, 요일), 보관(확인 창), 위로·아래로. 쉬기는 여러 루틴을 한 번에, 기간과 `다시 볼 날`. 끝내기·취소·더 쉬기. 쉬기는 저절로 끝나지 않는다 |
| 감정 | `entities/day-record` | 하루 페이지의 `감정`. 또뚱이 표정 16종(D109·D129)과 추가 이모지(고른 뒤에는 고른 얼굴·이름·`바꾸기` 한 줄로 접힌다)는 `ChoiceGroup`(라디오 그룹)이다. Tab이 한 번 들어가고 화살표가 옮기며 고르고 화면 낭독기는 "n 중 m"을 읽는다. 같은 얼굴을 다시 누르면 해제, `한 줄`(100자, 1.5초 뒤 저장). `감정 관리`: 더하기·고치기·숨기기·순서, 사람이 더한 감정의 `삭제`(붉은 글자, 확인 창, D130). 삭제한 감정은 목록과 고르는 곳에서 빠지고 그 감정을 남긴 날은 그대로 보인다. 기본 감정은 숨기기만 한다 |
| 사진 & 일기 | `entities/day-record` | 사진은 기기에서 JPEG로 줄여(긴 변 2048, 썸네일 512, 3MB 이하) 메타데이터 없이 올린다. WebKit의 canvas JPEG에 Exif와 IPTC가 실려 나와 서버가 거절하므로 `shared/lib/image.ts`가 `stripJpegMetadata`로 잘라 낸 뒤 서버 규칙(`checkJpeg`)으로 다시 검사한다. HEIC는 iOS가 JPEG로 바꿔 넘기게 `accept`로 둔다. 일기는 멈추고 1.5초 뒤 저장, 닫을 때도 저장. 앞날은 남길 수 없다는 한 줄 |
| 이 달의 한 장 | `pages/calendar` | 지난 달부터. 스티커 더미, 숫자 한 줄, 대표 감정, 사진 셋, 맨 아래 `이번 달도 초록해.`(D19). 처음 열릴 때만 한 번 움직인다 |
| 성장 & 사진첩 | `pages/growth` | 일정 완료 한 줄(달력 아래와 같은 함수), 루틴 성취(요일 있는 루틴은 `N일 중 M일`과 막대, 요일 없는 루틴은 `N일`뿐, 퍼센트 없음), 감정 분포, 다시 챙긴 일, 사진첩(날 카드, 최신순, `더 보기`) |
| 상태 슬롯 | `shared/ui/status-slot.tsx`(`StatusSlot`, `StatusProvider`, `useStaleMark`), 기기의 상태는 `widgets/app-shell`(`DeviceStatus`) | 머리줄 오른쪽의 고정 44×44 자리. 가장 중요한 상태 하나의 역할색 원(오류 `error` > 연결 없음·마지막으로 본 모습 `warning`(wifi-off) > 올리지 못한 기록 `notice` > 로그아웃 대기 `notice` > 앱 새로 열기 `warning`)과 수 알약: **수는 순서대로 첫 번째로 수가 있는 상태의 것**(연결 없음 + 대기 3 = wifi-off 경고 원 + `3`), 상태가 둘 이상이면 오른쪽 아래에 작은 점. 접근성 이름은 지금 있는 상태를 순서대로 `·`로 이은 한 문장(`연결이 없어요 · 아직 올리지 못한 기록 3개`). 누르면 `BottomSheet`가 열려 상태마다 한 줄: 연결 없음/마지막으로 본 모습, 올리지 못한 기록 N개·반영하지 못한 기록 N개(`기록 보기` → `/rejected`), 로그아웃 대기(`다시 시도`), 새로 열기. 보이지 않는 live region이 상태 목록이 **바뀔 때 한 번** 알리고(오류는 `role="alert"`) 수만 늘 때는 다시 읽지 않는다. 화면이 "마지막으로 본 모습"을 알릴 때는 `useStaleMark(stale)`(달력·일 보기·일정 상세·성장). 모든 머리줄(층 위의 `PageShell`·일 보기 층 포함)이 같은 슬롯을 갖고, 로그인 화면은 머리줄이 없어 슬롯이 없다(로그아웃 대기는 로그인 화면이 위쪽 한 자리에 직접 말한다). `/rejected` 목록 위에서는 두 개수 줄이 없다 연결이 있을 때 올라가는 중인 사진은 기록이 기다리는 것이 아니라 칸의 고리가 말하는 것이라 수에 들어가지 않고, 올리기가 실패한 뒤부터 센다(연결이 없으면 센다, D88). |
| 반영하지 못한 기록 | `pages/rejected` | 맨 위 `아직 올리지 못한 기록 N개`(올라갈 차례, 취소 없음, 사진은 작은 그림), 그 아래 `반영하지 못한 기록 N개`(최근 거절이 위). 줄마다 종류·날짜·글(일기는 두 줄)·이유(원인과 다음 행동)와 `다시 보내기`(기간이 지난 기록과 하루 한도에만), `글 복사`(글이 있을 때), `지우기`(확인 창). 둘 다 없으면 한 줄. 메뉴에서 들어가고 0개이면 메뉴 행이 없다 |

## 받은 shadcn 파일에 가한 편집

`shadcn add -o`로 받은 파일을 갱신하면 아래 줄을 다시 입힌다. 이 표는 `shadcn@4.23`이 내려 주는 `base-maia` 파일을 repo의 포매터(`vp fmt`)를 거쳐 `apps/web/src/shared/ui/`와 줄 단위로 견주어 만들었다. 표에 없는 받은 파일은 `"use client"` 지시어 한 줄 말고는 같다.

| 파일 | 편집 | 이유 |
|---|---|---|
| `button.tsx` | `size`에 `touch`(`h-11 gap-2 px-5 text-sm`), `primary`(`h-target-primary gap-2 px-6 text-base font-bold`), `icon-touch`(`size-11`)를 더했다 | 누르는 곳 44px, 주 동작 52px. 받은 `default`·`sm`·`xs`·`lg`·`icon`은 그대로 둔다 |
| `button.tsx` | Avara `ui-button`(Radix `Slot`)을 알약(`rounded-full`)·눌림 0.98·`ring` 포커스 링 하나로 고치고, 모양 없는 `Pressable`을 같은 파일의 누름 바탕으로 합쳤다. `asChild`로 링크가 된다 | 누르는 모든 것이 같은 답을 하고 포커스 링과 누름 크기가 한 곳에 있다. 주 동작의 눌림 턱은 뺐다(D96) |
| `button.tsx` | `destructive-text` 변형(붉은 글자, 눌림·호버 면은 `muted`)을 더했다 | brief ds-base F3: 위험한 동작은 붉은 글자이고 채우는 것은 확인 창뿐이다 |
| `button.tsx` | `destructive`를 옅은 면(`bg-destructive/10 text-destructive …`)에서 `bg-destructive text-background hover:bg-destructive/90 focus-visible:ring-destructive/30`의 채운 면으로 바꿨다 | 옅은 면은 dark에서 글자 대비가 모자랐고, 위험한 동작은 확인 창에서만 채운다는 규칙의 면이다 |
| `toggle.tsx` | `size`에 `touch`(`h-target min-w-target px-3`)를 더했다 | 요일 칩이 `h-9`에 눌려 44×36이었다. `size-target`은 `h-9`를 이기지 못한다 |
| `progress.tsx` | 막대의 `bg-primary`를 `bg-now`로 바꿨다 | 진행에는 `now`, 주 동작의 면에는 `primary`를 쓴다 |
| `button.tsx` | `outline`의 `bg-input/30 hover:bg-input/50`을 `bg-card hover:bg-muted`로 바꿨다 | 눌렸거나 꺼진 것처럼 보이는 회색 채움 대신 card 면과 1px 선. 갤러리와 화면의 두 모양이 하나가 된다 |
| `dialog.tsx`, `alert-dialog.tsx` | 스크림 `bg-black/80`을 `bg-stage-overlay`로 바꾸고 `supports-backdrop-filter:backdrop-blur-xs`를 뺐다 | 종이 위에 흐림 효과를 쓰지 않는다. 스크림 색은 `tokens.css` |
| `skeleton.tsx` | `bg-muted`를 `bg-accent`로 바꿨다 | 종이 바탕에서 `muted`가 거의 보이지 않았다 |
| `apps/web/tsconfig.json` | `exactOptionalPropertyTypes: false` | 레지스트리 코드는 이 옵션을 가정하지 않고 쓰였다. 우리 코드의 엄격함은 나머지 옵션이 지킨다 |

받지 않은 것: `toast`(shadcn의 것은 카드를 겹쳐 쌓는 모양이어서 `toast.tsx`를 우리 것으로 두었다 — `shadcn add toast -o`가 덮어쓰지 않게 주의한다), `sheet`(쓰는 곳이 없어 지웠다). `drawer.tsx`와 `calendar.tsx`는 받은 그대로이고 모양은 `bottom-sheet.tsx`와 `date-picker.tsx`가 입힌다. 포매터와 `cn` import(`"cn"` 패키지) 말고 다른 줄을 고친 곳은 없다.

## 받은 파일을 덮는 곳

shadcn 파일은 고치지 않고 부르는 쪽이 `className`으로 덮는다(`cn`의 tailwind-merge가 뒤쪽을 이긴다). 같은 덮어쓰기는 제품 부품에 한 번만 적는다.

| 기본값 | 우리 값 | 어디서 |
|---|---|---|
| 입력·텍스트영역 `bg-input/30`, `rounded-4xl` | `card` 면, `rounded-md`, `input` 1px 테두리 | `text-field.tsx`의 `SURFACE`, `native-field.tsx` |
| `AlertDialog`의 `rounded-4xl`과 가로 버튼 | `rounded-lg`, 세로로 쌓은 버튼 | `confirm-dialog.tsx` |
| `Drawer`의 떠 있는 카드 모양(`rounded-4xl`, `bg-black/80`, 450ms) | 바닥 고정, 위 모서리, `bg-stage-overlay`, 200ms/150ms | `bottom-sheet.tsx` |
| `Calendar`의 날짜 숫자 `text-xs`, `opacity-70/50` | `text-body`, 불투명도 1, 꺼진 날은 보조색만 | `date-picker.tsx` |
| `Toggle`·`ToggleGroup`의 `h-9`, `hover:bg-muted`, `aria-pressed:bg-muted` | 면 없이 안쪽 표시가 선택을 말한다 | `category-picker.tsx`, `routine-form.tsx` |
| `Progress`의 트랙 `h-3` | `h-2` | `progress-line.tsx` |
| 버튼 안 아이콘 `size-4` | 아이콘 버튼은 24px, 스티커는 `size-sticker` | `icon-button.tsx`, `category-picker.tsx` |

## 직접 만든 것

shadcn에 같은 부품이 없거나 우리 모양이 달라서 만든 것만 있다.

| 이름 | 무엇 | 왜 만들었나 |
|---|---|---|
| `AppBar`, `SectionTitle` | 고정 머리줄과 묶음 이름([위](#appbar와-sectiontitle)). 머리줄은 상태 슬롯을 갖는다 | 화면마다 머리줄이 다르게 조립되고 흐름 안에서 같이 올라갔다. 하나로 모은다 |
| `Button` (`waiting-button.tsx`) | `button.tsx`의 `Button`에 기다리는 모습을 입힌 것. `shared/ui/index.ts`가 내보내는 `Button`이 이것이다 | 기다리는 버튼이 열 곳이 넘는데 모양이 활성 그대로라 다시 눌러도 되는 것처럼 보였다. shadcn 파일은 고치지 않는다 |
| `Pressable` | 모양 없는 누름 대상. 눌리는 한 줄은 Avara `item`(`Item`)이다([위](#pressable과-item)) | 같은 상태 모양을 화면마다 다시 적었다. 눌리는 줄·칸·표시의 44px과 포커스 링을 한 곳에 둔다 |
| `IconButton` | `aria-label`을 반드시 받는 `Button size="icon-touch"`. `outline`은 `pen` 테두리 | 이름 없는 아이콘 버튼을 타입으로 막는다 |
| `FullLayer` | Avara `dialog`(full) 모양의 Radix `Dialog` 위 전체 화면 모달 층([위](#층과-시트)) | 일 보기 층, 사진 뷰어, 달의 한 장이 같은 층이 필요하다. 탭 막대를 덮는다 |
| `BottomSheet` | Avara `ui-sheet` 위의 바닥 시트([위](#층과-시트)). 호출부는 `open`·`onOpenChange`·`DrawerTitle`이다 | 시트를 여러 곳에서 연다. Radix에는 끌기와 키보드가 없어서 `motion` drag와 VisualViewport로 입혔다(`vaul`은 쓰지 않는다). 높이의 50% 또는 500px/s를 넘겨 놓으면 닫힌다 |
| `ConfirmDialog` | Avara `modal`(confirmation)을 Radix `AlertDialog` 위에 올린 것: 경고 표시, 제목, 한 줄, 버튼. 동작이 하나면 `취소` 옆에, 여럿이면 세로로 쌓고 동작마다 한 줄 설명을 붙인다. 150ms로 0.96에서 커지고 100ms에 나간다(`tw-animate-css`) | `이 날만 삭제`/`전체 삭제`처럼 동작 버튼이 여러 개이고 각각 설명이 필요하다 |
| `Toasts`/`showToast` | Avara `sonner`의 모듈 저장소와 `bg-pen` 면 | shadcn의 `toast`는 카드를 겹쳐 쌓는 모양이다. 우리는 탭 막대 바로 위에 한 줄씩 뜨고 시트가 열리면 시트 위로 옮겨 간다 |
| `StatusSlot`·`StatusProvider`·`useStaleMark`(`status-slot.tsx`) | 머리줄의 상태 자리. 앱 틀(`DeviceStatus`)이 기기의 상태를 한 번 제공하고 모든 머리줄이 같은 것을 보인다. 화면은 "마지막으로 본 모습"을 `useStaleMark`로 알린다 | 상태 띠가 화면 아래에 떠서 아래 줄을 가렸고, 머리줄 아래로 옮기자 본문이 밀려 누르려던 줄이 바뀌었다(C-408을 뒤집는다). 어느 쪽도 아닌 고정 자리 |
| `Burst`(`motion/burst.tsx`) | 꿀색·초록 조각이 한 점에서 터져 300ms에 사라지는 순간 부품([motion.md](motion.md)). 조각은 스티커 밖 12px까지(`reach` 26) 퍼지고 `z-10`·`overflow-visible`이라 갇히지 않는다 | 스티커가 붙는 순간(조각 3개)과 뒤의 완료 장면(조각 12개)이 쓴다 |
| `MotionRows`(`motion/row.tsx`) | `MotionRow`들의 목록. 줄 하나가 나가면 접히고, 목록 전체가 다른 줄로 바뀌면 옛 줄 없이 바로 바뀐다 | 읽어 온 목록의 id가 기기의 것과 다르면 옛 줄 전부가 접히며 새 줄과 한 화면에 있었다(루틴 관리에서 두 벌로 보였다) |
| `form-lock.ts`(`shared/lib`) | 기다리는 버튼의 양식에서 다른 칸과 버튼을 잠근다(`inert`, 읽기 전용, `aria-disabled`, 50%) | 기다리는 동안 버튼만 옅고 글이 더 쳐지던 칸을 막는다 |
| `ErrorState` | `Alert`(`error`)에 제목, 한 문장, `다시 시도`를 고정한 것 | 읽기 오류가 여섯 곳이고 문구 구조(원인 + 다음 행동)가 같다 |
| `TextField`, `TextArea` | `htmlFor`·`aria-invalid`·`aria-describedby`로 라벨·입력·오류를 잇고 shadcn `Field`/`Label`(Radix)/`Input`/`Textarea`/`FieldError`가 배치한다. 입력 면은 Avara `input`(default)이다 | 오류 문장을 `aria-describedby`로 이어야 한다. 값은 `value`·`onValueChange(value: string)` |
| `Segmented` | Radix `RadioGroup`으로 만든 하나만 고르는 줄. 모양은 Avara `toggle-group`(segmented)의 오목한 띠이고 고른 표시는 `selected-mark` 하나가 미끄러진다 | shadcn `ToggleGroup`의 선택 모양이 제출 버튼과 같은 채움이라 한 화면에 주 동작이 둘로 보였다. 라디오 그룹이라 Tab이 한 번 들어가고 화살표가 옮기며 고른다 |
| `RoundCheck` | 둥근 체크. dark에서 `Checkbox`의 `dark:bg-input/30`이 꺼진 칸처럼 보이는 것을 덮는다 | 호출 쪽에서 덮는다. `checked`, `onCheckedChange` |
| `RoundAction` | 원 64 + 라벨 | 미룸 시트의 큰 선택지. shadcn에 없다 |
| `DayCalendar` | `widgets/day-calendar`. 달은 위아래로 이어 붙은 한 줄(오늘 앞뒤 100년)이고 창 가까운 달만 그린다. 달 이름 줄(32px) + 그 달의 주 + 아래 8px가 한 달의 높이라 스크롤 높이를 그리기 전에 안다 | 칸은 `DayCell`이라 달력 탭과 같은 내용(일정·이벤트·루틴 점·감정·사진·공휴일·비)이 보인다. `LocalDate` 문자열만 쓴다 |
| `FilePick` | `render`로 받은 요소가 트리거인 파일 고르기. 숨은 `<input type="file">`를 스스로 둔다. `accept`는 배열, 결과는 `onFilesChange(files: File[])` | 화면에 생 `<input>`을 두지 않고 비활성 트리거는 아무것도 열지 않는다 |
| `Progress`(받은 것) 사용 | `pages/backup/ui/progress-line.tsx`가 라벨과 `done/total`을 붙인다. 퍼센트 글자는 쓰지 않는다 | |
| `TimePicker`, `TimePickerSheet` | Avara `time-picker`의 칸을 `scroll-snap` 44px 줄로 고친 것. 시트가 `BottomSheet`에 담는다 | 시각을 세 칸으로 굴려 고른다. 칸이 `listbox`이고 고른 줄이 `aria-activedescendant`라 키보드와 낭독기가 같은 칸에서 고른다(D80, D99). 휠 패키지는 지웠다(TalkBack·VoiceOver 실기기는 확인하지 못했다) |
| `ExternalLink`, `PageFoot` | 바깥 주소 한 줄, 화면의 고정 막대 안 | 메모의 주소, 일정 화면의 `저장` |
| `Follow`(`shared/ui/motion`) | 목록 아래에 서는 것(한 줄 추가 칸과 그 아래 섹션)을 감싸 목록이 길어질 때 새 자리로 200ms ease-out로 옮겨 준다. `Collapse`는 `opens`·`closes`로 길이를 받는다(시간 줄, 끝 날짜 줄, 오류 줄, 메모의 주소 목록 200ms) | D40: 사용자가 일으킨 줄과 펼침은 둘레가 같은 길이로 자리를 내주고 되돌려 준다 |
| `SaveSlot` | 이미 있는 것을 여는 폼의 `저장`. 사용자가 바꾼 순간에 생기고(높이가 200ms ease-out로 열린다) 바꾼 것을 되돌리면 나간다. 폼의 간격(`gap` 속성 3·4·5로 폼의 `gap-N`을 말해 준다)은 슬롯 안쪽으로 들어가 간격과 단추가 한 길이로 열린다(`-mt-N` + `pt-N`: 아래 줄이 첫 프레임에 뛰지 않는다, `app.design.41`). 화면에 `저장`을 스크롤해 보이는 것은 열린 뒤 한 번뿐. 움직임 줄이기에서는 바로 | D40: 사용자가 일으킨 요소는 생겨도 되고 둘레가 부드럽게 자리를 내준다. 자리를 미리 비워 두던 쪽은 없앴다(`save-slot-dom.test.tsx`, `design-save-slot-browser.test.ts`) |
| `LocalWait` | 기기에서 읽는 것(초안)을 기다리는 자리. 150ms가 지나서야 스켈레톤을 그린다 | 기기는 몇 ms 만에 답한다. 스켈레톤이 떴다 사라지면 화면을 열 때마다 깜박였다 |
| `WaitMark`, 부트 회전 표시 | 서버나 앱 코드를 기다리는 창 가운데의 이름 없는 회전 표시. `index.html`의 것은 앱 코드가 오기 전에, `WaitMark`는 앱을 열 때의 틀 위에 선다. 둘 다 800ms 뒤 200ms로 들어오고, 한 번 보이면 300ms 머물고 150ms로 나가며, 앱의 것이 부트의 것을 같은 자리에서 이어받는다(D143) | 서버 답은 수백 ms가 걸려 800ms 안의 기다림은 빈 본문으로 충분하다. 기기 읽기(`LocalWait`, 150ms)와 기다리는 상대가 달라 문턱이 다르다 |
| `DraftNote` | 복원된 초안의 말과 `되돌리기`. `DraftNote`는 **첫 칸 이름표 줄의 오른쪽 끝**(`TextField`의 `note`; 14px 높이, 버튼의 44px는 둘레와 겹친다)이라 있든 없든 줄 높이가 그대로고 모든 양식의 첫 칸이 81px에서 시작한다(`app.design.35`). | 77px에 보이지 않는 한 줄을 비워 두어 루틴 추가·접근 키 만들기는 105px, 제안 보내기는 109px에서 시작했다(C-421) |
| `art/*` | 스티커, 점선 자리, 펜 화살표, 도토리 SVG, 아이콘 | 제품 그림이다. 표준 부품이 없다 |
| `motion/*` | `motion`으로 만든 스티커 붙기, 화살표 그리기, 줄·접기, 시트 높이 | [motion.md](motion.md) |
| `FieldFoot` | 한 줄·일기 칸 아래 한 줄(`아직 올리지 못했어요`, `반영하지 못했어요`, `저장했어요`, 글자 수) | 기기의 outbox 상태에서 정한다 |
| `StartButton` | 연결이 없을 때 꺼지고 이유를 옆에 글로 말하는 시작 버튼(내보내기·가져오기) | 꺼진 버튼은 이유를 옆에 말한다는 규칙을 한 곳에 둔다 |
| `IssuedView`(`pages/tokens`) | 만든 접근 키의 값을 `tile` 면의 `select-all` 글자로 보이고 `CopyButton`을 두며 복사하지 않고 떠나면 한 번 묻는다 | 값은 한 번만 보이고 페이지 state에만 있다. 복사가 막혀도 값을 눌러 선택해 직접 복사할 수 있어야 한다 |
| `useSingleFlight`(`shared/lib`) | 이름마다 한 번에 한 번만 도는 눌림. 돌고 있는 이름의 두 번째 눌림은 놓는다 | `pending`은 눌린 뒤에 그려진다. 그 프레임 전에 두 번째 눌림이 오면 화면 상태만으로는 막지 못한다 |
| `shared/lib/zip.ts`, `shared/lib/save-file.ts` | `fflate`의 무압축 zip으로 사진을 묶고 읽는다, Blob → object URL → 내려받기 | JPEG는 이미 압축돼 있다. File System Access API는 iOS Safari에 없다 |
| `settling.ts`, `watched.ts`(`shared/outbox`) | 서버가 받은 쓰기를 `appliedAt`과 함께 쥐고, 읽기마다 자기보다 새 쓰기만 그 위에 그린다 | 서버 반영, 다시 읽기, 취소된 읽기가 쓴 줄을 되돌렸다 다시 그리던 것을 없앤다 |

같은 일을 하는 부품은 하나다(avara-redesign 단계 4). 쓰는 곳이 없어진 `input-group`, `separator`, `native-select`, `native-field`, `Field`의 `FieldLegend`·`FieldGroup`·`FieldContent`·`FieldTitle`·`FieldDescription`·`FieldSeparator`, `DraftLine`, 토큰 `shadow-press`·`press-edge`·`ease-sheet`·`radius-3xl`, 클래스 `pb-safe`·`scrollbar-none`을 지웠다. 화면이 손으로 그리던 줄 묶음(`divide-y` 테두리 목록)과 여는 중의 `bg-muted` 덩어리는 `Card`·`Item`과 `Skeleton`이 되었다.

## 검사 규칙

| 규칙 | 어디서 | 막는 것 |
|---|---|---|
| `headless-base` | `.dependency-cruiser.cjs` | 앱과 package 소스의 React Aria 계열, `@internationalized/*`, Base UI import. Radix는 `shared/ui`에서만 쓴다. 웹 소스에서 별도 날짜·휠 피커를 쓰지 않는다 |
| `vivid-cli-only`, `no-vivid-css-import` | dependency-cruiser, `rules-style.ts` | 웹 소스의 vivid 패키지 import와 앱 CSS의 vivid `@import`. 공개 CLI 설치는 허용 |
| `one-animation-library` | `.dependency-cruiser.cjs` | `gsap`과 `@gsap/*`는 어디서든(D97). 애니메이션 라이브러리는 `motion` 하나다 |
| `interaction-via-shared-ui` | `tools/arch-check/rules-web.ts` | 화면의 생 `<button>`, `<input>`, `<select>`, `<textarea>`, `<a>`와 소문자 DOM 요소(`<div onClick>`)의 `onClick`. 부품의 `onClick`은 허용 |
| `max-component-size` | `rules-web.ts` | `ui/*.tsx` 400줄 초과 |
| `no-raw-korean`, `copy-denylist` | `rules-web.ts` | 코드의 한글, 금지어(연체, 실패, 놓쳤, 깨졌) |
| `token-parity`, `token-contrast`, `token-scale`, `no-raw-color` | `rules-tokens.ts` | [tokens.md](tokens.md)의 "검사" |
| `no-primitive-color` | `rules-style.ts` | `shared/ui`와 화면의 팔레트 단계와 Tailwind 색 이름 |
| `radius-roles` | `rules-style.ts` | 화면의 `rounded-*`가 `none`·`full`·역할 넷 밖일 때 |
| 대비 쌍 | `token-contrast` | 두 테마의 글자 쌍 4.5:1, 표시 쌍 3:1([tokens.md](tokens.md)의 "대비") |

`bun run check:seeded`가 일부러 어긴 입력(`headless-base` 일곱, `one-animation-library`, `token-*`, `no-primitive-color`, `radius-roles`, `interaction-via-shared-ui`의 `<div onClick>`)을 써서 각 규칙이 실제로 실패하는지 본다. 화면의 기울임은 장식으로 쓸 수 있어 막는 검사가 없다(D93).

흐름 F1–F6의 시나리오는 `.canon/specs/kind=feature/area=app/design.feature`(`app.design.01`–`13`)다. 개편(avara-redesign)의 단계 0이 더한 확인은 `app.design.55`–`59`다(`tools/test/design-base.test.ts`, `tools/test/ui-add.test.ts`). 디자인 리뷰 2라운드(`2-critic.json`, C-417~C-423)가 더한 확인은 `app.design.31`–`38`이다(`calendar-status-feedback-dom.test.tsx`, `save-slot-dom.test.tsx`; 성장 묶음 이름 C-424는 시각 값이라 D41로 미뤘다). 디자인 리뷰 1라운드(비공개 자료의 `1-judge.json`, `1-critic.json`)가 더한 확인은 `app.design.14`–`28`이다(`routines-once-dom.test.tsx`, `screen-controls-dom.test.tsx`). 상태 슬롯은 `app.design.29`(밀림 0: `design-appbar-browser.test.ts`, 실제 Chrome)와 `30`(상세·접근성: `status-slot-dom.test.tsx`)이다. 테스트가 그 id로 시작하는 이름을 가진다.

| 흐름 | 테스트 |
|---|---|
| F1 앱 바 | `apps/web/test/design-screens-dom.test.tsx`(모든 화면의 머리줄), `design-appbar-browser.test.ts`(실제 Chrome에서 끝까지 스크롤) |
| F2 기다리는 버튼 | `design-pending-dom.test.tsx`, `pending-button-dom.test.tsx`, `screen-controls-dom.test.tsx`(`app.design.22`: 다섯 양식의 잠금) |
| F3 눈을 끄는 세기 | `design-screens-dom.test.tsx`(모든 화면의 채운 초록), `screen-controls-dom.test.tsx`(`app.design.18`, `19`, `23`: 도토리·초록 글자·붉은 글자) |
| F4 모양과 색 | `tools/test/design-shape-color.test.ts`, `screen-controls-dom.test.tsx`(`app.design.16`, `20`, `21`: 상태 슬롯의 역할색, 탭의 선택 면, 요일과 공휴일) |
| F5 두 테마 | `tools/test/design-themes.test.ts`, `tools/test/tokens.test.ts`, `design-targets-dom.test.tsx`(누를 곳 44px, 디자인 리뷰 1라운드의 요일 칩·`오늘`) |
| F6 기반 교체 | `tools/test/design-base.test.ts`, `design-base-dom.test.tsx` |

## 동작이 바뀐 점

기반을 React Aria에서 Base UI로, 다시 Radix로 바꾸면서 모양이 아니라 동작이 달라진 곳이다.

- **`ConfirmDialog`**: 바깥을 눌러도 닫히지 않는다(묻는 창은 답한다). 취소 버튼과 Esc로 닫는다. 열릴 때 포커스는 위험한 버튼이 아니라 패널로 간다.
- **토스트**: 위치(탭 막대 위, 시트가 열리면 시트 위), 6초(되돌리기)·5초, 둘까지는 그대로다. 달라진 것: 사라질 때 남은 토스트가 미끄러져 내려오는 움직임이 없다(바로 내려앉는다). 세 번째가 오면 가장 오래된 것이 숨고 숨은 동안에도 타이머가 흐른다. 손가락·포인터·포커스가 영역에 있는 동안 타이머가 선다. 밀어서 닫기는 없다. 영역은 `aria-live`라 모달이 열려도 낭독기에서 숨지 않는다. F6으로 토스트 영역에 들어간다. 요소는 `role="status"`다(`dialog`가 아니다).
- **버튼 `pending`**: 네이티브 `disabled`가 아니라 `aria-disabled`로 포커스를 지키고 클릭(그래서 양식 제출도)을 취소한다.
- **날짜 고르기**: 달력 탭의 달력과 같은 `DayCalendar`다. 못 고르는 날(`min`, `max`)은 흐리고 눌리지 않고, 정하지 않으면 지난 날도 고른다. 오늘은 초록 면, 고른 날은 `selected-mark`이고 오늘이 고른 날이면 고른 모양 하나만 그린다.
- **시트**: `data-react-aria-top-layer` 우회가 없어졌다. 시트 이름은 `DrawerTitle`이 `aria-labelledby`로 이어 준다. 포털에는 `data-top-layer`가 있다.
- **층**: 일 보기 층의 뒤는 `inert`가 아니라 Radix 모달이 `aria-hidden`으로 숨긴다. 탭 막대를 덮는 일은 `z-35`가 맡는다. 처음부터 열려 그려진 층(새로고침, 돌아오기)에는 들어오는 움직임이 없다.
- **`PageShell`**: 시트·토스트 포털을 inert로 만들지 않는 표시가 `data-top-layer`다.
- **감정 얼굴**: `ChoiceGroup`·`Choice`(Radix 라디오 그룹)다. 선택은 부모가 쥐고, 고른 얼굴을 다시 누르면 해제한다(라디오는 값이 바뀌지 않으므로 그 누름은 `onClick`이 받는다).
- **`Segmented`**: 라디오 그룹이라 Tab이 한 번 들어가고 화살표가 옮기며 고른다.
- **`Progress`**: 막대는 값 그대로이고 움직이지 않는다(D83). 총합이 0이면 가득 찬 막대다.
- **`FilePick`**: `onFilesChange(files: File[])`이고 고르지 않으면 불리지 않는다.

[INFERENCE] `hover:`는 hover가 되는 포인터에서만 켜진다. iOS Safari의 `:active`가 `<button>`에서 켜지는지는 기기에서 확인하지 못했다.

## 알려진 남은 것

- **갤러리가 누름과 포커스를 클래스로 흉내 낸다.** 누름·포커스 칸에는 부품 자신의 클래스를 입혀 그렸으므로, 부품이 그 클래스를 바꾸면 갤러리는 따라가지만 실제 상태가 그렇게 나오는지는 보이지 않는다. 갤러리는 개발 서버에만 있다.
- **앱 바 오른쪽 동작 둘까지**는 검사하지 않는다.
- **채운 초록 하나 규칙**은 코드가 아니라 테스트가 화면을 열어 센다(`app.design.06`). 화면이 늘면 `apps/web/test/support/design-screens.tsx`의 목록에 더해야 센다. 검사는 `variant="default"`가 아닌 클래스 `bg-primary`를 가진 버튼·링크를 센다.
- **누르는 곳 44px**도 같다. `Button`을 크기 없이 쓰면 36px이고, 테스트가 화면의 누를 곳에 쓴 높이 클래스를 읽는다(jsdom에는 레이아웃이 없어 실제 높이를 재지 못한다).
- **F1의 스크롤**은 실제 Chrome으로 `AppBar`·`PageShell`·`AppFrame`과 앱의 스타일시트를 만든 작은 페이지에서 본다. 화면 하나하나가 머리줄을 감싸는 래퍼를 실제 스크롤로 보지는 않는다. 화면마다는 클래스를 읽는다(`app.design.01`).
- **`shared/ui`의 만든 부품이 shadcn의 모서리 눈금**(`rounded-md` 12.8px, `rounded-lg` 16px, `rounded-t-2xl`, `rounded-4xl`)을 쓰는 곳이 있다. `radius-roles`는 화면 코드만 본다. 역할 값(12px, 16px, 28px)과 비슷하지만 같지 않다.
- **붉은 글자(`destructive-text`)는 위험한 동작이 하나뿐인 화면에만 있다**(일정 상세의 `삭제`). 목록의 줄마다 있는 `폐기`, 초대 `취소`, 거절된 기록의 `지우기`는 `ghost`다.
- **양식의 잠금은 `Button pending`이 건다**(`lib/form-lock.ts`). 잠기는 것은 그 버튼의 `<form>`(또는 `data-form-scope`) 안에 이미 있는 칸과 버튼이다. 기다리는 동안 새로 그려지는 칸은 잠기지 않는다. 일정 추가·루틴 추가·접근 키 만들기·제안 보내기·가져오기에서 걸린다. 일정·루틴 추가의 버튼은 기기가 쓰기를 받는 동안(대개 몇 ms)만 기다리므로 잠김도 그만큼이다.
- 공휴일의 이름 표시와 주 보기, `holiday`·`saturday`가 읽는 공휴일 데이터의 다른 쓰임은 이 브랜치 밖이다(별도 change). 이 브랜치는 요일 글자와 날짜 숫자, 공휴일 칸의 읽는 이름(`holiday`)까지만 한다.
- 3.4–3.9(공휴일, 시간 격자, 피커, 반복 규칙, 축하)는 이 브랜치의 범위가 아니다. 화면이 쓰기 전까지 만들지 않는다.

## 할 일 탭의 묶음 (`pages/someday`)

- **묶음**(`TileGroup`): 이름 한 줄, 그 아래 타일이 4px(`seam`) 틈으로 붙는다. 묶음끼리는 24px(`group`)이다. 첫 타일의 위쪽과 끝 타일의 아래쪽 모서리가 22px(`group`)이고 틈 쪽은 8px(`chip`)이다. 타일 하나하나는 `li`이고 모서리 클래스(`TILE`)를 직접 쓴다. 묶음은 이벤트(종류가 이벤트인 것만, 버터 카드), 언젠가(회색 타일 줄, 흰 알약 `날짜에 놓기`, 맨 끝의 적는 줄), 루틴(회색 줄) 순이다. 초록은 적는 줄의 `+`에만 있고, 적는 칸은 테두리 없이 타일의 잉크 선 하나로 포커스를 보인다(`InlineField`).
- **읽지 못한 묶음**은 묶음 안의 타일 하나(한 줄과 `다시 불러오기`)로 말하고 다른 묶음은 그대로다. 읽는 중에는 타일 자리가 비어 있다.
- **두 단**: 왼쪽 단이 이벤트, 언젠가, 루틴이고 오른쪽 단은 날짜에 놓는 자리(작은 달과 하루의 시간 축, `PlacePane`)다(`Columns`). 누른 항목의 페이지가 열리면 오른쪽 단은 그 페이지가 된다. 할 일 화면, 루틴 설정, 루틴 추가는 오른쪽 단에 열리고(`PageShell placement="side"`) 600px 아래에서는 화면 전체다. `일정 적기`와 `이벤트 적기`는 가운데 대화상자(600px 아래에서는 화면 전체)다.
- **`DayCalendar selected`**: 고른 날을 고른 것으로 그린다(고른 뒤에도 달력이 남는 `일정 적기`).
- **토스트 `timeout`**: 기본 길이가 아닐 때만 준다(`오늘 한 일로 남겼어요.`는 4초).


## 캘린더의 줄 수 (D58)

달력은 그 달이 가진 주만큼 줄을 그린다(넷, 다섯 또는 여섯: 일 년에 네 주인 달은 드물다). 달 아래에 빈 줄을 그려 넣지 않는다. 줄은 머리와 탭 막대 사이의 높이를 나눠 가지므로 달력의 높이는 달마다 같고 다섯 주인 달의 칸이 여섯 주인 달의 칸보다 크다. `다가오는 날`은 첫 화면 밖이다: 달력 상자는 창에서 머리와 탭 막대의 자리를 뺀 높이이고 `다가오는 날`은 그 바로 밑(탭 막대가 끝나는 자리)에서 시작해, 스크롤하기 전에는 탭 막대 뒤로 한 줄도 비치지 않고 끝까지 밀면 막대 위에 온전히 선다.

## 하루 위에 열린 페이지

`PageShell`이 열려 있는 동안 뒤의 화면(하루)은 `inert`이고, `main`을 담은 형제는 `aria-hidden="true"`도 가진다: 창의 `main`은 열린 페이지의 것 하나다. 닫으면 둘 다 풀리고 하루는 같은 요소다(`app.day.23`, `app.day.33`).

## 고른 것의 모양 하나

무엇을 고른 것이든(날, 요일, 종류, 색, 동네, 감정 얼굴, 고르는 칸, 할 일과 루틴의 타일) 모양은 하나다: 카드 면과 가장자리 안쪽의 2px 잉크 선(`selected-outline`). `selected-mark`(`app/styles/index.css`의 `@utility`)가 그것이고 `aria-pressed:`, `data-selected:`, `group-data-pressed/…:`와 함께 쓴다. 초록은 한 것과 주 동작의 것이라 고름에 쓰지 않는다. 달력의 고른 날, 루틴의 요일, 일정과 루틴의 종류와 색, 동네 목록의 고른 줄이 이것이다(C-612).

## 달력의 칸 (C-611, C-613)

칸은 선이 아니라 3px 틈을 둔 `tile` 면의 타일이고 모서리는 `control` 12px이다(D60). 칸 안의 제목 띠는 `card` 면에 `chip` 8px다. 칸의 높이는 96px 밑으로 줄이지 않고, 창이 모자라면 달력이 스크롤된다. 오늘은 주간 띠와 같은 초록 면의 숫자 하나다(고리 아님). 칸은 자기 높이를 받아서(`MonthTiles`가 `renderDay(date, height)`로 준다) 날짜 줄, 루틴 점 줄, 미룸 화살표 줄을 뺀 나머지에 두 개씩 한 줄로 자리를 그리고, 다 들어가지 않으면 마지막 자리를 `+N`에 내준다(`placesThatFit`). 자리와 개수가 겹치거나 칸 밖으로 나가지 않는다.

## 두 단은 840px부터 (D59, 할 일 탭)

달력과 할 일 탭은 두 단을 840px(expanded)부터 쓴다(`Columns`의 `from="expanded"`). 600~839px에서는 한 단이고 열린 것은 화면 전체다(탭 막대도 그때는 열린 것 위에서 빠진다). 하루 탭의 곁단(일정 상세)은 600px부터다. 할 일 탭의 놓기 칸 손잡이도 840px부터 보인다. 할 일 탭에서 초록은 적는 칸의 `+`뿐이다: 루틴 추가, 날짜에 놓기, 놓는 달의 이름은 잉크색이다.

## 둘째 비평의 작은 결 (C-624~637)

- 끝낸 일정의 스티커는 종류와 상관없이 초록 하나다(`DONE_STICKER`): 시간 없는 줄, 달력 칸, 블록, 회고, 사진첩. 종류의 색은 고르는 곳과 블록의 면에만 있다.
- 날짜를 고르는 달은 셋이 한 모양이다: 고른 날은 둥근 `selected-mark`(card 면에 잉크 2px), 오늘은 초록 면. 날짜에 놓기의 달도 그렇다.
- 도토리색 알약은 어느 단추에도 없다(`더 해냄`은 하루 보기에서 없어졌다, D68). 저녁의 `적기`는 `card` 면의 알약(`outline`)이다. `일정 적기`의 `시간 없이 이 날에`는 알약이 아니라 아래 막대(`PageFoot`)의 주 단추다(D90).
- Switch가 든 줄은 이름표가 줄 전체에 펼쳐져(`after:absolute after:inset-0`) 어디를 눌러도 바뀌고, 전환 단추는 그 위에 있다.
- 칸 안쪽이 44px보다 좁으면(840px의 달력 단) 감정 얼굴은 날짜 숫자 아래 줄에 그리고 루틴 점은 더 겹친다. 컨테이너 쿼리는 칸의 안쪽 폭을 잰다.
- 타일에 적는 줄(`InlineField`)은 자기 테두리와 고리가 없고 타일 안쪽 12px에서 끝나며, 눌리면 타일의 잉크 선 하나만 생긴다.
- 날짜 줄의 요약은 날짜의 왼쪽에, 공휴일 이름은 같은 줄의 오른쪽 끝에 있어 나중에 읽혀도 서로 밀지 않는다(D40). 루틴은 있는데 그날 하는 것이 없는 날은 루틴 줄이 아예 없다(D68: 하루 보기에는 `더 해냄`이 없다).
- 회고의 머리는 날짜 옆에 `1/4`처럼 단계를 말한다. 날짜는 사용자의 짧은 표기(`11/30`)이고 단계의 이름과 번호는 한 덩어리라 번호만 다음 줄로 떨어지지 않는다. 폰(384px)에서 머리는 한 줄이고 읽는 이는 요일까지 든 날짜를 듣는다. 회고는 어느 폭에서나 Esc로 `×`처럼 닫히고 연 단추로 초점이 돌아간다. 놓기 단은 든 것이 없을 때 맨 위 한 줄로 무엇을 기다리는지 말하고, 놓기 화면의 머리는 `닫기`다.

## 종류의 동그라미 (D71)

일정·할 일·이벤트의 동그라미는 `KindCircle`(`entities/plan-item`) 하나다. 처음부터 그 종류의 옅은 면(`--kind-*-soft`)에 종류의 그림(할 일 빈 네모, 약속 시계, 이벤트 별, 중요일정 느낌표, 고정일정 핀)이 잉크색으로 있고, 가장자리에 종류색(`--kind-*-mark`) 안쪽 링이 있어 같은 종류의 면 위(하루 블록)에서도 동그라미가 읽힌다. 해내면 그 위 우하단에 초록 스티커(`DONE_STICKER`)가 붙고 종류의 그림은 남는다. 20px 밑(달력 칸의 표식)은 그림 없이 면과 링만이다. 누름 영역은 부르는 쪽의 44px이다. 하루 블록, 시간 없는 줄, 일정 화면 머리, 할 일 탭 줄, 오른쪽 단 목록, 일정 화면의 할 일 줄이 쓴다. 위의 "끝낸 일정의 스티커는 종류와 상관없이 초록 하나"는 스티커에 대한 것으로 그대로이고, 종류는 이제 동그라미 면에 있다. 다크 대비는 `kind-dark-contrast`가 잰다.

## 달력 하나로 (D63, D72)

- 달력 탭과 날짜를 고르는 모든 곳(이벤트 적기, 일정 적기, 날짜에 놓기, 미루기, 일정 화면의 날짜, 쉬기의 끝 날짜)과 루틴 폼의 달이 `DayCalendar` 하나다. 날을 고르는 곳도 그날 적어 둔 것(일정·이벤트·루틴·공휴일·비)을 칸에서 보면서 고른다: 데이터 없는 달력 피커는 없다.
- 달은 위아래로 이어 붙고, 좌우로 56px 넘게(세로보다 크게) 쓸면 한 달씩 넘어간다. 머리의 달 이름은 창에 가장 많이 보이는 달이고, `?m=`은 그 달을 따라 200ms 멈춘 뒤 바뀐다(replace). 달 이름 줄과 요일 줄이 있고, 이웃 달의 날은 그리지 않는다. 머리에 창의 달 이름이 있어서, 한 달로 옮겨 가면(열 때, `‹ ›`, `오늘`, 좌우 쓸기) 그 달의 이름 줄은 창 위로 넘어가고 첫 주가 요일 줄 바로 아래에 선다. 달 이름 줄은 스크롤로 다음 달이 들어오는 자리에서만 보인다(달 이름은 한 번만 보이고, 첫 주 위에 빈 띠가 없다: D122).
- 달력 탭은 칸이 5주 달이 창에 꽉 차는 높이(96px 아래로 줄지 않음)로 고정이고 4주 달은 짧고 6주 달은 길다. 고르는 곳은 칸 72px, 창 412px(5주가 한눈에, 이웃 달이 아래에 비친다). 칸은 높이에 드는 표시만 그린다: 숫자(좁은 칸이면 그 아래 감정 얼굴)와 그 달의 띠 줄이 먼저이고, 일정 자리 한 줄이 들지 않으면 자리를 그리지 않고 칸의 이름이 말한다.
- 모드: `day`(탭이 곧 선택), `range`(첫 누름 = 시작, 뒤의 날 = 끝, 앞의 날 = 새 시작, 정해진 뒤 = 새 시작; 시작·끝은 `selected-mark`, 사이는 card 면), `look`(눌리지 않음; 루틴 폼이 루틴의 날에 `overlay`로 링을 얹는다).
- `min`/`max`를 주지 않으면 지난 날도 앞날도 고른다. 키보드는 Tab 정지가 하나(고른 날, 없으면 오늘), 방향키가 날과 주, PageUp·PageDown이 달, Home·End가 주의 처음과 끝이다.
- `다가오는 날`은 머리의 글자 단추(가장 가까운 것의 `D-n`이 작게 붙는다)가 여는 시트다. 달력이 창 높이 전체를 스크롤하므로 달력 아래에는 더 이을 자리가 없다.
- 루틴 폼(feature)은 달력을 모르고 `renderMonth` 자리만 받는다. 페이지가 `RoutineMonth`를 꽂는다.

## 이벤트 적기와 할 일 탭의 줄 (event-write, D64·D66·D69·D70)

- **이름을 적는 양식의 한 규칙**(`MissingLine`): 이벤트 적기, 루틴 추가·고치기, 일정 화면의 `저장`은 이름(루틴은 요일도)이 비면 단추가 옅고 눌리지 않으며, 단추 바로 위 20px 한 줄이 빠진 것을 말한다. 그 줄은 자리를 지키고 있어 단추가 움직이지 않고, 오류색이 아닌 옅은 글자다. 눌러서 야단맞는 오류 줄은 두지 않는다.
- **적는 줄**(`AddLine`): 묶음(다가오는 날, 언젠가, 루틴)의 맨 끝 한 줄이고 비어 있어도 있다. 제목을 적고 Enter면 줄을 넘기고 칸은 비며 포커스가 남는다. 이벤트의 줄은 `이벤트 적기`를, 루틴의 줄은 `루틴 적기`를 그 이름으로 연다(루틴의 줄은 루틴 이름의 길이인 8자에서 멈춘다). 같은 일을 여는 위쪽 알약이나 묶음 머리의 단추는 두지 않는다: 끝 줄 하나다. 없다는 문장은 두지 않는다.
- **언젠가의 해낸 줄**: 동그라미는 그 자리에서 줄을 해낸 줄(종류 스티커, 줄 그은 제목)로 바꾸고, 다시 누르면 처음 줄이다. 해낸 줄에는 `날짜에 놓기`, 손잡이, 열기가 없고, 제목과 그 아래 옅은 줄(미룬 날, 메모)은 열린 줄과 같은 칸에 있어 높이가 그대로다(아래 줄이 올라오지 않는다). 토스트는 `해냈어요.`와 `되돌리기`다. 화면에 `오늘`이라는 말이 없다.
- **이벤트 묶음의 목록**: 묶음 이름은 `다가오는 날`이고 달력의 `다가오는 날`과 같은 목록(`features/upcoming-days`)이다. 묶음은 가까운 셋(`UPCOMING_ROWS`)만 타일로 보이고, 셋을 넘으면 `다가오는 날 모두 보기` 줄이 달력 머리의 단추와 같은 시트(`UpcomingSheet`)를 연다. 그래서 언젠가 묶음이 첫 화면에 든다(C-642). 공휴일(`bg-tile`, 날짜는 `holiday` 색)과 중요일정(하늘)도 있다.
- **이벤트 적기**: 제목, 반복(`Segmented`: 안 함·매년·매월·매주·매일), 시간(`Item`, 하루 종일이 처음), 달력(`DayCalendar mode="range"`: 하루, 두 번째 누른 날까지 여러 날), `적기`. 달력 바로 위에 고른 날을 글로 적는 한 줄(`12/3 수`, 여러 날이면 `12/3 수 ~ 12/5 금`)이 자리를 지키고 있다. 여러 날이면 반복과 시간은 흐려지고 눌리지 않으며(`Segmented disabled`) 그 아래에 `여러 날이면 반복과 시간은 정하지 않아요`가 접혀 들어온다. `적기`는 일정 화면의 `저장`처럼 아래 막대(`PageFoot`)에 고정이고, 제목이나 날이 비면 옅고 눌리지 않으며 그 위 한 줄(`MissingLine`)이 빠진 것을 말한다. 적은 뒤의 한 줄은 날을 말하고 `되돌리기`가 있다(반복은 통째로 되돌린다). 지난 날도 누른다.
- **일정 적기**(`/someday/write/schedule`): 제목, 달력(`DayCalendar mode="day"`, 지난 날은 흐리고 눌리지 않는다), 고른 날의 이름과 그날의 시간 줄. 한 시간을 누르면 그 시각부터 한 시간짜리 일정이 되고, 아래 막대(`PageFoot`)의 `시간 없이 이 날에`는 시간 없는 일정으로 만든다. 단추를 달력 아래 흐름에 두면 첫 화면에 보이지 않고 달력은 안쪽 스크롤이라 그 위를 쓸면 페이지가 아니라 달이 넘어가므로, 주 단추는 막대에 고정이다(D90). 이름 규칙은 이벤트 적기와 같다(D78): 제목이 비면 단추와 시간 줄이 옅고 눌리지 않으며 단추 위 한 줄(`MissingLine`)이 `제목을 적어 주세요`라고 말한다. 눌러서 야단맞는 오류 줄은 없다.

## 달력 머리와 달 옮기기 (C-638, C-639, C-641, C-648, C-650)

- 달 옮기기(`‹ ›`, `오늘`, 달 고르기, 주소 `?m=`)는 이름과 주소만이 아니라 달력을 옮긴다. 두 달 안은 부드럽게, 그보다 먼 달은 한 번에, 줄이는 설정에서는 한 번에 간다. 라우터는 주소가 바뀔 때마다 스크롤을 되돌려 놓지만(새로 고침에서는 그 주소의 옛 칸 높이로) 캘린더 탭에서는 그렇게 하지 않는다: 라우터의 공식 옵션 `scrollRestoration`에 함수(`app/scroll-restoration.ts`의 `restoresScroll`)를 주어 `/calendar`만 뺀다. 달력은 라우터의 안쪽을 건드리지 않고 주소의 달에 선다.
- 달력 머리의 `‹ ›`와 `오늘`은 `MonthSteps` 하나다. 달력 탭은 화면 머리에, 고르는 달력(일정 적기, 이벤트 적기, 날짜에 놓기, 미루기, 일정 화면의 날짜, 쉬기, 루틴 폼)은 달력 위 한 줄(달 이름, `‹ ›`)에 같은 것을 쓴다. `오늘`은 이 달이 아닌 달을 볼 때만 있고, 오늘로 가는 단추 하나다.
- 머리의 `다가오는 날`은 30일 안에서 가장 가까운 날의 거리(`오늘`, `내일`, `D-9`: 시트의 첫 줄과 같은 말, D72)를 붙여 말한다. 30일 안에 없으면 글자만 있다. 다른 해의 달 이름은 `MonthTitle`이다: 달(`7월`)은 이 해의 달과 같은 크기이고 해(`2027년`)는 그 앞의 작은 `muted-foreground` 글자로 같은 줄에 있다(D125; 달력·성장·사진첩 탭이 같다). 이름은 한 줄이고, 머리가 480px 아래이면 `다가오는 날`의 글자를 접고 거리만 남긴다(읽는 이름은 `다가오는 날, 가장 가까운 날 D-9`).

## 읽기가 가볍게 (architecture-audit arch-08·09·10·11·26·27)

- **쓰기 뒤의 읽기**: 서버가 받은 쓰기는 그 쓰기가 바꿀 수 있는 읽기만 다시 읽게 한다(`shared/sync/touched.ts`: 컬렉션별로 일정·루틴·기록·사진의 읽기). 지금 열려 있는 읽기는 바로 다시 읽고, 열려 있지 않은 읽기는 낡았다고 표시만 해 두었다가 그 화면이 열릴 때 읽는다. 스티커 하나는 쓰기 한 번과 일정 읽기 몇 번이고, 누구인지·공휴일·날씨·사진은 다시 읽지 않는다. 쓰는 순간 날리는 읽기도 그 쓰기가 건드리는 것뿐이다.
- **달력의 달**: 달 읽기(일정·반복·스티커·날의 기록·사진)는 스크롤이 160ms 멈춘 뒤에 창과 그 위아래 반 창에 있는 달만 한다(`useMonthScroll`의 `reading`). 빠르게 넘기며 지나가는 달은 읽지 않고, 읽어 둔 달은 2분 동안 새것으로 치고 30분 뒤 메모리에서 버린다. 공휴일은 달마다가 아니라 표 전체를 한 번에 읽는다(6시간).
- **하루 페이지**: 딸린 할 일은 일정마다가 아니라 같은 순간에 요청한 키를 모아 `parent $in`으로 한 번에 읽는다(`loadChildren`). 그 달의 일정은 그날을 읽지 못할 때만 읽는다.
- **기기에 담는 읽기**: 읽기 하나가 `queryCache`의 한 줄(`q:<queryHash>`)이다. 새로 들어온 읽기만 쓰고, 줄마다 읽은 때(`at`)가 더 늦은 것만 남긴다. 일정·기록·루틴·공휴일·성장·프로필·누구인지만 담고 초대·제보·날씨는 담지 않는다. 열 때는 8ms씩 나눠 되살린다. 한 줄로 담던 앱의 사본은 처음 열 때 줄로 쪼갠다.
- **달력 칸과 끌기**: `DayCell`·`MonthView`는 `memo`고 달의 보너스는 달마다 한 번 `bonusByDay`로 구한다. 끌고 있는 줄은 손가락이 움직이거나 축이 스크롤될 때만 화면에 알리고, 스크롤하는 칸은 끌기 한 번에 한 번 잰다.
- **올라가길 기다리는 사진**: 목록은 사진 파일 없이 어떤 사진인지만 담고, 타일이 자기 파일을 한 번 읽어 주소를 만든다.
