# Token

이 문서를 읽으면 화면과 부품이 읽는 색, 모서리, 그림자, 모션, 크기의 이름과 뜻을 찾고, 새 값을 더할 때 어느 파일의 어느 층에 쓰는지 안다. 값의 원본은 `apps/web/src/app/styles/`의 파일이다. 아래 표의 값은 2026-11-27의 파일에서 읽었고, 대비 수치는 `tools/arch-check/rules-tokens.ts`와 같은 식으로 계산했다. 설계의 근거와 기각한 안은 `docs/design/ds-v2/spec/00-tokens.md`에 있다.

## 0.1 층과 파일

```
palette.css   :root { --green-600: oklch(...) }          원시 값. 테마가 없다
tokens.css    :root { --primary: var(--green-600) }      역할, light
              .dark { --primary: var(--green-400) }      역할, dark
              @theme inline { --color-primary: var(--primary) }   Tailwind 매핑
              @theme static { --radius-chip: 8px … }     테마가 없는 값
product.css   스티커, 일정 블록, 도토리                    제품 역할
```

- **색 값은 `palette.css`, `product.css`, `tokens.css`에만 쓴다.** `tokens.css`에는 팔레트 참조와 스크림 둘의 반투명 값뿐이다. 세 파일 밖에서 `oklch()`, hex, `rgb()`, `hsl()`을 쓰면 `no-raw-color`가 막는다.
- **화면과 `shared/ui`는 역할을 읽는다.** `bg-primary`는 되고 `bg-green-600`과 `var(--green-600)`은 `no-primitive-color`가 막는다. Tailwind 자신의 색 이름(`bg-red-500`, `text-gray-700`)도 막는다. `@theme inline`의 `--color-*: initial`로 Tailwind 기본 색 자체를 지워 두었다.
- **dark는 `<html>`의 `dark` 클래스**(`.dark` 블록)다. `data-theme`를 쓰지 않는다. `@theme inline`은 `--color-x: var(--x)` 매핑만 하므로 클래스가 바뀌면 모든 유틸리티가 따라 바뀐다. 값을 `@theme` 안에 직접 쓰지 않는다.
- **색이 아닌 값은 `@theme static`에 한 번** 쓴다. 크기는 px 고정이다(손가락은 글자 크기를 따르지 않는다). Tailwind의 글자 크기(`text-xs/sm/base`)와 `duration-*`, `ease-*`는 다시 정의하지 않고 우리 역할 이름만 더한다.
- **shadcn 변수는 이름과 뜻을 그대로 둔다**(`--background`…`--ring`, `--radius`, `--chart-*`). `secondary`는 보조 버튼의 면, `accent`는 누름·호버 면이다. 받은 `shared/ui` 파일은 `product.css`의 이름을 읽지 않는다.
- **상태는 역할 하나다.** 컴포넌트별 변수(`--row-hover`)를 만들지 않는다. 이름은 색 이름이 아니라 역할 이름이다.

## 0.2 팔레트

일곱 색이 각각 11단계(50, 100, …, 900, 950)를 가진다. `stone`만 종이 흰색인 `0`이 더 있고, `white`가 따로 하나 있다. 단계의 뜻은 일곱 색이 같다.

| 색 | 이름 | 맡은 일 |
|---|---|---|
| `green` | 브랜드. 기준은 500 | 주 동작, 선택된 탭, 초록 글자, 오늘 표시, 포커스 링 |
| `acorn` | 세컨더리. 레서판다의 털색 | 보조 버튼의 면, 캐릭터와 손글씨 표시의 선(`pen`), 도토리 |
| `honey` | 악센트 | 해낸 순간의 형광 표시(`highlight`), 보너스 배지. 면으로만 쓴다 |
| `stone` | 따뜻한 중립(채도 0.016 이하) | 종이, 글자, 선, 비활성 면 |
| `red` | 의미: 오류·삭제, 일요일·공휴일 | `destructive`, `error`, `holiday` |
| `amber` | 의미: 경고 | `warning` |
| `blue` | 의미: 안내, 토요일 | `notice`, `saturday` |

| 단계 | 쓰임 |
|---|---|
| 50, 100 | 면. 선택된 줄, 안내 면, 옅은 버튼 |
| 200, 300 | 강조 면, dark의 글자 |
| 400 | dark의 채움과 글자 |
| 500 | 글자가 아닌 표시(오늘, 진행, 아이콘 채움) |
| 600 | light의 채움과 글자. 흰 글자를 올릴 수 있는 가장 밝은 단계 |
| 700, 800 | 옅은 면 위의 글자 |
| 900, 950 | dark의 면, 가장 진한 글자 |

초록 열한 단계다. 대비는 light 바탕(`stone-50`)과 dark 바탕(`stone-950`) 위의 값이고, 흰 글자는 그 단계 위에 흰 글자를 올렸을 때다.

| 단계 | `oklch()` | light 바탕 위 | dark 바탕 위 | 흰 글자 |
|---|---|---|---|---|
| 50 | `0.975 0.022 135` | 1.02 | 17.31 | |
| 100 | `0.945 0.05 135` | 1.11 | 15.97 | |
| 200 | `0.895 0.092 136` | 1.28 | 13.88 | |
| 300 | `0.83 0.135 138` | 1.55 | 11.42 | |
| 400 | `0.75 0.165 140` | 2.02 | 8.79 | 2.10 |
| **500** | `0.64 0.17 141` | 3.02 | 5.85 | 3.16 |
| 600 | `0.53 0.14 142` | 4.78 | 3.71 | 4.99 |
| 700 | `0.47 0.12 143` | 6.21 | 2.85 | 6.49 |
| 800 | `0.39 0.095 144` | 8.84 | 2.00 | 9.23 |
| 900 | `0.32 0.072 145` | 11.82 | 1.50 | 12.34 |
| 950 | `0.235 0.05 146` | 15.75 | 1.12 | 16.44 |

500은 바탕 위 3.02:1이라 표시에는 쓰지만 본문 글자와 흰 글자의 바탕에는 쓰지 못한다. 시각 방향 v4부터 채운 버튼과 끝냄 스티커의 면은 두 테마에서 400이고(`primary`, 바탕 위 2.01:1이라 면 하나로는 알아볼 수 없다), 글자는 `stone-900`(`primary-foreground`, 7.62:1)이다(D96부터 아래 가장자리는 없다). 초록 글자는 `primary-text`(light 700, dark 400)이고 얇은 표시는 `primary-mark`(light 600, dark 400)다. 다른 여섯 색의 단계 값은 `palette.css`가 원본이다.

`token-scale`이 팔레트를 지킨다: 색마다 11단계(`stone`은 0 포함 12)가 다 있고, 밝기(L)가 단계 순서로 내려가고, 모든 값이 sRGB 안에 있다.

## 0.3 역할

### shadcn 이름

| 역할 | light | dark | 쓰는 곳 |
|---|---|---|---|
| `background`, `foreground` | `stone-50`, `stone-900` | `stone-950`, `stone-100` | 화면 바탕, 본문과 제목 |
| `card`, `popover`(+`-foreground`) | `stone-0`, `stone-900` | `stone-900`, `stone-100` | 한 겹 위의 면: 시트, 탭 막대와 옆 내비게이션(흰 면과 `shadow-float`), 대화상자, 입력, 타일 위에 놓이는 것 |
| `primary` | `green-400` | `green-400` | 주 동작 버튼과 끝냄 스티커의 면. 글자로 쓰지 않는다 |
| `primary-foreground` | `stone-900` | `green-950` | `primary` 위의 글자 |
| `secondary`(+`-foreground`) | `acorn-100`, `acorn-900` | `acorn-800`, `acorn-100` | 보너스·보상이 걸린 동작의 면(지금 쓰는 단추 없음) |
| `muted`, `muted-foreground` | `oklch(0.905 0.009 80)`, `stone-600` | `stone-800`, `stone-400` | 우물 면(진행 막대의 남은 길, 로딩 자리), 보조 글자, placeholder. `tile`보다 한 단계 깊어 타일 위에서도 보인다 |
| `accent`(+`-foreground`) | `stone-200`, `stone-900` | `stone-800`, `stone-100` | 누름·호버 면 |
| `destructive` | `red-700` | `red-400` | 삭제 버튼의 채움(글자는 `background`), 오류 글자 |
| `border` | `stone-200` | `stone-800` | 구분선, 시간 선, 격자 선 |
| `modal-edge` | `transparent` | `border` | 600px부터 가운데 뜨는 대화상자 틀의 1px 선(D127). 밝은 테마는 그림자가 가장자리를 가른다 |
| `input` | `stone-500` | `stone-500` | 입력·선택의 가장자리, 시트 손잡이 |
| `ring` | `green-600` | `green-400` | 포커스 링 |
| `chart-1`~`5` | 종류의 `mark` 색 | 같다 | 할 일, 약속, 기념일, 중요일정, 고정일정 |

### 제품 역할(`tokens.css`)

`now`는 vivid의 공용 역할이다. `notice`와 `stage-overlay`는 나봄로그 제품 역할이다. vivid의 색상을 그대로 가져오면 기존 안내색과 시트 배경이 달라지므로 현재 값을 유지한다.

| 역할 | light | dark | 쓰는 곳 |
|---|---|---|---|
| `brand` | `green-500` | `green-500` | 글자가 아닌 초록 표시와 앱 아이콘 |
| `now` | `green-500` | `green-500` | 진행 막대와 단계 표시기의 현재 단계 |
| `selected`(+`-foreground`) | `green-300`, `stone-900` | `green-900`, `green-200` | 선택된 줄·칩, **고른 탭의 알약**, 오늘 날짜의 원, 문장 선택 면 |
| `success`(+`-foreground`) | `green-100`, `green-800` | `green-900`, `green-200` | 저장됨, 보냄 |
| `warning`(+`-foreground`) | `amber-100`, `amber-900` | `amber-900`, `amber-200` | 지나갈 수 있는데 길을 막는 것: 연결이 없어 마지막으로 본 모습, 낡은 앱 |
| `warning-mark` | `amber-700` | `amber-400` | 경고 아이콘 |
| `error`(+`-foreground`) | `red-100`, `red-800` | `red-900`, `red-200` | 잘못된 것: 반영하지 못한 기록 N개(상태 슬롯의 오류 원), 못 올린 사진의 표시와 상태 칸 |
| `notice`(+`-foreground`) | `blue-100`, `blue-800` | `blue-900`, `blue-200` | 사실 하나: 아직 올리지 못한 기록 N개, 로그아웃 대기, 설치 안내 |
| `highlight`(+`-foreground`) | `honey-300`, `stone-900` | `honey-400`, `stone-950` | 해낸 순간의 형광 표시, 보너스 배지 |
| `holiday` | `red-700` | `red-400` | 일요일과 공휴일의 날짜 숫자, 월 격자의 `일` 요일 글자. 공휴일의 이름(주 보기와 공휴일 이름 표시는 이 브랜치 밖)은 이 색이다. 오늘은 초록이 이기고, 누르는 동안(`selected` 면)은 `foreground`로 내려간다. 색만으로 말하지 않는다: 공휴일 칸의 이름에 `공휴일 {이름}`이 있다 |
| `saturday` | `blue-700` | `blue-400` | 토요일의 날짜 숫자, 월 격자의 `토` 요일 글자 |
| `pen` | `acorn-900` | `acorn-200` | 캐릭터 외곽선, 손으로 쓴 표시(펜 화살표, 꼬리표), 토스트 면, 아이콘 버튼 테두리 |
| `stage-overlay` | `oklch(0.19 0.011 60 / 0.4)` | `oklch(0.1 0.01 60 / 0.55)` | 시트·대화상자 뒤. 테마와 상관없이 같은 값인 vivid `stage`와 별개다 |
| `tile`, `tile-pressed` | `oklch(0.95 0.009 85)`, `stone-200` | `oklch(0.285 0.0125 63)`, `stone-700` | 색에 뜻이 없는 타일, 알약 버튼, 옆 단의 면과 그것을 누르고 있는 모습. `tile`은 두 테마 모두 팔레트 단계가 아니라 `tokens.css`에 값이 있다(바탕과 우물 `muted` 사이의 회색) |
| `selected-outline` | `stone-900` | `stone-100` | 고른 것의 안쪽 2px 선: 고른 날짜, 고른 블록, 적고 있는 줄 |
| `control-outline` | `stone-500` | `stone-500` | 빈 체크 고리와 꺼진 전환의 가장자리(3:1). 글자색으로 쓰지 않는다 |
| `primary-text`, `primary-mark` | `green-700`, `green-600` | `green-400`, `green-400` | 초록 글자(더하는 줄), 초록의 얇은 표시(오늘 날짜의 테두리, 켠 칸의 링) |

`holiday`, `saturday`는 값만 준비돼 있다. 화면의 달력 날짜를 이 색으로 칠하는 일은 이 브랜치에 없다.

### 종류의 색(`product.css`)

일정 항목의 다섯 종류(할 일, 약속, 기념일(이벤트), 중요일정, 고정일정)는 각각 세 단계다(`--kind-<종류>-soft`, `-mark`, `-ink`). `soft`는 블록, 줄, 꼬리표의 면이고 글자는 `foreground`(13.0 이상)다. `mark`는 달력 칸의 점, 여러 날 띠, 진행 막대의 색이다(바탕 위 1.24–1.72). 색만으로는 3:1에 못 미치므로 **종류의 뜻은 색에만 두지 않는다**: 제목과 모양이 말한다. `ink`는 `soft` 위의 빈 체크 고리와 글자다(5.0 이상). 두 테마의 값이 같다(어두운 화면을 그릴 때까지). 흰 테두리 `sticker-edge`와 도토리(`acorn-cap`, `acorn-body`)도 이 파일에 있다. 달력 칸의 루틴 점은 그 루틴의 색이고(D68) 자기 토큰 `--routine-dot-<green|coral|yellow|blue|purple>`이다: 밝은 테마는 같은 종류의 `mark`보다 짙고 어두운 테마는 그보다 어둡다(D114). 새 값은 `oklch` 표(visual-v4 `01-tokens-delta.md` 2.2절)와 같다.

## 0.4 대비

기준은 WCAG 2.2 AA다. 모든 글자 쌍은 4.5:1이고(큰 글자 예외를 쓰지 않는다), 글자가 아닌 표시(입력 가장자리, 포커스 링, 오늘 표시, 블록 막대)는 3:1이다. 누르는 영역은 44px 이상이다.

`token-contrast`가 두 테마에서 아래 쌍을 계산한다. `var(--green-600)` 같은 참조는 팔레트까지 풀어 읽고, 반투명 면은 바탕 위에 합성한다.

| 쌍 | 기준 | light | dark |
|---|---|---|---|
| `foreground` / `background` | 4.5 | 15.35 | 16.70 |
| `foreground` / `card` | 4.5 | 15.80 | 14.48 |
| `foreground` / `tile` | 4.5 | 13.85 | 12.99 |
| `muted-foreground` / `background` | 4.5 | 5.76 | 7.44 |
| `muted-foreground` / `tile` | 4.5 | 5.20 | 5.79 |
| `muted-foreground` / `muted` | 4.5 | 4.53 | 5.12 |
| `muted-foreground` / `accent` | 4.5 | 4.82 | 5.12 |
| `primary-foreground` / `primary` | 4.5 | 7.62 | 7.81 |
| `primary-text` / `background`, `card`, `muted` | 4.5 | 6.21, 6.39, 4.89 | 8.79, 7.62, 6.04 |
| `foreground` / `selected` | 4.5 | 9.90 | 11.15 |
| `selected-foreground` / `selected` | 4.5 | 9.90 | 9.26 |
| `secondary-foreground` / `secondary` | 4.5 | 10.96 | 8.37 |
| `success-foreground` / `success` | 4.5 | 7.97 | 9.26 |
| `success-foreground` / `background`, `card`, `accent` | 4.5 | 8.84, 9.10, 7.39 | 13.88, 12.03, 9.54 |
| `warning-foreground` / `warning` | 4.5 | 9.79 | 8.65 |
| `error-foreground` / `error` | 4.5 | 7.88 | 8.72 |
| `notice-foreground` / `notice` | 4.5 | 8.17 | 9.24 |
| `highlight-foreground` / `highlight` | 4.5 | 11.93 | 12.06 |
| `destructive` / `background` | 4.5 | 6.58 | 6.95 |
| `destructive` / `card`, `accent` | 4.5 | 6.77, 5.51 | 6.03, 4.78 |
| `background` / `destructive`(삭제 버튼의 글자) | 4.5 | 6.58 | 6.95 |
| `holiday` / `background`, `card`, `muted` | 4.5 | 6.58, 6.77, 5.18 | 6.95, 6.03, 4.78 |
| `saturday` / `background`, `muted` | 4.5 | 6.62, 5.21 | 7.78, 5.35 |
| `pen` / `background` | 4.5 | 12.36 | 13.40 |
| `foreground` / `kind-<종류>-soft` 다섯 | 4.5 | 13.0 이상 | 읽지 않는다(어두운 값을 정하지 않았다) |
| `muted-foreground` / `kind-<종류>-soft` 다섯 | 4.5 | 4.89 이상 | 읽지 않는다 |
| `kind-<종류>-ink` / `kind-<종류>-soft` | 4.5 | 5.01 이상 | 읽지 않는다 |
| `brand`, `now` / `background` | 3 | 3.02 | 5.85 |
| `input` / `background`, `card` | 3 | 3.79, 3.90 | 4.67, 4.05 |
| `control-outline` / `tile`, `card` | 3 | 3.42, 3.90 | 3.64, 4.05 |
| `ring` / `background`, `tile` | 3 | 4.78, 4.31 | 8.79, 6.84 |
| `primary-mark` / `background` | 3 | 4.78 | 8.79 |
| `warning-mark` / `warning` | 3 | 4.63 | 6.06 |

`primary` / `background`은 2.01이라 3:1에 못 미친다. 주 동작 버튼의 면은 이것으로 알아보지 않고 글자(7.62)와 알약의 모양으로 알아본다. 가장 빠듯한 쌍은 글자에서 `muted-foreground` / `muted`(4.53), 글자가 아닌 표시에서 `control-outline` / `tile`(3.42)이다. 값을 손댈 때는 검사부터 돌린다.

쓰지 않는 조합:

- `holiday`와 `saturday` 글자를 `selected` 면 위에 올리지 않는다. 달력의 고른 날은 `selected-outline`으로, 오늘은 초록 원에 `foreground` 숫자로 표시한다.
- `stone-500`을 글자로 쓰지 않는다(`card` 위 3.90). placeholder는 `muted-foreground`다.
- `brand`(500) 위에 본문 크기 글자를 올리지 않는다(흰 글자 3.16).
- `honey` 300·400을 글자색으로 쓰지 않는다. 그 위의 글자는 `highlight-foreground`다.
- `primary-text`를 `accent`·`secondary` 면 위에 올리지 않는다. 그 면 위의 글자는 `foreground`다. `primary`(면)는 글자색이 아니다.
- 베이지 `#EDE3D3`(캐릭터 기준 이미지의 바탕)을 면으로 쓰지 않는다. `primary`와 `muted-foreground` 글자가 4.5:1에 닿지 못한다.
- 빨강을 일정과 루틴의 상태에 쓰지 않는다. 미룸과 안함은 빨갛지 않다. 빨강의 자리는 아래 "눈을 끄는 층"에 있다.

### 테마

기기의 밝게/어둡게 설정을 따른다. `apps/web/index.html`의 작은 스크립트가 첫 그림 전에 `prefers-color-scheme: dark`를 읽어 `<html class="dark">`를 켜고 설정이 바뀌면 다시 맞춘다(깜빡임 없음). 사용자가 고르는 설정 화면은 없다. 종이색(`background`)은 빌드가 토큰 값 그대로 `<head>`에 넣어 CSS가 오기 전 첫 바이트부터 칠한다. 앱의 스타일시트는 preload로 받아 첫 그림을 붙잡지 않고, 앱은 스타일시트가 적용된 뒤에 그린다(D143). 주소창 색은 `theme-color` 메타 둘이 `media`로 가르고, 빌드가 종이 토큰을 hex로 바꿔 넣는다(`#fbfaf7`/`#18130f`, manifest의 `background_color`도 같다). dark는 반전이 아니라 따로 정했다: 같은 역할이 어두운 쪽 단계로 바뀐다(`primary-text`는 `green-700`에서 `green-400`으로, `background`는 `stone-50`에서 `stone-950`으로). 시각 방향 v4가 더한 역할(`tile`, 종류의 색 열다섯)은 어두운 화면을 그린 적이 없어 값을 꾸며 정하지 않았다: 종류의 색은 밝은 값 그대로이고 그 위의 대비는 밝은 테마에서만 읽는다. 면이 밝을수록 위로 올라온다(`background` → `card`). `/dev/gallery`가 두 테마를 나란히 볼 수 있게 한다.

## 0.5 글자

| token | 값 | 쓰임 |
|---|---|---|
| `font-sans` | Apple SD Gothic Neo, Noto Sans KR, Malgun Gothic, system-ui | 본문과 모든 UI. **머리줄의 제목도 이 글꼴이다.** 번들하지 않는다(용량 0, 두 기기의 기본 한글 글꼴) |
| `font-hand` | `nabom-hand.woff2`(Gaegu Bold의 부분집합, 14KB) | 손글씨. 꼬리표(`11/26`, `더 해냄`, `일찍 해냄`), 달 한 장의 `이번 달도 초록해.`에만. 숫자, `월 일 년`, 요일, 몇 단어뿐인 부분집합이라 제목에 쓸 수 없다. 부분집합에 없는 글자는 `font-sans`로 내려간다. 클래스는 `.hand` |
| `text-caption` | 12/16 | 꼬리표 옆 보조, 탭 라벨, 오류 한 줄 |
| `text-label` | 14/20 | 라벨, 버튼, 줄 글자 |
| `text-body` | 16/24 | 본문, 입력(16 미만이면 iOS Safari가 확대한다) |
| `text-subtitle` | 17/24 | 섹션 이름(`SectionTitle`: 일정, 감정, 루틴, 쉬기). 머리줄의 20px과 크기로 갈린다 |
| `text-title` | 20/28 | 시트 제목, 들어간 화면의 머리줄 제목 |
| `text-display` | 28/36 | 탭의 첫 화면의 머리줄 제목 |
| 굵기 | 400, 500, 700 | 위계는 크기보다 굵기와 색이 먼저다 |

숫자는 `tabular-nums`(`.tabular`: 날짜, 개수). 한국어는 `word-break: keep-all`이다. 대문자 라벨, em dash, 장식 글자를 쓰지 않는다. 손글씨 글꼴에는 화살표 `→` 글리프가 없어 꼬리표의 화살표는 펜 화살표 SVG이고 날짜만 글자다. 폰이나 터치 기기에서 `input`·`textarea`·`select`는 부품이 무엇을 쓰든 16px이다(`index.css`).

## 0.6 간격과 크기

4px 격자다. 크기는 아래 목록에서만 고른다.

| token | 값 | 쓰임 |
|---|---|---|
| `target` | 44px | 누르는 영역 최소. 버튼 높이, 아이콘 버튼, 줄 끝의 상세 버튼, 날짜 선택 칸 |
| `target-primary` | 54px | 주 동작 버튼(`Button size="primary"`) |
| `target-large` | 64px | 시트의 동그란 버튼(내일, 날짜 고르기, 언젠가) |
| `sticker` | 26px | 체크의 원(끝냄 스티커). 누르는 영역은 44×44px 그대로 |
| `mark` | 28px | 하루 페이지의 점선 자리, 도토리, 줄의 상태 표시 |
| `sticker-cell`, `face-cell` | 20px | 달력 칸의 스티커, 점선 자리, 도토리, 감정 얼굴 |
| `row` | 48px | 하루 페이지·목록의 한 줄(`Item`의 최소 높이) |
| `hour` | 56px | 시간 격자의 한 시간. 아직 쓰는 화면이 없다 |
| `margin` | 16px | 화면 좌우 여백 |
| `appbar` | 56px | 머리줄. 위쪽 safe area가 더해진다 |
| `tabbar` | 64px | 탭 막대의 높이(글자를 키운 기기에서는 이보다 높아진다). 막대 안쪽 여백은 6px |
| `tabbar-inset` | 12px | 탭 막대와 화면 좌우·아래(safe area 위) 사이 |
| `tabbar-max` | 400px | 폭 600px 이상에서 탭 막대의 폭 |
| `rail` | 80px | 폭 840px 이상의 옆 내비게이션. 한 칸은 64×60px |
| `bar-room` | 92px | 화면 아래 여백: 탭 막대 + `tabbar-inset` + 16px. 막대가 잰 높이(`--bar-room`)가 있으면 그 값이다 |
| `seam`, `group` | 4px, 24px | 같은 묶음의 타일 사이, 묶음과 다음 묶음의 이름 사이(화면 일감에서 쓴다) |
| `formtop` | 24px | 머리줄 바로 아래에서 양식(`PageShell`)의 첫 내용까지. 모든 양식이 같다(첫 칸 81px) |
| `footbar` | 112px | 화면 아래에 고정 막대(`PageShell`의 `foot`)가 있을 때 포커스를 받은 칸이 그 위에 남는 자리(막대 위 한 줄, 버튼 52, 여백) |

화면 아래 여백은 탭 막대가 떠 있는 만큼 남긴다: 막대의 높이, 막대가 뜬 12px, 16px, 아래 safe area(`pb-bar-room`). 막대가 높이를 재서 `html`의 `--bar-room`에 적으므로 글자를 키워 막대가 높아져도 마지막 줄은 가리지 않고, 탭 막대가 없는 화면(양식)에서는 0이다. 상태는 여백도 줄도 차지하지 않는다: 머리줄의 고정 44×44 상태 슬롯이 말한다(`StatusSlot`; 규칙은 components.md "상태 슬롯"). 포커스를 받은 요소가 머리줄과 탭 막대 뒤로 스크롤되지 않게 `html`과 `PageShell`의 `scroll-padding-bottom`이 `--bar-room`을 비워 두고, `AppBar`가 스크롤하는 요소의 `scroll-padding-top`을 머리줄의 지금 높이 + 16px로 맞춘다(WCAG 2.4.11). 화면 폭은 390px을 기준으로 본다. 본문 최대 폭은 `max-w-md`(448px)이고 그보다 넓으면 가운데에 둔다(넓은 화면의 틀은 adaptive-layout 일감).

## 0.7 모서리

규칙은 한 줄이었다: 화면 가장자리에 닿는 것과 격자는 각지고, 떠 있는 것과 누르는 것은 둥글다. 시각 방향 v4는 이것을 바꾼다: **화면 바탕과 머리줄만 각지고, 내용은 타일에 담고 타일은 둥글다.** 타일과 묶음은 화면 일감마다 들어오고, 그때까지 달력 격자와 목록 줄은 각진 채로 있다.

| 역할 | 값 | 무엇 |
|---|---|---|
| `none` | 0 | 화면, 머리줄, 달력 격자, 구분선, 끝에서 끝까지 가는 목록 줄(타일이 되기 전까지) |
| `chip` | 8px | 격자 안에 든 작은 것: 사진 조각, 기록 줄 안의 작은 면 |
| `control` | 12px | 글자를 담는 칸: 한 줄 입력, 날짜 칸, 선택한 키 값 |
| `surface` | 16px | 카드, 묶음 면, 알림, 토스트, 시간 축의 일정 블록 |
| `group` | 22px | 묶음의 바깥 모서리, 혼자 있는 타일, 다람쥐의 말 타일 |
| `sheet` | 28px(위쪽만) | 바텀시트 |
| `full` | 원·알약 | 버튼, 아이콘 버튼, 칩, 체크, 스티커, 감정 얼굴, 배지, 탭 막대와 그 안의 고른 탭 |

- 역할 이름 다섯은 `@theme static`의 `--radius-chip`, `-control`, `-surface`, `-group`, `-sheet`이고 유틸리티는 `rounded-chip`, `rounded-control`, `rounded-surface`, `rounded-group`, `rounded-sheet`다.
- **화면 코드(pages, widgets, features, entities, app, routes)는 `rounded-none`, `rounded-full`, 역할 이름 다섯만 쓴다.** `rounded-md`, `rounded-[6px]`, 이름 없는 `rounded`는 `radius-roles`가 막는다. 변형 접두사(`md:`, `data-open:`)가 붙어도 같다.
- shadcn의 `--radius`(1rem)와 파생 스케일(`rounded-md`=12.8px, `-lg`=16px, `-2xl`≈28.8px, `-4xl`≈41.6px)은 받은 부품이 읽으므로 그대로 둔다. **`shared/ui`의 만든 부품은 이 눈금을 쓰는 곳이 남아 있다**(입력 `rounded-md`, 확인 창과 알림 띠 `rounded-lg`, 바텀시트 `rounded-t-2xl`, 버튼 `rounded-4xl`). 역할 값과 비슷하지만 같지 않다. 검사는 화면 코드만 본다([01-components.md](01-components.md)의 "알려진 남은 것").
- 기울임은 장식으로 쓸 수 있다(D93). 검사가 막지 않는다. 스티커가 붙을 때의 기울기는 `shared/ui/motion`과 `art`에 있다.

## 0.8 눈을 끄는 층

한 화면에서 눈이 가는 순서를 다섯 층으로 정한다. 위층의 수단을 아래층이 빌리지 않는다.

| 층 | 무엇 | 색 | 모양 | 한 화면에 |
|---|---|---|---|---|
| 1 구조 | 바탕, 격자, 구분선, 머리줄 | `background`, `border` | 각짐 | 제한 없음 |
| 2 내용 | 글, 목록 줄, 스티커 | `foreground`, 카테고리 색 | `none`·`chip`, 스티커만 원 | 제한 없음 |
| 3 상태 | 오늘, 선택됨, 상태 슬롯의 원 | `selected`, `brand`, 의미색 면 | 내용의 모양을 따른다 | 필요한 만큼 |
| 4 주 동작 | 그 화면에서 가장 할 법한 일 | `primary` 채움 | 알약, 높이 54(턱 없음, D96) | **하나** |
| 5 순간 | 스티커가 붙음, 보너스 | `highlight`, `honey`, 캐릭터 | 원, 도토리 | 일어난 때에만 |

버튼의 세기는 네 단이다.

| 세기 | `Button`의 `variant` | 모양 |
|---|---|---|
| 주 동작 | `default`(+`size="primary"`) | 채운 초록. 한 화면에 하나 |
| 보조 동작 | `secondary` | 도토리 옅은 면. **보너스·보상이 걸린 동작에만** |
| 조용한 동작 | `ghost`, `outline` | 글자만(`ghost`: 목록 줄의 동작, 묶음 옆의 이동), card 면에 1px 선(`outline`: 나머지 보조 동작) |
| 위험한 동작 | `destructive`, `destructive-text` | 채운 빨강(`destructive`)은 확인 창(`ConfirmDialog`의 버튼)에서만. 확인 창을 열기 전의 버튼은 위험한 동작이 하나뿐인 화면에서만 붉은 글자(`destructive-text`)이고, 목록의 줄마다 있는 것은 `ghost`다 |

- 채운 초록은 한 화면에 주 동작 하나다. 이 규칙은 검사가 코드에서 읽지 못하고 테스트가 화면을 열어 센다(`app.design.06`, 한계는 [01-components.md](01-components.md)).
- **빨강은 세 곳에만 있다**: 달력의 일요일·공휴일 날짜(`holiday`), 오류의 글자와 면(`destructive`, `error`), 삭제의 채운 버튼(`destructive`). 일정과 루틴의 줄에는 없다. `bun run check:arch`로 색 역할을 확인한다.
- **붉은 글자(`destructive-text`)는 한 화면에 위험한 동작이 하나뿐인 화면에만 둔다**(일정 상세의 `삭제`). 목록의 줄마다 되풀이되는 동작(접근 키 `폐기`, 초대 `취소`, 거절된 기록 `지우기`)은 `ghost`(본문색 글자)이고 눌러서 열리는 확인 창의 채운 빨강이 위험을 말한다. 그래서 한 화면의 붉은 것은 오류 문장 하나로 준다.
- **도토리 채움(`secondary`)은 보너스·보상이 걸린 동작이 생길 때만 둔다**(지금 그런 단추는 없다: D68). 다른 보조 동작(`감정 추가`, `이 달의 한 장`, `다시 시도`, `미루기`…)은 `outline`이다. 초록 글자는 더하는 줄(`일정 추가`, `루틴 추가`)에만 두고, 묶음 제목 옆의 이동(`감정 관리`, `루틴 관리`, `바꾸기`)은 `muted-foreground` 글자다.
- 꿀색과 튀는 움직임은 5층 전용이다. 머리줄, 탭, 목록에 쓰지 않는다. 5층의 작은 순간은 스티커가 붙을 때의 `Burst` 조각 셋이다([02-motion.md](02-motion.md)).
- 비활성은 불투명도 50%로 낮추고 이유를 옆에 글로 적는다. 기다리는 버튼은 40%로 옅어지고 도는 표시가 붙고, 같은 양식의 다른 칸과 버튼은 50%로 옅어지며 입력을 받지 않는다.

## 0.9 그림자

면은 평평하고 구분은 선(`border`)으로 한다. 그림자는 떠 있는 것에만 쓴다. 잉크는 `stone-950`이다. 그림자는 움직이지 않는다(`transform`과 `opacity`만 움직인다).

| token | 값 | 쓰는 곳 |
|---|---|---|
| `shadow-raised` | `0 1px 2px ink/10%` | 붙은 스티커(줄의 표시) |
| `shadow-overlay` | `0 4px 16px ink/14%` | 토스트 |
| `shadow-xl` | `0 12px 32px ink/20%` | 대화상자. vivid 역할 이름에 나봄로그 값을 쓴다 |

## 0.10 모션 길이

| token | 값 | 쓰는 곳 |
|---|---|---|
| `duration-instant` | 100ms | 누름의 면 |
| `duration-fast` | 150ms | 상태 바뀜, 나감, 토스트 |
| `duration-base` | 200ms | 들어옴, 시트, 층, 페이지 |
| `duration-slow` | 300ms | 높이·자리 바뀜 |
| `duration-moment` | 600ms | 순간 한 동작 |
| `--motion-enter` | 200ms | 페이지 전환 길이. vivid 구현의 토큰이지만 DTCG ledger에는 없다 |
| `--motion-exit` | 150ms | 떠나는 페이지의 페이드 |
| `--motion-fade` | 150ms | 이동을 줄인 페이지와 오버레이의 페이드 |
| `ease-enter` | `cubic-bezier(0.2, 0, 0, 1)` | 들어옴 |
| `ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | 나감 |

스프링은 `motion`이 숫자로 받으므로 `shared/ui/motion/tokens.ts`의 `SPRINGS`(`press`, `settle`, `pop`)에 있다. 값은 기기에서 맞출 시작값이다. 넘치는 `pop`은 스티커 붙기 같은 순간만 쓴다. 규칙과 이름 있는 움직임은 [02-motion.md](02-motion.md)에 있다.

## 0.11 종이

`body`의 바탕은 `background` 한 색이다. 종이결 타일은 없다. 연필 선은 `border`다. 머리줄에도 테이프를 두지 않는다.

## 0.12 검사

브라우저 없이 CSS와 소스를 읽어 `tools/arch-check`가 본다(`bun run check:arch`). 일부러 어긴 입력이 실제로 실패하는지는 `tools/test/tokens.test.ts`, `tools/test/design-themes.test.ts`, `tools/test/design-shape-color.test.ts`가 본다.

| 규칙 | 보는 것 |
|---|---|
| `token-parity` | `tokens.css`와 `product.css`의 `:root`와 `.dark`에 같은 이름이 있다. `palette.css`는 테마가 없어 대상이 아니다 |
| `token-contrast` | 위 "대비"의 쌍이 두 테마에서 기준을 넘는다 |
| `no-retired-token` | `page`, `info`, `scrim`에서 만든 폐기된 Tailwind 클래스와 CSS 변수 참조가 소스에 남지 않는다 |
| `token-scale` | 색마다 단계가 다 있고, 밝기가 단계 순서로 내려가고, 모든 값이 sRGB 안에 있다 |
| `no-raw-color` | 세 token 파일 밖의 색 값 금지. 주석은 값이 아니다 |
| `no-primitive-color` | `shared/ui`와 화면의 클래스·`var()`에서 팔레트 단계와 Tailwind 색 이름 금지 |
| `radius-roles` | 화면 코드의 모서리는 `none`, `full`, 역할 이름 넷 |
| `date-colour-roles` | 공휴일·토요일 색은 날짜와 요일을 표시하는 달력 요소에서만 쓴다 |
| `row-colour-roles` | 일정·루틴 줄에 날짜색과 오류색을 쓰지 않는다 |
| `error-colour-roles` | 화면의 오류색은 알림, 상태, 거절 표시에만 쓴다 |
| `filled-destructive` | 채운 삭제색은 공통 확인 창에서만 쓴다 |
| `ui-token-consistency` | CSS와 모션·클래스 병합의 토큰 이름, 테마별 초록과 탭 바, 감정 칸의 색 차이를 확인한다 |

- `app.design.08`: `radius-roles`, `no-primitive-color`와 날짜·줄·오류·삭제 색 규칙을 적용한다. `design-screens-dom.test.tsx`에서 월 격자·탭·머리줄의 모서리를 확인한다. `design-shape-color.test.ts`는 금지한 입력의 파일과 줄을 확인한다.
- `app.design.10`: `token-contrast`, `token-parity`, `ui-token-consistency`로 두 테마의 대비와 초록 단계를 확인한다. `design-targets-dom.test.tsx`에서 44px 터치 영역을 확인한다. `design-themes.test.ts`는 대비와 토큰을 일부러 어긴 경우를 확인한다.
- `app.design.12`: `web-headless-dependencies`, `headless-base`, `one-animation-library`로 Radix 사용과 제외한 라이브러리의 재도입을 검사한다. 사용자가 공통 UI를 조작하는 흐름은 `design-base-dom.test.tsx`에 남겨 뒀다.

주석은 코드가 아니다. 블록 주석은 지우고 `//` 뒤는 버린 줄을 읽는다.
