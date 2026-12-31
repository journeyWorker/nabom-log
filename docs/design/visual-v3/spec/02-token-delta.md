# visual-v3 방향 A의 token 변경

방향 A로 정해지면 바뀔 token이다.

Source: [01-directions.md](01-directions.md)의 방향 A, 현재 값 `docs/design/ds-v2/tokens.md`와 ds-base worktree의 `apps/web/src/app/styles/palette.css`·`tokens.css`·`product.css`. 작성일 2026-11-27. 코드는 고치지 않았다.

이 문서는 사용자이 방향 A를 고르면 ds-v2 token에서 무엇이 어떤 값으로 바뀌는지 적는다. D41대로 바탕(Base UI, token 세 층, 규칙 검사)은 그대로 두고 값과 쓰는 규칙만 바꾼다. A의 대비 수치는 ds-v2 표의 hex로 WCAG 2.x 식을 써서 직접 계산했다. `oklch()`에서 계산한 ds-v2 표와 0.03 안쪽으로 다를 수 있다.

## 2.1 요약

| 묶음 | 바뀌는 수 | 핵심 |
|---|---|---|
| 팔레트(`palette.css`) | 0 | 단계를 더하거나 고치지 않는다 |
| 역할(`tokens.css`) | 값 5, 새 역할 2 | 바탕을 한 단계 어둡게, 주 동작을 `green-800`으로, 함 스티커 역할을 더한다 |
| 제품(`product.css`) | 새 값 8 | 감정 색 여덟 |
| 모서리 | 값 3 | 입력 16, 카드 28, 시트 32 |
| 크기 | 값 3, 새 값 4 | 달력 칸 표시를 줄이고 카드 여백과 탭 막대 간격을 더한다 |
| 그림자 | 새 값 2, 쓰임 1 | 카드와 떠 있는 탭 막대. 주 버튼의 눌림 가장자리를 뺀다 |
| 글자 | 값 2, 새 역할 2, 새 글꼴 1 | 숫자 역할과 숫자 글꼴 |
| 모션 | 0 | [03-motion.md](03-motion.md)는 지금 길이와 곡선으로 쓴다 |
| 쓰는 규칙 | ds-v2 `tokens.md` 6·7절의 문장 다섯 | 각진 것의 범위, 채운 초록의 수, 함 스티커의 색 |

## 2.2 색

### 2.1 역할 (`tokens.css`)

| 역할 | 지금 light | A light | 지금 dark | A dark | 이유 |
|---|---|---|---|---|---|
| `background` | `stone-50` | `stone-100` | `stone-950` | 그대로 | 카드(`stone-0`)와의 대비가 1.03에서 1.09로 벌어져 카드가 면으로 보인다 |
| `muted` | `stone-100` | `stone-200` | `stone-800` | 그대로 | 바탕이 `stone-100`이 됐으므로 비활성 면과 막대의 빈 자리는 한 단계 진해야 구별된다 |
| `primary` | `green-600` | `green-800` | `green-400` | 그대로 | 주 동작과 오늘 표시가 화면에서 가장 진한 한 점이 된다 |
| `ring` | `green-600` | `green-800` | `green-400` | 그대로 | `primary`를 따른다 |
| `done` (새로) | | `green-300` | | `green-700` | 함 스티커의 면. 지금은 카테고리 스티커 색(`--sticker-*`)이 이 일을 한다 |
| `done-foreground` (새로) | | `green-900` | | `green-100` | 스티커 안의 새싹 |
| `press-edge` | `green-800` | `green-950` | `green-600` | 그대로 | 버튼 면이 `green-800`이 되므로 가장자리는 더 진해야 한다. 쓰는 곳은 하루 완료와 마디의 버튼으로 줄어든다(4.2절) |

그대로 두는 역할: `foreground`, `card`, `popover`, `secondary`(도토리), `accent`, `destructive`, `border`, `input`, `brand`, `selected`, `success`, `warning`, `error`, `info`, `highlight`, `holiday`, `saturday`, `pen`, `scrim`.

`green-800`이 기기에서 너무 어두우면 `green-700`으로 한 단계 올린다(흰 글자 6.5:1). 이 값은 기기에서 본 뒤 정한다.

### 2.2 감정 색 (`product.css`, 새로)

얼굴 에셋(`emotion-1.webp`–`emotion-8.webp`)의 바탕색을 읽은 값이다. 감정 화면의 바탕, 사진첩과 이 달의 한 장의 날짜 칸에 쓴다. 면으로만 쓰고 글자색으로 쓰지 않는다.

| token | 감정 | hex | 화면 바탕(흰색과 52:48로 섞음) | 그 위 `foreground` | 그 위 `muted-foreground` |
|---|---|---|---|---|---|
| `--emotion-1` | 뿌듯함 | `#FBE399` | `#FDF0CA` | 14.16 | 5.29 |
| `--emotion-2` | 행복해 | `#F9C7C6` | `#FCE2E1` | 13.10 | 4.89 |
| `--emotion-3` | 평온함 | `#C9E9C3` | `#E3F4E0` | 14.00 | 5.23 |
| `--emotion-4` | 여유로움 | `#BFDBF1` | `#DEECF8` | 13.37 | 5.00 |
| `--emotion-5` | 열정가득 | `#FDC99F` | `#FEE3CD` | 13.08 | 4.89 |
| `--emotion-6` | 설렘 | `#E0C2F1` | `#EFDFF8` | 12.70 | 4.74 |
| `--emotion-7` | 피곤함 | `#C3D2F6` | `#E0E8FA` | 13.09 | 4.89 |
| `--emotion-8` | 속상함 | `#E7CBEE` | `#F3E4F6` | 13.20 | 4.93 |

- 사용자가 더한 감정(D3)에는 에셋과 색이 없다. 그 감정의 화면 바탕은 `selected`(`green-100`)다.
- 넣을 때는 `oklch()`로 바꿔 적는다(`no-raw-color`가 hex를 막지는 않지만 다른 값이 모두 `oklch()`다).
- dark 값은 정하지 않았다. 얼굴 에셋의 바탕이 밝은 파스텔이라 dark 화면에서는 화면 바탕을 `card`로 두고 얼굴 둘레에만 색을 쓰는 안을 먼저 그려 본다.

### 2.3 카테고리 색의 쓰임

`--sticker-*` 다섯 값과 `--block-*` 열 값은 그대로 둔다. 쓰는 곳이 줄어든다.

| 곳 | 지금 | A |
|---|---|---|
| 일 보기 줄의 함 표시 | 카테고리 색 28px 원 | `done` 면의 28px 원. 카테고리는 제목 아래 8px 점과 이름 |
| 월 보기 칸 | 카테고리 색 20px 스티커 | `brand` 10px 점 |
| 주 보기와 시간 격자의 블록 | `--block-*` | 그대로 |
| 여러 날 일정의 띠 | | `--block-*`의 면 |
| 루틴의 색 | 루틴 색 12px 점 | 루틴 탭과 스티커판에서만. 월 칸의 루틴 줄은 `brand` 4px 점 |

### 2.4 대비

`token-contrast`가 볼 쌍 가운데 값이 바뀌거나 새로 드는 것이다. light 기준이다.

| 쌍 | 기준 | 지금 | A |
|---|---|---|---|
| `foreground` / `background` | 4.5 | 15.35 | 14.54 |
| `muted-foreground` / `background` | 4.5 | 5.76 | 5.43 |
| `muted-foreground` / `muted` | 4.5 | 5.43 | 4.82 |
| `primary-foreground` / `primary` | 4.5 | 4.99 | 9.18 |
| `primary` / `background` | 4.5 | 4.78 | 8.30 |
| `primary` / `card` | 4.5 | 4.92 | 9.03 |
| `primary` / `muted` | 4.5 | 4.50 | 7.37 |
| `selected-foreground` / `selected` | 4.5 | 7.97 | 그대로 |
| `done-foreground` / `done` | 3 | | 7.63 |
| `holiday` / `background` | 4.5 | 4.84 | 4.56 |
| `saturday` / `background` | 4.5 | 4.89 | 4.63 |
| `input` / `background` | 3 | 3.79 | 3.57 |
| `ring` / `background` | 3 | 4.78 | 8.30 |
| `brand` / `card` | 3 | | 3.11 |
| `brand` / `background` | 3 | 3.02 | **2.86, 미달** |
| `foreground` / 감정 화면 바탕 8개 | 4.5 | | 12.70 이상 |
| `muted-foreground` / 감정 화면 바탕 8개 | 4.5 | | 4.74 이상 |

- `brand`(`green-500`)는 새 바탕 위에서 3:1에 못 미친다. 그래서 `brand` 표시는 카드 위에만 둔다. 바탕 위에 직접 놓이는 표시(주 날짜 줄 아래 점)는 `green-600`(4.51)을 쓰도록 `brand-strong` 같은 역할을 더하지 않고, 그 점을 `primary`로 그린다. `token-contrast`의 `brand / background` 쌍은 `brand / card`로 바꾼다.
- `primary / muted`가 4.50으로 가장 빠듯하던 문제는 없어진다.
- `done`(`green-300`)은 카드 위 1.59:1이라 면만으로는 상태를 알릴 수 없다. 함은 채운 원과 새싹, 안함은 `input` 색 점선 고리(카드 위 3.89:1)로 모양이 다르다.
- dark의 `done-foreground` / `done`(`green-100` / `green-700`)은 5.62다. 나머지 dark 쌍은 지금 값 그대로다.

## 2.3 모양

### 3.1 모서리 (`@theme static`)

| 역할 | 지금 | A | 쓰는 곳 |
|---|---|---|---|
| `none` | 0 | 0 | 화면 바탕과 머리줄 |
| `chip` | 8px | 그대로 | 여러 날 일정의 띠, 시간 격자의 블록, 진행 막대의 칸 |
| `control` | 12px | 16px | 입력, 카드 안의 타일(날짜 타일, 사진 조각) |
| `surface` | 16px | 28px | 카드, 대화상자, 메뉴, 토스트 |
| `sheet` | 28px | 32px | 바텀시트의 위쪽 |
| `full` | 알약 | 그대로 | 버튼, 칩, 전환, 탭 막대, 스티커, 얼굴 |

카드 28에 안쪽 여백 12면 타일이 16이다. ds-v2의 안쪽 모서리 규칙(바깥 − 여백)과 맞는다. shadcn의 `--radius`(1rem)와 파생 스케일은 건드리지 않는다.

### 3.2 규칙 문장

ds-v2 `tokens.md` 6·7절이다.

| 지금 문장 | A에서 |
|---|---|
| 화면 가장자리에 닿는 것과 격자는 각지고, 떠 있는 것과 누르는 것은 둥글다 | 화면 바탕과 머리줄만 각지다. 내용은 카드에 담고 카드는 둥글다 |
| `none`: 화면, 머리줄, 탭 막대, 달력·시간 격자, 구분선, 끝에서 끝까지 가는 목록 줄 | `none`: 화면, 머리줄. 달력과 목록은 `surface` 카드 안에 놓고 선을 긋지 않는다. 시간 격자(주·일의 시간표)의 시간 선은 남긴다 |
| 탭 막대는 `none` | 탭 막대는 `full`. 가장자리에서 16px 떨어진다 |
| 채운 초록 면은 한 화면에 주 동작 하나와 오늘 표시뿐이다 | 그대로. 고른 탭은 `selected`(옅은 초록)로 표시해 이 수에 넣지 않는다 |
| 4층 주 동작: `primary` 채움, 알약, 높이 52, 누름 가장자리 | `primary` 채움, 알약, 높이 56, 가장자리 없음. 누르면 97%로 줄고 100ms에 돌아온다 |
| 2층 내용의 스티커: 카테고리 색 | `done` 한 색 |

기울이지 않는다는 규칙, 캐릭터는 5층과 빈 화면에만 나온다는 규칙(D12), 꿀색과 튀는 움직임은 5층 전용이라는 규칙은 그대로다.

## 2.4 크기와 그림자

### 4.1 크기 (`@theme static`)

| token | 지금 | A | 쓰는 곳 |
|---|---|---|---|
| `--spacing-row` | 48px | 52px | 목록 한 줄. 제목 아래 카테고리 이름이 붙어 두 줄이 된다 |
| `--spacing-sticker-cell` | 20px | 10px | 월 칸의 일정 자리 |
| `--spacing-face-cell` | 20px | 18px | 월 칸의 감정 얼굴 |
| `--spacing-target-primary` | 52px | 56px | 주 동작 버튼의 높이 |
| `--spacing-card` (새로) | | 20px | 카드의 안쪽 여백 |
| `--spacing-stack` (새로) | | 12px | 카드와 카드 사이 |
| `--spacing-appbar-large` (새로) | | 64px | 탭 첫 화면의 머리(해와 달 이름 두 줄) |
| `--spacing-tabbar-inset` (새로) | | 16px | 탭 막대와 화면 가장자리 사이. 폭 375px 미만에서는 12px |

그대로: `target` 44, `target-large` 64, `sticker` 28, `mark` 28, `hour` 56, `page` 16, `appbar` 56, `tabbar` 64, `formtop` 24.

내용의 아래 여백(F9)은 `tabbar + tabbar-inset + 안전 영역 + 16px`가 된다. 탭 막대가 떠 있어서 지금보다 16px 는다.

### 4.2 그림자

| token | 지금 | A | 쓰는 곳 |
|---|---|---|---|
| `--shadow-card` (새로) | | `0 1px 2px` 잉크 4% | 바탕 위의 카드. 대비 1.09를 그림자가 돕는다 |
| `--shadow-float` (새로) | | `0 10px 28px` 잉크 10%, `0 1px 2px` 잉크 6% | 떠 있는 탭 막대 |
| `--shadow-raised` | `0 1px 2px` 잉크 10% | 그대로 | 붙은 스티커 |
| `--shadow-overlay`, `--shadow-modal` | | 그대로 | |
| `--shadow-press` | 주 동작 버튼 | 하루 완료 장면과 연속 기록 마디의 버튼에만 | 평소의 주 버튼은 평평하다 |

dark에서는 그림자가 보이지 않으므로 카드와 탭 막대에 1px `border`를 함께 둔다(ds-v2 8절 그대로).

## 2.5 글자

| 역할 | 지금 | A | 쓰는 곳 |
|---|---|---|---|
| `caption` | 12/16 | 그대로 | 요일, 탭 이름, 줄의 보조 글 |
| `label` | 14/20 | 그대로 | 카드의 꼬리표, 칩 |
| `body` | 16/24 | 그대로 | 줄 제목(굵기 600), 본문 |
| `subtitle` | 17/24 | 그대로 | 들어간 화면의 머리 |
| `title` | 20/28 | 22/28, 굵기 800 | 날짜 제목 |
| `display` | 28/36 | 28/34, 굵기 800 | 달 이름, 감정 이름(감정 화면은 36/42) |
| `numeral` (새로) | | 48/48, 굵기 800, 자간 −0.04em | 카드의 숫자(`12/15`, `3/5`, `4일`) |
| `numeral-lg` (새로) | | 64/64, 굵기 800, 자간 −0.04em | 성장 탭의 첫 숫자 |

숫자 옆 단위와 분모(`/15`, `일`)는 숫자 크기의 40%쯤(20–24px), 굵기 700, `muted-foreground`다.

글꼴:

- `--font-sans`는 그대로 기기 글꼴이다. 글꼴을 바꿔 그리지 않는다는 규칙(F3-5)을 지킨다.
- `--font-numeral`을 더한다: `"Nabom Numeral", var(--font-sans)`. Pretendard(SIL OFL 1.1) ExtraBold와 Bold에서 숫자와 `/ : - . , % D +`만 뽑은 부분집합이다. 지금의 `Nabom Hand`(14KB 부분집합)와 같은 방식으로 앱 틀에 넣어 미리 받는다.
- 한글 전체를 Pretendard로 바꾸는 안은 추천하지 않는다. npm `pretendard` 1.3.9의 굵기별 부분집합이 약 270KB이고 세 굵기면 0.8MB다. 가변 글꼴 하나는 2.06MB다.
- 목업은 한글도 Pretendard로 그렸다. `mockups/a-font-check.png`에서 한글을 Apple SD Gothic Neo로 바꾸고 숫자만 Pretendard로 둔 모습을 확인했다. Android 기기 글꼴에서는 확인하지 못했다.

## 2.6 검사에 미치는 영향

| 검사 | 영향 |
|---|---|
| `token-parity` | `done`, `done-foreground`를 `:root`와 `.dark`에 함께 넣는다. `--emotion-*`는 light만 정하면 실패하므로 dark 값을 정할 때까지 같은 값을 넣어 둔다 |
| `token-contrast` | 2.4절의 쌍으로 바꾼다. `brand / background`를 `brand / card`로, 감정 바탕 쌍 16개를 더한다 |
| `token-scale` | 팔레트를 고치지 않으므로 그대로 |
| `no-primitive-color` | 그대로. 화면은 `done`, `primary` 같은 역할만 읽는다 |
| `radius-roles` | 역할 이름이 같으므로 그대로 |
| `no-decorative-rotate` | 그대로 |

## 2.7 하지 않는 것

- 팔레트에 새 색을 더하지 않는다. 방향 B의 카테고리 틴트 5와 감정 칸 틴트는 A에 없다.
- 부품의 구조와 props를 바꾸지 않는다. `AppBar`, `ListRow`, `BottomSheet`, `Button`은 값이 바뀌어 모양이 달라질 뿐이다. 탭 막대만 배치가 바뀐다(붙은 띠에서 떠 있는 알약으로).
- 손글씨(`font-hand`)의 쓰임을 넓히지 않는다.
- dark의 화면 목업 없이 dark 값을 확정하지 않는다. 위 표의 dark 값은 대비만 맞춘 제안이다.
