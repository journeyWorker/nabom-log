# 나봄로그 디자인 리뷰 프로필

이 파일은 제품의 사실만 적는다. 기준은 vivid-ui 리뷰 루브릭(`review/v4.1.0`)이 정한다.

## 무엇을 위한 것인가

나봄로그는 한 사람을 위한 라이프로그 PWA다. Android Chrome과 iOS Safari에서 홈 화면에 설치해 390px 세로로 쓴다. 기둥은 둘이다: 자기가 세운 계획을 해낸 성취감, 오늘의 나를 돌아보는 기록(감정, 한 줄, 일기, 사진). 감성은 종이 다이어리와 스티커(아날로그, 귀여움, 동글동글)이고 주 색은 초록이다. 앱은 계획을 대신 세우거나 평가하지 않는다. 미룸은 실패가 아니라 재계획이다. 화면 언어는 한국어뿐이다.

## 제품의 디자인 시스템

J12와 critic의 "시스템과 완성도"가 읽을 기준이다.

디자인 검사에는 공개 vivid-ui 4.75.0 CLI를 쓴다. 앱 화면에는 vivid-ui 부품이나 CSS를 넣지 않는다. 제품 고유 값은 아래 문서에서 확인한다.

- 토큰: `docs/design/system/spec/00-tokens.md` (값의 원본 `apps/web/src/app/styles/tokens.css`)
- 컴포넌트와 상태: `docs/design/system/spec/01-components.md`
- 모션: `docs/design/system/spec/02-motion.md`
- 문구: `docs/design/system/spec/03-copy.md`
- 결정: `docs/design/000-decisions.md` (함=스티커 채움, 취소선 금지, 미룸=펜 화살표 흔적, 탭 이름 등)

## 사람이 하러 오는 일

1. 캘린더에서 이번 달 계획과 해낸 것을 본다(스티커 자리).
2. 하루 페이지에서 일정을 적는다.
3. 일정을 함으로 바꾼다(스티커가 붙는다).
4. 일정을 미룬다: 내일, 날짜 고르기, 언젠가 중에서 고른다. 원래 자리에 `→ 날짜` 흔적이 남는다. 5초 안에 되돌릴 수 있다.
5. 언젠가 목록에 적고, 나중에 날짜로 올린다.
6. 매월 반복 일정을 만들고, 지울 때 `이 날만` 또는 `전체`를 고른다.
7. 기능 요구나 불편을 제보한다.
8. 앱을 홈 화면에 설치한다.

## 화면

| Screen | Address | Kinds |
|---|---|---|
| 로그인 | `/login` | first-use, action |
| 캘린더(월) | `/` | data, first-use, action |
| 하루 페이지 | `/day/2026-11-24` | data, input, action |
| 언젠가 | `/someday` | data, first-use, input, action |
| 메뉴 | `/menu` | action |
| 제보 | `/feedback` | input, action |
| 내가 보낸 제안 | `/feedback/mine` | data, first-use |

상태는 주소에 `?mock=error`, `?mock=empty`, `?mock=slow`, `?mock=operator`를 붙여 연다(MSW 모킹). 정확한 경로가 다르면 앱 안 이동으로 찾는다.

## 쓰기 허용 범위

빌드는 MSW 모킹이라 실제 데이터가 없다. 모든 쓰기(일정 추가, 함, 미룸, 삭제, 제보, 초대)를 눌러도 된다.

## 빌드

- 주소: `http://localhost:5174/` (dev 서버, MSW 켜짐). 로그인은 모킹된 계정으로 들어간다.
- 감정, 사진, 성장 화면은 아직 없다(후속 증분).
- 영어 화면과 다크 테마는 없다. 1440px은 주 사용 폭이 아니다.

## 읽는 사람

한국어를 쓰는 사용자. Android 폰과 iPhone에서 쓴다. 계획을 세우고, 해내고, 돌아보는 짧은 순간에 연다.
