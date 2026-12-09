---
kind: chore
---

# vivid-ui 공개 패키지 도입

## Intent

단두대 #617에 따라 나봄로그에 공개 npm의 `@journeykit/vivid-ui` 4.75.0을 도입한다. D141과 ADR 0011 결정 6의 조건에 따라 공개 CI에서 고정 버전 설치와 설치된 CLI 실행을 확인한 뒤 디자인 적합성 감사 항목을 닫는다.

## Category

dependency

## Invariants

- ==**공개 패키지를 설치해 검사에 쓰고, 제품의 화면과 동작은 유지한다.**==
- 루트 catalog의 `@vivid/ui`를 `npm:@journeykit/vivid-ui@^4.75.0`으로 등록한다. 루트 `devDependencies`에서 `@vivid/ui`를 `catalog:`로 참조하고 lockfile은 4.75.0을 고정한다. 별도 registry·인증 토큰 줄이나 공개 npm 외 lockfile URL이 없어야 한다.
- CLI 전용 개발 의존성이다. React Aria 등 필수 peer 설치는 허용한다. dependency-cruiser forbidden 규칙으로 앱의 `@vivid/ui`, `@journeykit/vivid-ui`, `react-aria`, `react-aria-components`, `react-stately` import를 막는다. `headless-base` 문서에도 이 범위를 적는다.
- npm에는 DTCG가 없다. 대조 스크립트의 `REF`와 ADR 0011 결정 10 링크를 4.75.0 커밋으로 함께 고친다. 인증된 `gh api`를 쓰는 수동 검사로 유지한다. 공개 CI 호출과 ledger 사본은 없다.
- D141과 ADR 0011 결정 6에 공개 발행, 공개 CI 설치·CLI 실행, 0픽셀 차이 조건을 적는다. ADR 0011 머리말, ADR 0001 vivid lint 행, 아키텍처 본문과 표, 리뷰 프로필도 갱신한다.

Source: 루트 `package.json`의 `devDependencies`, `registry.npmjs.org`, 단두대 #617, [4.75.0 DTCG ledger](https://github.com/KantoRegion/vivid-ui/blob/2424aa770087a4d76fbfc80a59b3c28f1b1d1375/docs/tokens/ledger.tokens.json), `docs/architecture/adr/0001-layers-and-lint.md`, `docs/architecture/architecture.md`, `docs/architecture/architecture-tables.json`, `docs/architecture/architecture-tables.gen.md`, `review-profile.md`.

## Checks

- ==**공개 CI에서 인증 없이 4.75.0을 설치하고 설치된 CLI를 실행해야 한다.**==
- `CI`의 `check` job에서 frozen 설치 직후 `Verify installed vivid CLI` step을 둔다. 로컬 `vivid --version`은 `vivid 4.75.0`, `vivid lint --self-test`는 종료 코드 0을 요구한다. 공개 CI 로그로 확인한다.
- 샌드박스에서 `bun install --frozen-lockfile`, `bun run check`, `bun run test`, `bun audit --audit-level=high`, 웹 프로덕션 빌드를 실행한다. 전후 빌드 산출물을 상대 경로별 SHA-256으로 비교한다.
- `vivid lint apps/web/src --json`은 기존 지적에 따른 종료 코드 1을 예상한다. 파일, 지적, 종료 코드를 남긴다.
- 임시 Playwright와 Chromium으로 dev URL 5개를 phone 라이트·다크에서 `vivid audit`한다. 의존성은 추가하지 않는다. 결과와 종료 코드, 또는 막힌 원인과 미검사 경로를 남기면 이 검사 요건을 충족한다.
- 원격 Android Chrome `desk-journey-emu-phone-4c49`를 잠근다. 또뚱이 QA 데이터와 `2026-12-09T01:00:00+09:00`을 고정한다. 411 CSS px, 1080×1857px로 할 일·하루·캘린더·사진첩·설정·시간표를 찍는다. 양쪽 커밋의 전체 SHA와 기기·시각·크기를 기록한다. 빌드 해시와 별도로 라이트·다크 12쌍에서 허용 오차 0, 차이 0픽셀을 확인한다.

Source: `.github/workflows/ci.yml`. NAS `projects/nabom-log/2026-12-09-vivid-install/`에 `build-hashes.json`, `vivid-lint.json`, `vivid-audit.json`, `pixel-diff.json`, 전후 원본 PNG를 둔다.

## Out of scope

- vivid 기본 테마나 UI 컴포넌트로 교체, 기존 lint·audit 지적에 대한 화면 변경, 배포. 승인 전에 구현하거나 Canon evidence를 기록하지 않는다.
