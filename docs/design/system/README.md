# 나봄로그 디자인 시스템

Source: `docs/design/000-decisions.md`(D1–D16, D38), `docs/design/ds-v2/`(설계 기록), `docs/design/characters/README.md`, 비공개 자료 `00-vivid-ui-lessons`. 구현은 `apps/web`이다. 이 문서들은 지금 코드가 하는 일을 적는다. 값은 `apps/web/src/app/styles/`의 세 파일에 있고, 문서는 그 값의 이유와 쓰는 법이다. 설계의 근거와 기각한 안은 `docs/design/ds-v2/`에 남아 있고 고치지 않는다. 사용자 시험이나 journey의 말로 뒤집히면 새 결정으로 대체한다.

이 문서를 읽으면 화면을 만들 때 어떤 부품과 색, 모서리, 모션을 고르는지, 어떤 규칙을 검사가 막는지 찾을 수 있다.

## 한 장 선언

종이 다이어리에 스티커를 붙이는 앱이다. 화면의 틀은 평평하고 깔끔한 웹 서비스이고, 문구류의 느낌은 스티커, 캐릭터, 해낸 순간의 움직임에만 남긴다. 아래 일곱 줄이 화면을 판단하는 기준이다. 각 줄 끝의 질문에 "예"라고 답하지 못하면 고친다.

1. **눈을 끄는 것은 층이 있다.** 채운 초록은 한 화면에 주 동작 하나다. 보조는 옅은 면, 조용한 것은 글자만, 위험한 것은 확인 창에서만 채운 빨강이다. 한 화면에 채운 초록 버튼이 둘 이상인가?
2. **모양마다 역할이 있다.** 알약과 동그라미는 사람이 누르거나 붙이는 것, 둥근 사각은 담는 것, 각진 선은 종이의 칸이다. 같은 역할에 다른 모서리가 섞였는가?
3. **색은 역할로 고른다.** 화면은 `bg-primary`를 읽고 `green-600`을 읽지 않는다. 빨강은 달력의 날짜와 오류와 삭제에만 있다. 일정과 루틴의 상태가 빨간가?
4. **머리줄은 제자리다.** 글자만 쓴 고정 막대이고 기울기, 테이프, 종이결이 없다. 스크롤과 화면 전환에 움직이는 머리줄이 있는가?
5. **자리는 고정이다.** 스티커는 칸의 같은 자리에, 꼬리표는 제목 바로 뒤에, 같은 일정은 늘 같은 기울기로 붙는다. 다시 열 때마다 바뀌는 것이 있는가?
6. **크기는 목록에서만 고른다.** 누르는 곳 44px, 주 동작 52px, 시트 버튼 64px, 표시 28px, 달력 스티커 20px. 이 목록에 없는 크기가 있는가?
7. **라벨만 두고, 되돌릴 수 있으면 묻지 않는다.** 문장은 상태와 오류에만 있고, 함과 미룸은 확인 없이 바로 되고 되돌리기를 준다. 묻지 않아도 되는 것을 묻는가? 캐릭터가 사용자를 재촉하는가?

## 문서

| 문서 | 내용 |
|---|---|
| [00-tokens.md](spec/00-tokens.md) | 팔레트 일곱 색, 역할, 대비 수치, 모서리 역할, 눈을 끄는 층, 그림자, 모션 길이, 토큰 검사 |
| [01-components.md](spec/01-components.md) | 부품 목록과 쓰는 곳, 상태, 받은 shadcn 파일에 가한 편집, 직접 만든 것, 검사 규칙, 동작이 바뀐 점, 알려진 남은 것 |
| [02-motion.md](spec/02-motion.md) | 스티커 붙기, 펜 화살표, 시트, 토스트, 층의 값과 reduced motion |
| [03-copy.md](spec/03-copy.md) | 문구 규칙 요약과 쓰는 말·피하는 말 |
| [04-assets.md](spec/04-assets.md) | SVG와 캐릭터 컷아웃, 만든 과정, 후속 작업 |
| [screens/](screens/) | 390px 화면 스크린샷. ds-v2 이전에 찍은 묶음이라 지금 모양과 다르다 |

## 코드에서 어디에 있나

| 무엇 | 어디 |
|---|---|
| 팔레트 | `apps/web/src/app/styles/palette.css`(원시 값, 테마 없음) |
| 역할과 `@theme` | `apps/web/src/app/styles/tokens.css`(색 역할 `:root`·`.dark`, 모서리·크기·그림자·모션) |
| 제품 토큰 | `apps/web/src/app/styles/product.css`(스티커, 일정 블록, 도토리) |
| 전역 규칙 | `apps/web/src/app/styles/index.css`(글꼴, `body`, 포커스, 모션 줄이기) |
| 부품 | `apps/web/src/shared/ui/`(shadcn `radix-maia`와 Avara UI로 받은 것과 만든 것. 동작은 Radix 위), `shared/ui/art/`(SVG), `shared/ui/motion/`(이름 있는 움직임) |
| 갤러리 | `/dev/gallery`(`apps/web/src/pages/gallery`, 개발 서버에만 있다) |
| 캐릭터 | `apps/web/src/shared/brand/characters/` |
| 문구 | `apps/web/messages/ko/<group>.json`을 Paraglide JS가 메시지 함수(`m.<key>()`)로 컴파일한다. 코드에 한글을 쓰지 않는다(`tools/arch-check`의 `no-raw-korean`). `spec/03-copy.md` |
| 검사 | `tools/arch-check/`, `.dependency-cruiser.cjs`, 시나리오 `.canon/specs/kind=feature/area=app/design.feature` |

## 갤러리

개발 서버(`VITE_MOCK=1 vp dev`)에서 `/dev/gallery`를 열면 `shared/ui`의 부품을 상태별로(기본, 누름, 포커스, 비활성, 진행 중, 선택됨, 오류) 밝은 테마와 어두운 테마로 볼 수 있다. 위쪽의 Light·Dark로 테마를 바꾼다. 누름과 포커스는 부품 자신의 클래스를 그 칸에 입혀 보여 주고, 부품을 실제로 눌러 볼 수도 있다. 빌드에는 갤러리가 들어가지 않고 그 주소는 없는 페이지다(`routes/dev.gallery.tsx`).
