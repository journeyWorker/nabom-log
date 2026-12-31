# 컴포넌트 (ds-v2)

Source: 사용자 지적 3·5·11·12·14·15·17·21·28·33번, 현재 부품(`apps/web/src/shared/ui/`), D7·D24·D26·D32·D33.

표의 버전, 날짜, 라이선스, 크기는 2026-11-26에 npm registry, GitHub API, bundlephobia, 각 공식 문서에서 읽었다. 직접 읽지 못하고 기억으로 적은 것은 `[기억]`, 읽은 사실에서 미루어 적은 것은 `[INFERENCE]`로 표시했다. 크기는 패키지 진입점 전체를 min+gzip한 값이다. 실제 번들은 쓰는 부품만 남으므로 이보다 작다.

## 1.1 구성

부품은 세 갈래다.

| 갈래 | 뜻 | 어디에 놓이나 |
|---|---|---|
| 쓸 것 | shadcn/ui의 Base UI base에서 `shadcn add`로 받는 소스 | `shared/ui/*.tsx`. 안은 되도록 고치지 않는다 |
| 가져올 것 | npm 패키지. 한 파일에서만 import하고 우리 props로 감싼다 | `shared/ui/<이름>/`의 어댑터 한 곳 |
| 만들 것 | 표준 부품이 없거나 제품 고유인 것. 위 둘을 조립한다 | `shared/ui/`, 도메인 부품은 각 slice |

화면(pages, widgets, features, entities)은 `shared/ui`의 이름만 안다. `@base-ui/react`, `@fullcalendar/react`, `react-day-picker`, `@ncdai/react-wheel-picker`를 화면에서 import하지 않는다. 패키지를 바꿔도 화면은 그대로다.

## 1.2 쓸 것: shadcn/ui Base UI base

출처: https://ui.shadcn.com/docs/components (base 탭), registry style `base-maia`. shadcn CLI 4.23.1(2026-11-25), `@base-ui/react` 1.9.0(2026-10-09, MIT, React 17–19).

스타일은 `base-maia`다. 지금 쓰는 `aria-maia`와 같은 모양("Soft and rounded, with generous spacing")이고 버튼이 알약이라 모양 규칙([00-tokens.md](00-tokens.md) 6절)과 맞는다.

| 기각한 스타일 | 이유 |
|---|---|
| `base-luma` | 모서리는 같지만 "Soft elevation"이라 그림자가 기본이다. 우리는 평평한 면에 선으로 가른다 |
| `base-lyra`, `base-sera` | 버튼이 `rounded-none`이다. 동글동글한 캐릭터와 어긋난다 |
| `base-nova`, `base-mira`, `base-rhea` | 좁은 화면용 압축 스타일이다. 버튼 높이가 24–36px라 44px 기준에 전부 덮어써야 한다 |
| `base-vega` | 기본 shadcn 모양(`rounded-md`). 누르는 것은 알약이라는 규칙과 다르다 |

| 부품 | 쓰는 곳 | 지금과 달라지는 점 |
|---|---|---|
| `button` | 모든 버튼 | `onPress`→`onClick`, `isDisabled`→`disabled`. `pending` 변형을 더한다(아래 5절) |
| `toggle`, `toggle-group` | 조각 선택, 요일 고르기 | |
| `checkbox`, `radio-group`, `switch` | 설정, 반복 규칙 | |
| `field`, `label`, `input`, `textarea` | 입력 | shadcn `field`는 배치만 한다. 라벨과 오류 문장의 연결은 `text-field.tsx`가 Base UI `Field`로 한다. 직접 만든 RAC 연결이 없어진다 |
| `native-select` | 긴 목록(1–31일) | 유지 |
| `select`, `popover`, `dropdown-menu` | 짧은 선택, 넘침 메뉴 | |
| `dialog`, `alert-dialog` | 확인 | `motion/modal.tsx`의 React Aria 연결이 없어진다 |
| `drawer` | 바텀시트의 바탕 | 이미 Base UI다. `data-react-aria-top-layer` 우회가 없어진다 |
| `toast` | 되돌리기, 보냈어요 | RAC `UNSTABLE_Toast`를 대체한다(4.5절) |
| `calendar` | 날짜 고르기 | RAC Calendar에서 react-day-picker로 바뀐다(4.2절) |
| `tabs` | 월·주·일 보기 전환 | 새로 |
| `progress`, `skeleton`, `spinner`, `empty`, `alert`, `separator`, `collapsible`, `badge` | 상태 표시 | |

받은 뒤 다시 입히는 편집은 지금 문서(`docs/design/system/spec/01-components.md`의 "shadcn 파일에 가한 편집")의 일곱 줄이 그대로 목록이다: 44px 크기(`touch`, `icon-touch`), 채운 `destructive`, `bg-scrim`, `backdrop-blur` 제거, `skeleton` 면.

## 1.3 가져올 것

| 무엇 | 패키지 | 버전(날짜) | 라이선스 | 크기 | React 19 | 터치 | 출처 |
|---|---|---|---|---|---|---|---|
| 주간·일간 시간 격자, 종일 줄, 끌기 | `@fullcalendar/react` | 7.1.5 (2026-11-12) | MIT | 31.7KB + 플러그인 | peer `^17 \|\| ^18 \|\| ^19` | 길게 눌러 고른 뒤 끈다 | https://fullcalendar.io/docs/react |
| 위의 peer | `temporal-polyfill` | 1.0.8 (2026-11-04) | MIT | 19.5KB | 해당 없음 | | https://www.npmjs.com/package/temporal-polyfill |
| 날짜 고르기 | `react-day-picker`(shadcn `calendar`가 설치) | 10.0.2 (2026-09-30) | MIT | 19.8KB | peer `>=16.8` | 버튼 격자 | https://daypicker.dev |
| 시간 고르기 | `@ncdai/react-wheel-picker` | 1.2.3 (2026-08-23) | MIT | 4.3KB | peer `^16.8`–`^19` | 관성 스크롤 | https://react-wheel-picker.chanhdai.com |
| 반복 규칙 펼치기 | `rrule-temporal` | 2.3.0 (2026-11-18) | MIT | 51.5KB | 해당 없음 | | https://github.com/ggaabe/rrule-temporal |
| 공휴일 데이터 | `@hyunbinseo/holidays-kr` | 5.2027.2 (2026-09-11) | MIT | 0.6KB + 연도별 JSON | 해당 없음 | | https://github.com/hyunbinseo/holidays-kr |
| 움직임 | `motion`(이미 사용) | 14.14.0 (2026-11-13) | MIT | 64.3KB | peer `^18 \|\| ^19` | | https://motion.dev |

`date-fns` 4.4.0과 `@date-fns/tz` 1.5.0은 이미 catalog에 있고 react-day-picker가 같은 것을 쓴다. `@internationalized/date`는 없어진다.

## 1.4 영역별 비교와 추천

### 4.1 월간·주간·일간 캘린더

필요한 것: 시간 격자(겹치는 일정 나란히 놓기), 종일 줄, 지금 시각 선, 끌어 옮기기와 길이 바꾸기, 터치에서 스크롤과 끌기가 다투지 않기.

Base UI와 Radix에는 캘린더가 없다. Base UI 1.9.0의 부품 목록에 Calendar가 없고, "Calendar and Date Fields primitives" issue(mui/base-ui #1709)가 2026-11-03 기준 열려 있다. shadcn의 `calendar`는 날짜 고르기용이고 일정 격자가 아니다.

| 후보 | 버전(날짜) | 라이선스 | 크기 | 끌기 | 판단 |
|---|---|---|---|---|---|
| **FullCalendar** `@fullcalendar/react` | 7.1.5 (2026-11-12) | MIT(표준 플러그인) | 31.7KB + 플러그인 | 포함(`/interaction`), 터치는 길게 누르기 | **추천** |
| Schedule-X `@schedule-x/calendar` | 4.9.2 (2026-11-25) | MIT(코어) | 39.0KB | 유료(`@sx-premium/drag-and-drop`) | 기각 |
| react-big-calendar | 1.20.0 (2026-06-01) | MIT | 53.3KB, 의존 16개 | 애드온 | 기각 |
| `@ilamy/calendar` | 3.3.1 (2026-11-17) | MIT | 109.4KB, 의존 17개 | 포함(dnd-kit) | 기각. 참고용 |
| `@event-calendar/core` | 5.22.0 (2026-11-25) | MIT | Svelte 런타임 포함 | 포함 | 기각 |
| `@toast-ui/calendar` | 2.1.3 (2022-08-16) | MIT | | 포함 | 기각 |
| lramos33/big-calendar | npm 없음 (마지막 push 2026-08-11) | MIT | 소스 복사 | 포함 | 참고용 |
| `@full-ui/headless-calendar` | 7.1.5 (2026-11-12) | MIT | 설치 크기 53.7KB | 직접 구현 | 기각 |
| 직접 만들기(date-fns + CSS grid + `@dnd-kit/react` 0.5.3) | | | 33.2KB + 우리 코드 | 직접 구현 | 기각 |

FullCalendar를 고른 이유:

- 시간 격자, 종일 줄, 끌기·길이 바꾸기가 MIT 범위에 있다. 유료는 타임라인·리소스 보기뿐이고 우리는 쓰지 않는다.
- shadcn registry를 공식으로 낸다(`@fullcalendar/monarch-event-calendar` 등). 소스가 우리 repo로 복사되고 shadcn 테마 변수를 그대로 읽는다. 우리 token을 따로 맞출 필요가 없다. https://fullcalendar.io/docs/shadcn
- React 19를 받고 2026-11에도 React 19.2 수정이 나왔다. 저장소 별 20.8k, 마지막 push 2026-11-12.
- 터치에서 일정을 끌려면 먼저 길게 눌러 고른다(`eventLongPressDelay`). 세로 스크롤과 끌기가 이 지연으로 갈린다. https://fullcalendar.io/docs/touch

기각 이유:

- Schedule-X: 끌기와 길이 바꾸기가 유료 플러그인이 됐다. Preact로 그려서 React 안에 두 번째 렌더러가 생긴다.
- react-big-calendar: moment, luxon, dayjs, lodash를 모두 의존으로 끌고 온다. 마지막 배포가 2026-06이다. 터치 끌기가 약하다`[기억]`.
- `@ilamy/calendar`: Radix 패키지 10개와 dayjs를 끌고 온다. 기반을 Base UI와 date-fns로 정하는 결정과 어긋난다. README가 시간대 처리의 알려진 빈틈을 적어 두었다. 반복 규칙 편집 화면과 "이 일정만 / 이후 모두 / 전체" 흐름은 참고한다.
- `@event-calendar/core`: Svelte 런타임이 딸려 온다.
- `@toast-ui/calendar`: 마지막 배포가 2022-08이다.
- `@full-ui/headless-calendar`: FullCalendar가 만든 headless 층이지만 README가 "아직 문서화되지 않았고 일부 유료 사용자에게 베타로 준다"고 적었다. 문서가 나오면 다시 본다.
- 직접 만들기: 겹침 배치, 끌 때 자동 스크롤, 자정 넘는 일정, 터치 충돌을 손으로 짜야 한다. D26이 막으려던 수제 구현이다.

월간 격자는 직접 만든 것을 유지한다. 칸 안에 스티커 자리, 감정 얼굴, 미룸 화살표가 들어가는 제품 고유의 칸이고(D11), FullCalendar의 월 보기를 써도 칸 내용은 전부 우리가 그려야 한다. 월간에서 날짜를 옮기는 일은 미룸 시트가 맡으므로 끌기가 필요 없다. 공휴일 이름과 빨간 숫자, 보기 전환 탭은 월간 격자에 더한다.

390px 폭에서 7일 시간 격자는 한 칸이 46px다. 주간을 7일 격자로 할지, 주 띠 + 하루 격자나 3일 격자로 할지는 서비스 설계가 정한다. 어댑터는 `days: 1 | 3 | 7`을 받는다.

`ScheduleGrid`의 계약은 아래와 같다.

화면은 FullCalendar를 모른다. `shared/ui/schedule/`의 어댑터가 아래 props만 내놓는다.

```ts
interface ScheduleEntry {
  readonly id: string;
  readonly title: string;
  readonly start: string;          // "2026-11-26T14:00" 프로필 시간대의 벽시계 시각
  readonly end: string | null;     // null이면 30분 블록으로 그린다
  readonly allDay: boolean;        // true면 start·end는 날짜만
  readonly category: "todo" | "appointment" | "anniversary" | "important" | "fixed";
  readonly done: boolean;
  readonly movable: boolean;       // 반복 회차나 지난 일정처럼 못 옮기는 것은 false
}

interface ScheduleGridProps {
  readonly days: 1 | 3 | 7;
  readonly anchor: string;                       // 보이는 첫 날 "2026-11-26"
  readonly entries: ReadonlyArray<ScheduleEntry>;
  readonly holidays: ReadonlyArray<Holiday>;     // 4.4절
  readonly now: string;
  readonly onOpen: (id: string) => void;
  readonly onMove: (id: string, next: { start: string; end: string | null; allDay: boolean }) => void;
  readonly onCreateAt: (slot: { start: string; allDay: boolean }) => void;
  readonly onAnchorChange: (anchor: string) => void;
}
```

- 격자는 받은 `entries`만 그린다. 끌어 놓으면 `onMove`를 부르고 스스로 자리를 바꾸지 않는다. 낙관적 반영과 실패 시 되돌리기는 부르는 쪽(쿼리 캐시)이 한다. 그래서 깜빡임의 원인이 한 곳에 모인다(지적 1번).
- 끌기에는 누르는 대안이 있다. 블록을 누르면 `onOpen`으로 상세가 열리고 거기서 시간을 고친다(WCAG 2.5.7).
- 블록의 최소 높이는 28px이고 누름 영역은 44px까지 넓힌다. 15분짜리 일정도 누를 수 있다.
- 검사: 어댑터 테스트 하나가 겹치는 일정 셋, 종일 일정, 자정을 넘는 일정을 넣고 블록 수와 순서를 본다. 기기 확인은 Android Chrome PWA와 iOS Safari PWA에서 세로 스크롤, 길게 눌러 끌기, 고정 머리줄을 본다.
- 도입 전 확인: 위 기기 확인 셋이 통과하지 않으면 직접 만들기 안으로 바꾼다. 이 경우에도 화면 쪽 계약은 같다.

### 4.2 날짜 피커와 타임 피커

날짜는 shadcn `calendar`(react-day-picker 10.0.2)를 바텀시트 안에 둔다. 공휴일은 `modifiers`로 넘겨 빨간 숫자로 그린다. 지금의 `DatePicker`가 쓰는 `@internationalized/date` 변환이 없어지고 `date-fns`·`@date-fns/tz` 한 가지 날짜 모델만 남는다.

시간 고르기 후보:

| 후보 | 버전(날짜) | 크기 | 판단 |
|---|---|---|---|
| **`@ncdai/react-wheel-picker`를 바텀시트에** | 1.2.3 (2026-08-23), MIT | 4.3KB | **추천** |
| `<input type="time">` (shadcn 문서의 Time Picker 예시) | 브라우저 | 0 | 기각 |
| `timescape` | 0.9.1 (2026-09-17), MIT | 5.2KB | 기각 |
| `react-mobile-picker` | 1.2.0 (2025-08-03), MIT | 2.2KB | 기각 |
| React Aria `TimeField` | | | 기반 결정으로 제외 |

휠을 고른 이유: 오전/오후, 시, 분(5분 단위) 세 줄을 한 시트에 두면 두 기기에서 모양이 같고, 시작과 끝을 같은 시트에서 이어 고를 수 있다. 줄 높이를 44px로 맞출 수 있고 키보드로도 움직인다. unstyled라 우리 token을 입힌다. 저장소 별 785, 마지막 push 2026-11-26이다. shadcn registry로도 받을 수 있다`[기억]`.

기각 이유:

- `<input type="time">`: Android는 시계판, iOS는 휠로 모양이 다르고 5분 단위가 iOS 휠에 반영되지 않는다`[기억]`. 끝 시각이 시작보다 앞서지 못하게 하는 제약을 선택기 안에서 보여 줄 수 없다.
- `timescape`: 키보드로 칸을 채우는 데스크톱 입력이다. 0.x다.
- `react-mobile-picker`: 마지막 배포가 2025-08이고 키보드 조작이 없다`[기억]`.

확인할 것: 휠의 화면 낭독기 동작을 TalkBack과 VoiceOver에서 본다. 읽히지 않으면 시트에 숫자 입력 두 칸을 함께 둔다.

### 4.3 반복 규칙 편집기

저장 형식은 RFC 5545의 RRULE 문자열이다(https://www.rfc-editor.org/rfc/rfc5545#section-3.3.10). 이미 내보내기(`packages/domain/src/calendar-file.ts`)가 `RRULE:FREQ=MONTHLY;BYMONTHDAY=…`를 쓰고 있고 비공개 자료 `03-models-and-interop`이 같은 표준을 정리해 두었다. 지금 도메인은 매월 날짜 반복만 안다.

편집기가 만드는 부분집합:

| 부분 | 값 | 예 |
|---|---|---|
| `FREQ` | `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY` | |
| `INTERVAL` | 1–99 | 2주마다 |
| `BYDAY` | 요일, 순서 붙은 요일 | `MO,WE`, `2SA`(둘째 토요일), `-1FR`(마지막 금요일) |
| `BYMONTHDAY` | 1–31, -1 | 말일 |
| 끝 | 없음, `UNTIL`, `COUNT` | |

매달 둘째 토요일의 정기 일정은 `FREQ=MONTHLY;BYDAY=2SA`다. 가장 먼저 지원할 규칙이다.

펼치는 라이브러리 후보:

| 후보 | 버전(날짜) | 라이선스 | 크기 | 상태 | 판단 |
|---|---|---|---|---|---|
| **`rrule-temporal`** | 2.3.0 (2026-11-18) | MIT | 51.5KB | 활발. README가 RFC 5545 전체 준수와 RFC 7529 지원을 적었다. 날짜만 있는 규칙(`VALUE=DATE`)을 다룬다 | **추천** |
| `rrule` (rrule.js) | 2.8.1 (2023-11-10) | BSD-3-Clause | 13.5KB | npm 배포가 3년째 없다. 저장소의 최근 커밋(2026-11-23)은 CI 정비이고 열린 issue가 226개다 | 기각 |
| 직접 만들기 | | | | 지금의 `expandMonthly`를 넓힌다 | 기각 |

- rrule.js는 `Date`를 UTC인 척 다뤄 시간대에서 틀리기 쉽다`[기억]`. rrule-temporal의 README는 rrule.js 기여자의 제안으로 Temporal 위에 새로 썼다고 적었다.
- Temporal은 Chrome 144, Firefox 139, Safari 27.3, Bun 1.4부터 기본으로 있다(MDN browser-compat-data). 그보다 낮은 Safari에서는 FullCalendar가 이미 요구하는 `temporal-polyfill`을 같이 쓴다.
- 직접 만들면 순서 붙은 요일, 간격, 윤년, 없는 날짜 건너뛰기를 다시 검증해야 한다.

펼치기는 도메인의 일이다. 서버가 회차를 정하고 웹은 같은 함수를 쓴다. 도메인에 `expand(rrule, start, from, to) → Day[]` 하나를 두고 라이브러리는 그 뒤에 숨긴다. `expandMonthly`는 이 함수로 대체한다. 검사는 RFC 5545 §3.8.5.3의 예시 중 위 부분집합에 드는 것을 그대로 테스트로 옮긴다. workerd에서 Temporal이 기본으로 있는지는 확인하지 못했다. `check:workerd`가 본다.

편집 화면은 만든다. 관리되는 headless React RRULE 편집기를 찾지 못했다.

```ts
interface RecurrenceEditorProps {
  readonly start: string;                        // 첫 날. 제안 목록이 이 날에서 나온다
  readonly value: string | null;                 // RRULE 문자열. null은 반복 안 함
  readonly onChange: (rrule: string | null) => void;
}
```

- 첫 화면은 첫 날에서 뽑은 제안 목록이다: 안 함, 매일, 매주 목요일, 매월 26일, 매월 넷째 목요일, 매년 11월 26일, 직접 설정. Google Calendar의 반복 메뉴와 같은 구성이다`[기억]`.
- 직접 설정은 조각 선택(주기), 숫자 스테퍼(간격, Base UI `NumberField`), 요일 토글, 매월 방식 라디오(날짜 / 몇째 요일 / 말일), 끝(없음 / 날짜 / 횟수)이다.
- 아래에 규칙을 한 줄로 읽어 주고 다음 세 번을 보여 준다: `매월 둘째 토요일 · 12/12, 1/9, 2/13`. 문장은 우리가 쓴다. rrule-temporal의 `toText`에는 한국어가 없고(영어 등 9개 언어), 이 문장은 사용자가 읽는 문구라 `messages/ko`에서 다듬는다.

### 4.4 대한민국 공휴일

| 후보 | 버전(날짜) | 라이선스 | 키 | 임시공휴일·선거일 | 판단 |
|---|---|---|---|---|---|
| **`@hyunbinseo/holidays-kr`** | 5.2027.2 (2026-09-11) | MIT | 불필요 | 있음 | **추천** |
| 한국천문연구원 특일 정보 API (data.go.kr 15012690) | 실시간 | 제한 없음, 무료 | **필요** | 있음(관보 공포 뒤) | 보류 |
| distbe/holidays (`holidays.dist.be/{연도}.json`) | 매일 갱신 | 라이선스 표기 없음 | 불필요 | 있음 | 기각 |
| `@kyungseopk1m/holidays-kr` | 2.1.2 (2026-10-03) | MIT | 불필요 | 있음`[INFERENCE]` | 기각 |
| `date-holidays` | 3.39.2 (2026-11-14) | ISC AND CC-BY-SA-4.0 | 불필요 | 규칙 계산이라 없음`[기억]` | 기각 |
| `korean-holidays` | 1.0.0 (2026-02-05) | MIT | 불필요 | 음력 계산이라 없음`[INFERENCE]` | 기각 |
| `holidays-kr` | 1.1.5 (2023-05-31) | MIT | 필요(API를 감쌈) | | 기각 |
| Google 캘린더 공개 공휴일 ICS | | | 불필요 | 틀린 정보 보고가 있다 | 기각 |

`@hyunbinseo/holidays-kr`를 고른 이유:

- 원본이 우주항공청이 관보에 싣는 월력요항이다. 2018–2027년이 있다.
- 임시공휴일과 선거일이 들어 있다. 2025년 데이터에서 `2025-01-27 임시공휴일`, `2025-06-03 임시공휴일(대통령선거)`, `2025-10-08 대체공휴일(추석)`을 확인했다. 2027년에는 노동절과 제헌절, 그 대체공휴일까지 있다.
- 의존이 없고 연도별 JSON을 필요할 때만 불러온다. 저장소 별 515, 마지막 push 2026-09-28.

한국천문연구원 API는 **공공데이터포털 회원가입과 활용 신청으로 받는 인증키가 있어야 한다.** 키는 비밀이라 브라우저에서 부를 수 없고, Worker가 주기적으로 받아 저장하는 일을 따로 만들어야 한다. 응답은 XML이다. 지금은 쓰지 않는다. npm 데이터셋은 임시공휴일이 정해진 뒤 패키지가 갱신되고 우리가 올려 배포해야 반영된다. 이 지연이 문제가 되면 그때 키를 받아 어댑터를 바꾼다.

기각 이유:

- distbe/holidays: 저장소에 라이선스가 없어 쓸 권리가 분명하지 않다. 한 사람이 운영하는 호스트에 실행 중 의존하게 된다.
- `@kyungseopk1m/holidays-kr`: 부를 때마다 네트워크로 받아 온다`[INFERENCE]`. 별 4개다.
- `date-holidays`, `korean-holidays`: 규칙으로 계산하므로 정부가 그때그때 정하는 임시공휴일과 선거일을 알 수 없다. `date-holidays`는 데이터가 CC-BY-SA다.
- Google 공개 캘린더: `holidays-kr` 저장소가 잘못된 공휴일 정보를 제작 동기로 적었다.

공휴일의 계약은 아래와 같다.

```ts
interface Holiday {
  readonly date: string;                         // "2025-06-03"
  readonly name: string;                         // "대통령선거"
  readonly kind: "public" | "substitute" | "temporary" | "election";
}

interface HolidayCalendar {
  /** 범위 안의 공휴일. 데이터가 없는 해는 빈 배열이고 covered가 그 사실을 알린다 */
  readonly between: (from: string, to: string) => {
    readonly holidays: ReadonlyArray<Holiday>;
    readonly covered: { readonly from: string; readonly to: string };
  };
}
```

- 포트는 도메인에 두고 데이터셋은 어댑터에 둔다. 달력 격자, 날짜 피커, 시간 격자가 같은 `Holiday[]`를 받는다.
- 데이터셋은 이름만 준다. `kind`는 어댑터가 이름에서 가른다(`대체공휴일(`, `임시공휴일`, `선거`). 법정 명칭(`1월 1일`, `기독탄신일`)을 달력에 적을 이름으로 바꾸는 표도 어댑터에 둔다. 표기는 서비스 설계의 문구 규칙을 따른다.
- 데이터에 없는 해(2028년 이후)는 공휴일 없이 그리고 오류를 내지 않는다. 일요일은 데이터와 상관없이 빨갛다.
- 검사: 위에서 확인한 날짜 넷(2025-01-27, 2025-06-03, 2025-10-08, 2027-05-03)을 고정 테스트로 둔다. 주 1회 CI가 패키지의 새 버전을 확인한다.

### 4.5 바텀시트와 토스트

| 후보 | 버전(날짜) | 상태 | 판단 |
|---|---|---|---|
| **Base UI `Drawer`**(shadcn `drawer`) | 1.9.0 (2026-10-09) | 1.3.0(2026-03)에 stable. 1.6.0에 `VirtualKeyboardProvider`, 1.9.0에 끌기와 키보드 개선 | **유지** |
| `vaul` | 1.1.2 (2024-12-14) | README가 "This repo is unmaintained"라고 적었다. shadcn의 Radix base가 아직 이것을 쓴다 | 기각 |
| `react-modal-sheet` | 5.7.0 (2026-11-07), MIT, 8.9KB | 활발 | 기각 |
| `@silk-hq/components` | 0.10.4 (2026-11-25) | 상용 라이선스 | 기각 |

Base UI Drawer는 이미 쓰고 있고 iPhone 키보드 문제를 풀었다(D33). `react-modal-sheet`는 잘 관리되지만 같은 일을 하는 두 번째 패키지가 된다. iOS Safari에서 배경이 화면을 덮으려면 `body { position: relative }`가 필요하다(shadcn drawer 문서).

| 후보 | 버전(날짜) | 판단 |
|---|---|---|
| **Base UI `Toast`**(shadcn `toast`, 2026-07 추가) | 1.9.0 | **추천** |
| `sonner` | 2.0.8 (2026-08-09), MIT, 9.4KB | 기각 |
| React Aria `UNSTABLE_Toast`(지금) | 1.22.1 | 기반 결정으로 제외 |

Base UI Toast는 쌓기, 밀어 닫기, 동작 버튼, id로 고치기, 약속(promise) 상태를 갖췄다. F6으로 토스트 영역에 들어간다. 같은 패키지라 의존이 늘지 않는다. `sonner`는 자기 스타일 체계를 따로 갖고 있고, shadcn 래퍼가 `next-themes`를 요구한다고 지금 문서가 적어 두었다. 지금의 `toast.tsx`는 이름에 `UNSTABLE_`이 붙은 API 위에 나가는 움직임을 손으로 이어 붙였다.

### 4.6 축하 애니메이션

| 후보 | 버전(날짜) | 라이선스 | 크기 | 만드는 도구 | 판단 |
|---|---|---|---|---|---|
| **`motion` + 우리 SVG**(지금) | 14.14.0 (2026-11-13) | MIT | 이미 있음 | 코드 | **추천** |
| `canvas-confetti` | 1.9.4 (2025-10-25) | ISC | 4.3KB | 코드 | 기각 |
| `lottie-web` / `lottie-react` | 5.13.0 (2025-05-21) / 3.1.2 (2026-09-07) | MIT | 76.8KB / 196.0KB | After Effects | 기각 |
| `@lottiefiles/dotlottie-react` | 0.22.3 (2026-11-18) | MIT | 32.5KB + WASM | After Effects | 기각 |
| `@rive-app/react-canvas` | 4.41.0 (2026-11-21) | MIT(런타임) | 95.0KB + WASM | Rive 편집기 | 기각 |

D7을 유지한다. 근거를 지금 값으로 다시 확인했다.

- Rive 무료 플랜은 내보낸 파일에 Rive 스플래시가 나오고 함께 편집하는 파일이 3개까지다. 스플래시를 없애려면 Cadet 플랜(좌석당 월 $9)이다. https://rive.app/pricing
- Lottie와 Rive는 캐릭터를 별도 도구에서 뼈대부터 다시 그려야 한다. 지금 캐릭터 에셋은 자세별 컷아웃이다.
- `canvas-confetti`는 가볍지만 조각이 네모와 동그라미이고 색을 hex로 넘겨야 해서`[기억]` token 밖의 색 값이 생긴다. 우리 조각은 도토리, 잎, 별이다.

만들 것(`shared/ui/motion/`):

| 이름 | 무엇 | 언제 |
|---|---|---|
| `StickerStick`(있음) | 스티커가 `pop` 스프링으로 붙는다. 짧은 진동(`navigator.vibrate`, Android만) | 일정을 함으로 바꿀 때마다(지적 15번) |
| `Burst` | 도토리·잎·별 조각 12–24개가 한 점에서 터져 떨어진다. `honey`와 `green` | 오늘 계획을 다 해냈을 때, 보너스 스티커 |
| `Cheer` | 다람쥐 컷아웃이 아래에서 올라와 한 번 뛰고 내려간다. 자세 둘을 번갈아 보인다 | `Burst`와 함께(지적 14번) |
| `CountUp` | 숫자가 올라간다 | 이 달의 한 장, 성장 |
| `FacePick` | 고른 감정 얼굴이 커지고 나머지가 물러난다 | 감정 고르기(지적 21번) |

순간 전체는 1.2초 안에 끝나고 조작을 막지 않는다. reduced motion이면 조각과 이동이 없고 스티커와 문장만 나타난다. 캐릭터에 프레임 단위 연기가 필요해지면 그때 Lottie를 다시 본다.

## 1.5 만들 것

| 이름 | 무엇 | 왜 |
|---|---|---|
| `AppBar` | 화면 위에 붙어 있는 머리줄. 뒤로, 제목, 오른쪽 동작. 높이 56 + safe area. 스크롤하면 아래 선이 생긴다 | `PageHeader`를 대체한다. 지금 머리줄은 내용과 함께 스크롤된다(지적 5번). 테이프와 기울기를 없앤다(README 결정 2) |
| `ListRow` | 누를 수 있는 한 줄. 앞 자리, 제목, 보조 글, 뒤 자리. 누름·포커스 상태 포함 | 화면 22개 파일이 누름·호버·포커스 클래스(`data-pressed:bg-accent` 등)를 각자 적고 있다 |
| `Button`의 `pending` | 진행 중이면 비활성 모양 + 도는 표시 + `aria-busy`. 다시 눌리지 않는다. 글자 폭은 그대로 | 보내는 중에 색이 그대로라 또 눌러도 되는 것처럼 보였다(지적 3번) |
| `SectionTitle` | 섹션 이름. `text-title` 굵게, 장식 없음 | 형광 밑줄 `<span>`이 다섯 파일에 복사돼 있다 |
| `BottomSheet`(있음) | Drawer 위의 우리 시트 | React Aria용 우회를 뺀다 |
| `ConfirmDialog`, `Banner`, `ErrorState`, `IconButton`, `Segmented`, `RoundAction`(있음) | | Base UI 위로 옮긴다 |
| `MonthGrid` | 제품의 월간 칸. 공휴일 이름과 빨간 숫자를 더한다 | 4.1절 |
| `WeekStrip` | 한 주의 날짜 일곱. 좌우로 넘긴다 | 주간·일간 보기의 머리 |
| `ScheduleGrid` | FullCalendar 어댑터 | 4.1절 |
| `TimePickerSheet`, `DatePickerSheet` | 휠과 달력을 시트에 담은 것 | 4.2절 |
| `RecurrenceEditor` | 반복 규칙 편집 | 4.3절 |
| `art/*`, `motion/*` | 스티커, 도토리, 펜 화살표, 축하 | 제품 그림 |

모든 누르는 부품은 같은 상태 목록을 가진다: 기본, 누름, 포커스, 비활성, 진행 중, 선택됨, 오류. 누르는 영역은 44px 이상이다.

## 1.6 없어지는 것

| 무엇 | 대신 |
|---|---|
| `react-aria-components` 1.22.1, `@internationalized/date` 3.12.4 | `@base-ui/react`, `date-fns` |
| `shared/ui/motion/modal.tsx`(React Aria 오버레이에 `AnimatePresence`를 잇는 다리) | Base UI `Dialog`의 CSS transition |
| `data-react-aria-top-layer`, `HeadingContext` 연결 | 필요 없다 |
| `toast.tsx`의 `wrapUpdate` 나가기 처리 | Base UI Toast |
| `calendar.tsx`(RAC Calendar, 260줄) | shadcn `calendar`(react-day-picker) |
| `PageHeader`의 테이프, 다섯 곳의 형광 밑줄, 종이결 타일 | `AppBar`, `SectionTitle` |
| 쓰이지 않는 `badge`, `collapsible`, `dialog`, `item`, `popover`, `radio-group`(importer 0) | 쓸 때 다시 받는다 |

## 1.7 출처

| 무엇 | 주소 |
|---|---|
| shadcn/ui Base UI 기본 전환(2026-07) | https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default |
| shadcn/ui React Aria base(2026-07) | https://ui.shadcn.com/docs/changelog/2026-07-react-aria |
| shadcn/ui Toast(2026-07) | https://ui.shadcn.com/docs/changelog/2026-07-toast |
| shadcn/ui drawer(Base·Aria·Radix 탭) | https://ui.shadcn.com/docs/components/base/drawer |
| shadcn/ui 테마와 모서리 스케일 | https://ui.shadcn.com/docs/theming |
| Base UI 부품 목록과 릴리스 | https://base-ui.com/llms.txt , https://base-ui.com/react/overview/releases |
| Base UI 애니메이션 | https://base-ui.com/react/handbook/animation |
| Base UI Calendar issue | https://github.com/mui/base-ui/issues/1709 |
| FullCalendar v7 React, shadcn, 터치 | https://fullcalendar.io/docs/react , https://fullcalendar.io/docs/shadcn , https://fullcalendar.io/docs/touch |
| Schedule-X 끌기 플러그인(유료) | https://schedule-x.dev/docs/calendar/plugins/drag-and-drop |
| react-day-picker v10 | https://github.com/gpbl/react-day-picker/releases/tag/v10.0.0 |
| rrule.js, rrule-temporal | https://github.com/jkbrzt/rrule , https://github.com/ggaabe/rrule-temporal |
| Temporal 지원 브라우저 | https://github.com/mdn/browser-compat-data (`javascript/builtins/Temporal.json`) |
| RFC 5545 반복 규칙 | https://www.rfc-editor.org/rfc/rfc5545#section-3.3.10 |
| 한국천문연구원 특일 정보 | https://www.data.go.kr/data/15012690/openapi.do |
| holidays-kr 데이터 | https://holidays.hyunbin.page/2025.json |
| vaul 관리 중단 | https://github.com/emilkowalski/vaul |
| Rive 가격 | https://rive.app/pricing |
| WCAG 2.2 | https://www.w3.org/TR/WCAG22/ |
