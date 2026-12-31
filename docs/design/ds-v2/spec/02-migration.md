# 이주 순서 (ds-v2)

Source: [README.md](../README.md)의 결정, [00-tokens.md](00-tokens.md), [01-components.md](01-components.md), `tools/arch-check/`, AGENTS.md(이중 작업·하위호환·기준선 파일 없음).

순서는 DS 기반 → 토큰 → 프리미티브 → 화면이다. 단계마다 PR 하나로 main에 들어가고, 들어간 뒤 앱은 그대로 동작한다. 두 방식이 함께 남는 구간을 두지 않는다. 한 단계 안에서 옛 것을 전부 옮기고 지운다.

## 2.1 한눈에

| 단계 | 무엇이 바뀌나 | 사용자가 보는 변화 | 끝났다는 증거 |
|---|---|---|---|
| 0 측정 | 없음 | 없음 | 크기와 화면 기록 |
| 1 기반 | React Aria → Base UI | 없어야 한다 | `react-aria` import 0개, 검사 통과, 두 기기 확인 |
| 2 토큰 | 팔레트, 역할, 모서리, 그림자, 모션 | 색이 조금 선명해지고 종이결이 없어진다 | 토큰 검사 넷, 두 테마 화면 확인 |
| 3 프리미티브 | 머리줄, 줄, 버튼 상태, 토스트, 피커, 공휴일, 반복 규칙, 시간 격자, 축하 | 머리줄이 고정되고 테이프가 없어진다. 나머지는 화면이 쓰기 전까지 보이지 않는다 | 부품별 인수 기준, 갤러리 |
| 4 화면 | 서비스 설계 순서대로 화면 | 새 경험 | 화면별 페르소나 QA, 옛 부품 삭제 |

## 2.2 측정

코드는 바꾸지 않는다. 뒤 단계가 견줄 값을 남긴다.

- `vp build` 결과에서 첫 화면(월간)이 받는 JS의 gzip 크기와 경로별 조각 크기.
- 390px light·dark 화면(`docs/design/system/screens/`의 r4 묶음이 이미 있다. 빠진 화면만 더 찍는다).
- React Aria를 import하는 파일 54개의 목록(`shared/ui` 26, 화면 28).

## 2.3 DS 기반

React Aria 위의 부품을 Base UI 위의 부품으로 바꾼다. 모양은 건드리지 않는다. 모양까지 한 번에 바꾸면 달라진 화면이 기반 탓인지 토큰 탓인지 가릴 수 없다.

### 할 일

1. `components.json`의 style을 `aria-maia`에서 `base-maia`로 바꾸고 쓰는 부품을 `shadcn add`로 다시 받는다. 받은 파일에 지금 문서의 편집 일곱 줄(44px 크기, 채운 `destructive`, `bg-scrim` 등)을 다시 입힌다.
2. `shared/ui`의 우리 부품을 옮긴다.

   | 지금 | 옮긴 뒤 |
   |---|---|
   | `text-field.tsx`(RAC `TextField`) | Base UI `Field` |
   | `confirm-dialog.tsx`, `motion/modal.tsx`(RAC `ModalOverlay` + `AnimatePresence`) | Base UI `AlertDialog`·`Dialog`, CSS transition. `motion/modal.tsx` 삭제 |
   | `toast.tsx`(RAC `UNSTABLE_Toast`) | shadcn `toast`(Base UI) |
   | `calendar.tsx`, `date-picker.tsx`(RAC Calendar, `@internationalized/date`) | shadcn `calendar`(react-day-picker), `date-fns` |
   | `bottom-sheet.tsx` | `data-react-aria-top-layer`와 `HeadingContext`를 뺀다 |
   | `segmented.tsx`, `round-check.tsx`, `toggle-group.tsx` | Base UI `ToggleGroup`, `Checkbox` |

3. 화면에서 React Aria를 직접 쓰는 28개 파일을 옮긴다.

   | 지금 | 개수 | 옮긴 뒤 |
   |---|---|---|
   | `Button as AriaButton` | 21 | `shared/ui`의 `Pressable`(모양 없는 누름 대상. 포커스 링과 44px만 가진다) |
   | `Dialog` | 3 | `shared/ui`의 층 부품 |
   | `FileTrigger` | 3 | `shared/ui`의 `FilePick` |
   | `ToggleButtonGroup` | 1 | `ToggleGroup` |
   | `ProgressBar` | 1 | shadcn `progress` |

4. 호출부의 이름을 바꾼다: `onPress`→`onClick`, `isDisabled`→`disabled`, `isOpen`→`open`. 상태 클래스도 바꾼다: `data-pressed:`→`active:`, `data-hovered:`→`hover:`, `data-focus-visible:`→`focus-visible:`.
5. `react-aria-components`와 `@internationalized/date`를 `apps/web/package.json`과 루트 `catalog`에서 지운다.

### 검사

| 규칙 | 바뀌는 점 |
|---|---|
| `interaction-via-shared-ui` | 화면의 생 `<button>`·`<input>`·`<select>`·`<textarea>`·`<a>` 금지는 그대로다. `onClick` 금지는 DOM 요소에 붙은 것으로 좁힌다(부품의 `onClick`은 허용) |
| `headless-base`(새로) | `react-aria*`, `@internationalized/*` import는 어디서든 위반이다. `@base-ui/react`, `react-day-picker`는 `shared/ui` 밖에서 위반이다 |

- `bun run check`, `bun run test`.
- 0단계 화면과 눈으로 견준다. 달라진 곳은 이유를 PR에 적는다.
- 첫 화면 JS가 0단계보다 늘지 않는다. React Aria 전체(279KB)가 빠지고 Base UI(전체 166KB 중 쓰는 부품)만 남으므로 줄어야 한다`[INFERENCE]`.
- 두 기기에서 확인한다(Android Chrome PWA, iOS Safari PWA): 시트 안 입력과 키보드, 시트를 끌어 닫기, 페이지에서 돌아올 때 포커스, 토스트 위치와 되돌리기, 날짜 고르기, 사진 고르기.

### 끝과 되돌리기

끝: `rg "react-aria|@internationalized" apps/web`가 0줄이다. 동작을 바꾸지 않는 의존 교체라 canon에서는 chore 변경이다. 되돌리기는 PR의 revert다. 데이터가 바뀌지 않으므로 그것으로 충분하다.

## 2.4 토큰

### 할 일

1. `palette.css`를 만들고 일곱 색 11단계를 적는다([00-tokens.md](00-tokens.md) 3절).
2. `tokens.css`의 역할을 팔레트 참조로 바꾸고 새 역할(`brand`, `selected`, `success`, `warning`, `error`, `info`, `highlight`, `holiday`, `saturday`)을 더한다. `product.css`에 일정 블록의 면과 막대를 더한다.
3. `bg-secondary`를 쓰는 21곳을 고친다. 지금 `secondary`는 옅은 초록이고 ds-v2에서는 도토리색이다. 옅은 초록이 뜻이던 곳은 `bg-selected`로 옮긴다. 머리줄 테이프와 형광 밑줄은 3단계에서 없어지므로 이 단계에서는 `bg-selected`로만 바꿔 둔다.
4. 모서리 역할 이름(`chip`, `control`, `surface`, `sheet`)을 `@theme`에 더하고, 화면 코드의 `rounded-sm`·`md`·`lg`·`xl` 43곳을 역할 이름으로 바꾼다.
5. 그림자 넷과 모션 길이·이징을 `@theme static`에, 스프링을 `shared/ui/motion/tokens.ts`에 둔다. 옛 그림자 이름 넷을 지운다.
6. 종이결 타일을 `index.css`에서 지운다. 로그인 화면 제목의 기울기를 지운다.

### 검사

| 규칙 | 상태 | 보는 것 |
|---|---|---|
| `token-parity` | 유지 | `palette.css`는 대상에서 뺀다(테마가 없다) |
| `token-contrast` | 넓힘 | `var(--이름)` 참조를 풀어 계산한다. 쌍 목록을 [00-tokens.md](00-tokens.md) 5절로 바꾼다 |
| `token-scale` | 새로 | 색마다 11단계, 밝기가 순서대로 내려감, sRGB 안 |
| `no-raw-color` | 유지 | token 파일이 셋이 된다 |
| `no-primitive-color` | 새로 | `shared/ui`와 화면의 `green-500` 같은 원시 이름 |
| `radius-roles` | 새로 | 화면 코드의 모서리 클래스 |
| `no-decorative-rotate` | 새로 | 화면 코드의 90도 단위가 아닌 `rotate-*` |

- 새 규칙 넷은 이 PR에서 위반 0으로 켠다. 기준선 파일을 두지 않으므로 위반을 고치는 일과 규칙을 켜는 일이 같은 PR이다.
- `tools/test/tokens.test.ts`에 실패해야 하는 입력을 더한다: 밝기 순서가 뒤집힌 단계, sRGB 밖의 값, `holiday`를 `selected` 위에 올린 쌍.
- 두 테마의 390px 화면을 다시 찍어 디자인 리뷰(vivid-ui 루브릭)에 넘긴다. 만든 사람은 리뷰하지 않는다.

### 끝과 되돌리기

끝: 검사 일곱이 통과하고, `rg "bg-secondary" apps/web/src`의 결과가 도토리색을 뜻하는 곳뿐이다. 되돌리기는 PR의 revert다.

## 2.5 프리미티브

화면이 쓰기 전에 부품을 먼저 만든다. 부품마다 PR 하나이고 아래 순서는 의존 순서다. 앞의 셋은 지금 화면에 바로 적용되고, 뒤의 것은 4단계 화면이 쓴다.

| 순서 | 부품 | 인수 기준 | 푸는 지적 |
|---|---|---|---|
| 3.1 | `AppBar`, `SectionTitle` | 스크롤해도 머리줄이 위에 붙어 있다. 테이프·기울기·형광 밑줄이 코드에 없다. 포커스 받은 요소가 머리줄과 탭 막대에 가려지지 않는다. `PageHeader` 삭제 | 5, 8 |
| 3.2 | `Button`의 `pending`, `ListRow` | 진행 중인 버튼은 비활성 모양이고 두 번째 누름이 가지 않는다. 화면 22개 파일의 손으로 쓴 누름 클래스가 없어진다. `Pressable`은 `ListRow` 안으로 들어간다 | 3 |
| 3.3 | 갤러리 | dev 서버에만 있는 경로 하나에 모든 부품 × 상태 × 테마가 보인다. 배포 번들에 들어가지 않는다(`dev:mock`과 같은 방식) | 24 |
| 3.4 | 공휴일 포트와 어댑터 | 고정 날짜 넷이 테스트에 있다(2025-01-27, 2025-06-03, 2025-10-08, 2027-05-03). 데이터 없는 해에 오류가 나지 않는다 | 33 |
| 3.5 | `DatePickerSheet`, `TimePickerSheet` | 5분 단위, 끝이 시작보다 앞서지 않음, 44px 줄, 키보드 조작. TalkBack과 VoiceOver로 값이 읽힌다 | 12 |
| 3.6 | 반복 규칙: 도메인 `expand`와 `RecurrenceEditor` | RFC 5545 예시 테스트. `expandMonthly`가 없어진다. `매월 둘째 토요일`을 만들고 다음 세 번이 맞게 나온다. workerd에서 돈다(`check:workerd`) | 17 |
| 3.7 | `ScheduleGrid`(FullCalendar 어댑터) | 겹침·종일·자정 넘김 어댑터 테스트. 두 기기에서 세로 스크롤과 길게 눌러 끌기. 끌지 않고 시간을 바꾸는 길이 있다. 화면 코드에 `@fullcalendar` import가 없다 | 11 |
| 3.8 | `MonthGrid`의 공휴일, `WeekStrip` | 공휴일 숫자가 빨갛고 이름이 보인다. 오늘이 공휴일일 때 흰 숫자와 빨간 이름 | 33 |
| 3.9 | `Burst`, `Cheer`, `FacePick`, `CountUp` | 1.2초 안에 끝나고 조작을 막지 않는다. reduced motion에서 이동이 없다 | 14, 15, 21 |

3.7은 시작할 때 반나절짜리 확인을 먼저 한다. FullCalendar의 시간 격자를 두 기기 PWA에 띄워 세로 스크롤, 길게 눌러 끌기, 고정 머리줄 셋을 본다. 하나라도 풀 수 없으면 [01-components.md](01-components.md) 4.1절의 직접 만들기 안으로 바꾼다. 화면 쪽 계약(`ScheduleGrid` props)은 같으므로 4단계 계획은 바뀌지 않는다.

### 검사

- `headless-base`에 `@fullcalendar/*`, `@ncdai/react-wheel-picker`, `rrule-temporal`, `@hyunbinseo/holidays-kr`를 더한다. 각각 어댑터 파일 한 곳에서만 import한다.
- 크기: `ScheduleGrid`와 `RecurrenceEditor`는 경로 단위로 나눠 받는다. 첫 화면 JS는 0단계 값을 넘지 않는다. 이 수를 `tools/check.ts`에 상수로 두고 빌드 결과와 견준다.
- 부품마다 갤러리 화면을 디자인 리뷰에 넘긴다.

### 끝과 되돌리기

부품 PR마다 독립이라 각각 revert할 수 있다. 3.6은 도메인을 건드린다. 저장된 반복 규칙은 지금 `{ freq: "monthly", byMonthDay }` 모양이라 RRULE 문자열로 옮기는 일이 따른다. 이 이주와 그 되돌리기는 서비스 설계와 백엔드 설계가 정한다. 이 문서의 범위는 편집기와 `expand` 계약까지다.

## 2.6 화면

화면 순서는 서비스 설계(`docs/design/service-v2/`)가 정한다. DS가 지키는 것은 넷이다.

- 화면 하나를 옮기면 그 화면이 쓰던 옛 부품을 같이 지운다. 마지막 사용처가 사라진 부품이 `shared/ui`에 남지 않는다.
- 화면 PR은 새 부품을 만들지 않는다. 모자란 부품이 나오면 3단계 방식으로 부품 PR을 먼저 낸다.
- 화면마다 주 동작이 하나인지, 채운 초록 면이 둘을 넘지 않는지, 빨강이 제자리에 있는지 본다([00-tokens.md](00-tokens.md) 7절). 디자인 리뷰의 확인 항목으로 넣는다.
- 검증은 Android Chrome PWA와 iOS Safari PWA에서 한다.

## 2.7 문서의 자리

단계가 main에 들어갈 때 `docs/design/system/`의 해당 문서(`tokens.md`, `components.md`, `motion.md`, `README.md`)를 실제 구현대로 고쳐 쓴다. 살아 있는 문서는 `docs/design/system/` 하나다. `docs/design/ds-v2/`는 2026-11-26의 설계 기록으로 남고 그 뒤로는 고치지 않는다. 새 결정은 `docs/design/000-decisions.md`에 번호를 받아 들어간다([README.md](../README.md) "기존 결정과의 관계").
