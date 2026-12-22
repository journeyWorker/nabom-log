# 구현 메모: 하루 화면 한 스크롤

brief: `.canon/changes/day-one-scroll/brief.md`. 코드 위치는 `8b570a75` 기준이고 `apps/web/src`를 뺀 경로로 적는다. 여기 적은 것은 코드를 읽어 정한 계획이며, 실행해 확인한 것은 없다.

## 1. 지금 구조

- `pages/calendar/ui/day-page.tsx`는 `DayHead`(주 머리, 설치 배너, 주 띠), `DateLine`, `DayPhotoRow`, `WeatherLines`, `EveningAsk`를 고정으로 그리고 그 아래 `data-slot="day-scroll"` 하나를 스크롤한다.
- 높이는 `day-pending.tsx`의 `DAY_FRAME`이 정한다. 600px부터는 `Columns`의 두 단이다.
- 스크롤 자리는 `model/use-day-scroll.ts`가 쥔다. `보기 날짜`를 키로 `left` 맵에 남기고, 시간표에서는 띠 끝과 `first` 시각으로 첫 자리를 계산한다.

## 2. 600~839px를 그대로 두는 것

가능하다.

- `shared/ui/columns.tsx`에는 이미 `from="two"`(기본, 600px)와 `from="expanded"`(840px)가 있다. 하루는 기본값을 쓰므로 `Columns`를 고치지 않으면 두 단이 그대로다.
- 바뀌는 것은 본문(`body`) 안이다. `shared/lib/window`의 `useWindowClass`로 배치를 셋으로 가른다.

| 배치 | 조건 | 스크롤에 드는 것 | 고정 |
| --- | --- | --- | --- |
| `phone` | `size === "compact"` | 주 띠부터 설치 배너까지 | 앱 바 |
| `wide` | `size === "expanded"`이고 `columns >= 2` | 날짜 줄부터 설치 배너까지 | 앱 바, 주 띠 |
| `asIs` | 나머지(600~839px, 낮은 창) | 지금처럼 목록이나 띠와 축 | 지금 그대로 |

- 사진 실패 줄의 자리(`day-page.tsx` 348행의 `setPhotoNotice` 상자)는 세 배치 모두 스크롤 상자들을 감싼 래퍼의 바깥 형제다. 그 아래에 `HeldLine`이 있다. 상자 셋 안으로 옮기지 않는다. 못 올림(`PhotoFailure`)과 못 줄임·못 읽음(`PhotoIntakeFailure`)이 같은 상자에 뜬다.
- 달력 옆의 하루(`embedded`)는 스크롤 구조가 `asIs`와 같고 내용(지금 줄, 썸네일, 장소, 흐림)만 새것이다.
- `asIs`에는 `지금` 줄, 썸네일, 장소, 흐림, 접힌 줄을 넣지 않는다. 600px의 본문 단은 264px이라 사진 줄(96+44+120)이 들어가지 않는다.
- 예외가 하나 있다. 접힌 줄의 말(`day_fold_left`)은 문구 키가 하나라 `asIs`에서도 새 말이 된다.
- 비용은 `asIs` 분기가 남는 것이다. 600~839px의 한 단이 정해지면 `asIs`는 `phone`이나 `wide`에 합친다.

### 접고 펼 때 같은 요소

`app.layout.17`은 접고 펼쳐도 하루가 같은 요소일 것을 요구한다. 배치마다 `DateLine`과 `DayPhotoRow`를 다른 부모에 두면 다시 마운트되고, 줄이는 중인 사진의 표시와 입력 중인 상태를 잃는다.

- DOM은 한 모양으로 둔다. 바깥(주 띠부터), 가운데(날짜 줄부터), 안(본문)의 상자 셋을 늘 두고 배치에 따라 하나만 `overflow-y-auto`로 한다.
- `data-slot="day-scroll"`, `ref`, `onScroll`, 손짓 핸들러, `layoutScroll`은 그때 스크롤하는 상자에 붙는다.
- 배치가 바뀌면 `scrollTop`이 옮겨 가지 않는다. 바뀌기 전에 위에 보이던 첫 항목(`data-key`나 `data-slot`)을 적어 두고 새 상자에서 같은 자리에 맞춘다.

## 3. 스크롤하는 곳이 하나가 될 때 깨지는 것

| 곳 | 깨지는 까닭 | 고칠 것 |
| --- | --- | --- |
| 시간표의 첫 자리 | `endOfBand`와 첫 자리 계산이 `offsetTop`을 쓴다. 기준이 `Fade`의 `relative` 상자라서, 그 앞에 머리 부분이 들어오면 그 높이만큼 어긋난다 | `getBoundingClientRect`와 `scrollTop`으로 스크롤 상자 안의 위치를 잰다 |
| 날 바꾸기 | `left`에 남은 자리가 주 띠로 다시 연 날에도 돌아온다. 새 흐름은 맨 위다 | `left`를 `shared/lib`로 옮기고 새로 여는 길에서 지운다: `use-day-turn`의 `goTo`, `calendar-page`의 날 누름, 다른 화면의 날짜 링크(`moment-card`, `entry-detail`, `rejected-page`, `rest-page`, `todo-page`, `month-cards`), `use-tabs`의 켜진 탭 다시 누르기 |
| 켜진 `하루` 탭 다시 누르기 | `use-tabs`의 `press`는 주소가 `/day`면 `window.scrollY`만 본다. 하루는 안쪽 상자가 스크롤되어 맨 위로 가지 않는다 | `widgets`는 `pages`를 가져올 수 없으므로 `shared/lib`의 스크롤 자리 모듈에 맨 위 알림을 두고 하루가 받는다. 다른 날이면 그날 자리를 지우고 `/day`로 간다 |
| 스크롤 복원 | 일정과 돌아보기는 `_app.day` 아래라 하루가 마운트된 채다. 다른 탭에서는 다시 마운트된다 | 지금의 `ResizeObserver` 복원과 `left` 복원을 그대로 쓴다. 저장하는 값에 시간표의 접힌 줄을 펼쳤는지(`fold`)를 함께 둔다. 다른 탭에서 돌아와도 접힘이 처음 값으로 돌아가지 않는다. 라우터의 `scrollRestoration`이 안쪽 상자도 되돌리는지 확인한다 |
| 날이 읽히기 전 | `visible`이 아니면 `day-scroll` 전체가 `invisible`이다. 머리 부분이 그 안에 들면 주 띠를 누를 때 깜빡인다 | 목록은 본문만 숨기고, 시간표는 앱 바 아래를 모두 숨긴다. `DayPending`도 보기 설정이 시간표면 앱 바만 그린다 |
| 저녁의 한 줄 | 떠 있는 카드는 `absolute bottom-2`다. 스크롤 상자 안에 두면 내용과 함께 올라간다 | `EveningAsk`를 흐름 속의 줄과 떠 있는 카드로 나눠 카드는 상자 밖에 둔다. `useAskRoom`의 여백은 스크롤 상자에 준다 |
| 사진 실패 줄과 떠 있는 카드 | 실패 줄은 틀의 높이를 차지해 스크롤 상자를 줄이고, 저녁의 떠 있는 카드는 래퍼 안 `absolute bottom-2`다. 카드를 래퍼 밖에 두면 실패 줄을 덮는다 | 아래에서부터 탭 막대, `HeldLine`, 실패 줄, 떠 있는 카드 순서로 쌓고 서로 겹치지 않게 둔다. 실패 줄이 뜨고 사라질 때 `scrollTop`을 쓰지 않는다. 끝까지 내린 채 줄이 사라지면 브라우저가 최대 스크롤에 맞춰 당기는 것은 지금과 같다 |
| 키보드 | `DayHead`의 `Collapse`(480px 미만)와 `DayPhotoRow`의 접힘이 스크롤 안에서 일어나면 적는 줄이 밀린다. `EveningAsk`의 흐름 속 줄도 같다 | `phone`과 `wide`에서는 접지 않는다. `useFieldInView`와 `AddLine`의 스크롤이 적는 줄을 보이게 한다. iPhone Safari는 창이 줄지 않으므로 실기기에서 본다 |
| 키보드를 연 채 더한 줄 | [추론] `AddLine`은 줄이 늘면 적는 줄만 `block: "nearest"`와 `scroll-mb-tabbar`(64px, 키보드가 올라오면 탭 막대는 없다)로 끌어오고, `useFieldInView`도 포커스 칸만 보이게 하며 `use-day-scroll`은 줄이 늘 때 아무것도 하지 않아서, 목록 창이 두 줄과 여백보다 낮으면 새 줄이 창 위로 넘어간다. QA 때는 설치 배너(121px)가 떠 있었고 목록 창이 94px(y 401~495)였다. 160px보다 낮으면 새 줄이 넘어간다는 계산과 맞는다. 배너가 없는 경우는 재현해 확인한다 | `AddLine`이 바로 앞 줄과 적는 줄을 함께 창 안에 두게 하고, 키보드가 올라온 동안 아래 여백 64px를 뺀다. 384×373과 384×437에서 두 줄의 위치를 잰다. `schedule.list-order.47`의 부드러운 스크롤은 그대로다 |
| 앱 바의 선 | `AppBar`는 스크롤 상자 밖에 있어 `useScrolled`가 창을 본다 | 상자를 밖에 둔 채 `scrolled`를 속성으로 넘긴다. 안에 `sticky`로 넣으면 끌기의 가장자리 56px이 앱 바 밑에 깔린다 |
| 앱 바 제목 | 날짜 줄이 지나갔는지 알아야 한다 | 날짜 줄에 `IntersectionObserver`를 건다. 스크롤 없이 높이가 바뀌는 때에도 맞는다. 누름은 고르기 창을 열지 않으므로 `aria-haspopup`을 뺀다 |
| 순서 끌기 | 목록 위에 내용이 늘어도 `ReorderList`의 계산은 목록 기준이다. 위 가장자리 자동 스크롤로 머리 부분이 다시 들어온다 | 코드는 그대로 두고 `schedule.list-order.28`, `.30`을 긴 머리로 다시 본다 |
| 끌어다 놓기(840px 이상) | `landingAt`은 축보다 위면 `untimed`다. 날짜 줄과 사진 줄이 스크롤 안에 들면 거기 놓아도 그날에 놓인다 | 목록이나 묶음의 위 끝보다 위는 `undefined`다 |
| 끝에 놓기 | `EndGhost`는 `sticky bottom-2 z-10`이다. 흐림(`z-20`)에 가린다 | 흐림의 층을 놓기 자리 아래에 둔다 |
| 시간표의 접힘 | 머리 부분이 축 위를 덮는다. 블록 끌기의 위 가장자리와 `landingAt`이 가려진 곳을 본다 | `edgeScroll`에 접힌 줄 아래를 위 끝으로 넘기고, `landingAt`은 그 위를 뺀다. 덮인 블록에 키보드 포커스가 가면 `scroll-padding-top`으로 꺼낸다 |
| 놓기 중의 접힘 | 접힌 동안 `UntimedBand`가 없어 `EndGhost`와 시각 없는 놓기가 없다 | 손에 든 할 일이나 끌어 온 줄이 있으면 펼친다 |
| 설치 배너 | `InstallGuide`는 마운트할 때 보일지 정한다(D91). `Fade` 안에 두면 날이나 보기를 바꿀 때 다시 정한다 | `Fade` 밖, 스크롤 내용의 끝에 한 번 마운트한다. 시간표에서는 `NextDay` 뒤, `axis-runway` 앞이다 |
| `axis-runway` | 높이가 `100%` 기준이라 앞뒤에 내용이 늘면 마지막 시각이 올라오는 정도가 달라진다 | 23시가 앱 바 아래까지 올라오는지 브라우저 시험으로 잰다 |

## 4. 디자인 초안(`wip.patch`)

초안은 그림을 찍으려고 만든 것이라 통째로 붙이지 않는다.

쓸 것:

| 것 | 고쳐 쓸 점 |
| --- | --- |
| `use-day-scroll`의 `topIn`, `fold`, `{top, fold}` 저장, 보기를 눌렀을 때 머리를 두는 분기 | 날을 바꿔 다시 열 때 `saved`를 쓰는 줄은 그대로라 맨 위 규칙이 없다. 3절대로 지운다 |
| `model/plan-now.ts` | 단위 시험을 더한다. 미룬 일과 여러 날 일정은 빠지는지 확인한다. `blocks`의 시각과 `now`는 하루 시작 시각부터 센 축의 분이라야 새벽 일정이 그날의 끝이 된다(D65·D75). 시계 시각으로 다시 비교하지 않는다 |
| `DaySummaryLine`의 `brief`, `DateLine`의 `plan` | 그대로 |
| `PlanRow`의 시각 줄 장소 | 좁은 화면 모양만 쓴다. 한 줄에서 자른다 |
| `WeekHead`의 지나간 제목과 화살표, `AppBar`의 `titleOpens` | `formatWeekTitle`의 글을 잘라 만들지 않고 문구 키 `day_week_passed`를 만든다 |
| `DayPhotoRow`의 96, 썸네일, 120 배치 | 썸네일 누름을 크게 보기에 잇는다. `entities/routine/model/use-scroll-edges`를 `pages`에서 가져오지 말고 `shared/lib`로 옮긴다 |
| 아래 끝의 흐림 상자, `BandLine` 분리, 문구 `day_plan_now`, `day_plan_next`, `day_fold_left` | 흐림의 층을 낮춘다 |

쓰지 않을 것:

- `mocks/design-day.ts`와 `seed.ts`의 바꿈. 그림용 데이터다.
- 617px 한 단의 것: `Columns`의 `from="expanded"`와 `fill`, `two:` 여백들, 주 띠의 `@container` 얼굴 자리, `@min-[520px]`의 줄 끝 시각과 장소.
- 달력 칸의 것: `widgets/day-calendar`, `kind-chip`, `calendar.json`.
- 배치 셋을 가르지 않는 `day-page`의 `embedded` 분기와 `InstallGuide` 자리.
- `onScroll`로만 재는 `datePassed`.

## 5. 작업 단위

앞의 둘은 차례로, 셋째와 넷째는 함께 한다. 한 worktree에서 파일을 겹치지 않게 맡는다.

| 단위 | 파일 | 흐름 |
| --- | --- | --- |
| U1 바탕(약 12) | `messages/ko/day.json`, `model/plan-now.ts`, `shared/lib`의 스크롤 자리와 `use-scroll-edges`, `routine-strip.tsx`, 새 `model/use-day-arrangement.ts`, `use-day-turn.ts`, `calendar-page.tsx`, 날짜 링크가 있는 화면들, `use-tabs.ts` | F3 |
| U2 뼈대(약 17) | `day-page.tsx`, `day-head.tsx`, `week-head.tsx`, `use-day-scroll.ts`, `day-pending.tsx`, `evening-ask.tsx`, `app-bar.tsx`, `add-line.tsx`, `axis-point.ts`, 시험 `day-layout-browser`, `day-follow-browser`, `day-keyboard-room-browser`, `day-evening-keyboard-browser`, 새 `day-one-scroll-browser` | F1, F2, F3, F8, F9 |
| U3 시간표(약 12) | `passed-line.tsx`, `untimed-band.tsx`, `use-band-open.ts`, `use-day-placing.ts`, `drop-ghost.tsx`, `use-block-gesture.ts`, `use-day-scroll.ts`, `day-page.tsx`, 시험 `day-fold-line-dom`, `day-opens-at-band-dom`, `day-view-browser`, `day-edge-drop-browser`, `day-place-mode-browser` | F4 |
| U4 내용(약 10) | `date-line.tsx`, `day-summary.tsx`, `plan-row.tsx`, `day-photo-row.tsx`, 크게 보기 잇기, `plan-now` 시험, 썸네일과 지금 줄의 시험 | F5, F6, F7 |
| U5 문서 | `docs/design/system/components.md`의 하루 화면 줄, `decisions.json`과 생성 표(D102와 새 결정), `copy.md` | |

- `day-page.tsx`와 `use-day-scroll.ts`는 U2 다음에 U3가 맡는다.
- U4가 `day-page.tsx`에 넘길 속성(`plan`, 배치)은 U2가 미리 잇는다.
- 시험과 빌드는 샌드박스나 CI에서 돌린다.

## 6. 지금 있는 시험과 시나리오

고쳐 써야 하는 시나리오:

| id | 바뀌는 것 |
| --- | --- |
| `app.day.09` | 축 위의 한 줄은 맨 위가 아닌 묶음으로 간다. 띠는 머리 부분 아래다 |
| `app.day.22`, `.28`, `.36` | 접힌 줄의 말 |
| `app.day.32` | 날짜 줄에 `지금` 줄이 더해진다 |
| `schedule.list-order.25` | 접힌 줄의 말 |
| `schedule.list-order.35` | 시간표를 눌러 접힌 줄에서도 놓기 자리를 펼친다 |
| `schedule.list-order.45` | 600px 미만에서는 주 머리와 주 띠를 접지 않는다 |
| `schedule.day-list.08` | 내려간 상태에서도 날짜 줄이 제자리다 |
| `schedule.day-list.10` | `지금` 줄이 있으면 `미룸`과 `보너스 스티커`는 낭독에만 있다 |
| `app.tabs.35` | 주 띠를 누르려면 맨 위여야 한다 |

`day-scroll`의 위치나 높이를 재는 시험은 다시 본다: `day-add-follow-browser`, `day-add-line-read-browser`, `day-order-read-browser`, `day-reload-browser`, `list-order-browser`, `list-order-qa-browser`, `drag-edge-browser`, `keyboard-tap-browser`, `tabbar-keyboard-browser`, `photo-strip-browser`, `first-frame-browser`, `motion-day-browser`, `day-first-read-dom`, `day-side-dom`, `day-timeline-dom`, `day-band-dom`, `daystart-dom`, `layout-dom`, `row-drag-frames`, `support/day-lab`, `support/list-order`. jsdom 시험은 `matchMedia`의 폭에 따라 배치가 갈리므로 각 시험이 어느 배치를 보는지 정한다.

## 7. 시나리오 id 초안

subject `schedule`, 태그 `@flow:day-one-scroll.F*`.

| id | 흐름 | 경우 | 내용 |
| --- | --- | --- | --- |
| `schedule.day-scroll.01` | F1 | happy | 384×778에서 주 띠부터 설치 배너까지 한 스크롤 |
| `schedule.day-scroll.02` | F1 | failure | 키보드가 올라온 채 적는 줄이 보이고 머리를 접지 않는다 |
| `schedule.day-scroll.03` | F2 | happy | 지나간 날짜가 제목이 되고 누르면 맨 위 |
| `schedule.day-scroll.04` | F2 | failure | 360px에서 `오늘`이 있어도 제목은 한 줄 |
| `schedule.day-scroll.05` | F3 | happy | 날을 새로 여는 길은 정해진 자리 |
| `schedule.day-scroll.06` | F3 | happy | 일정, 돌아보기, 다른 탭에서 돌아오면 떠난 자리 |
| `schedule.day-scroll.07` | F3 | failure | 앞서 내린 날을 주 띠로 다시 열면 앞의 자리가 남지 않는다 |
| `schedule.day-scroll.08` | F4 | happy | 시간표를 누르면 날짜 줄 제자리, 접힌 줄, 축 |
| `schedule.day-scroll.09` | F4 | edge | 시각 일정이 없는 날은 접지 않는다(D87) |
| `schedule.day-scroll.10` | F4 | failure | 늦은 읽기는 지금 시각 자리로 옮기지 않는다 |
| `schedule.day-scroll.11` | F5 | happy | `지금`, `다음`, 없음 |
| `schedule.day-scroll.12` | F5 | failure | 긴 제목이 해낸 수와 공휴일 이름을 밀지 않는다 |
| `schedule.day-scroll.13` | F6 | happy | 썸네일이 보이고 누르면 그 사진이 열린다 |
| `schedule.day-scroll.14` | F6 | failure | 늦은 사진 읽기에 줄 높이가 그대로다 |
| `schedule.day-scroll.15` | F7 | happy | 시각 줄의 장소와 끝의 흐림 |
| `schedule.day-scroll.16` | F7 | failure | 흐림이 끝의 줄과 놓기 자리를 가리지 않는다 |
| `schedule.day-scroll.17` | F8 | happy | 859px과 1280px은 주 띠 고정, 배너는 본문 끝 |
| `schedule.day-scroll.18` | F8 | edge | 617px은 지금과 같다 |
| `schedule.day-scroll.19` | F8 | failure | 접고 펴도 열린 일정, 적던 글, 첫 항목이 남는다 |
| `schedule.day-scroll.20` | F9 | failure | 1.5초 늦은 읽기에 보이던 것이 움직이지 않는다 |
| `schedule.day-scroll.21` | F9 | failure | 연결이 없고 그날의 읽기가 없으면 주 띠와 오류 한 줄 |
| `schedule.day-scroll.22` | F9 | failure | 늦게 안 설치 안내는 이번에 나오지 않는다 |
| `schedule.day-scroll.23` | F1 | failure | 키보드를 연 채 일정을 더하면 적는 줄과 방금 더한 줄이 함께 키보드 위에 보인다 |
| `schedule.day-scroll.24` | F6 | failure | 올리기나 줄이기가 실패하면 탭 막대 위의 줄에서 다시 하거나 닫고, 뜨고 사라질 때 스크롤 자리가 그대로이며 떠 있는 저녁 카드와 겹치지 않는다 |
| `schedule.day-scroll.25` | F3 | edge | 켜진 `하루` 탭을 다시 누르면 다른 날은 오늘을 새로 열고 오늘은 맨 위로 간다 |
| `schedule.day-scroll.26` | F5 | edge | 새벽 일정은 하루 시작 시각부터 센 그날의 끝이라 저녁 일정보다 뒤의 `다음`이다 |

## 8. 남은 위험

- 384px의 `지금` 줄은 199px이라 긴 제목은 앞부분만 보인다.
- `오늘` 단추, `‹ ›`, 지나간 제목이 360px 한 줄에 드는지는 재지 않았다.
- 시간표의 접힘은 머리 부분을 `sticky`로 겹치는 방식이라 층(`z-index`)과 비 띠, 새 블록, 놓기 윤곽의 순서를 브라우저에서 본다.
- iPhone Safari에서 안쪽 스크롤과 키보드가 함께 움직이는 모습은 실기기로만 알 수 있다.
- 저장 안 한 고침이 있는 채 다른 일정을 누를 때 묻는 것(FJ-14)은 이 변경에 넣지 않고 별도 후속으로 한다.
