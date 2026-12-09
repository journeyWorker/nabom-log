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
- `arch-check`의 텍스트 규칙으로 앱 CSS에서 `@vivid/ui`와 `@journeykit/vivid-ui`의 `@import`도 막는다. JS import 금지와 CSS import 금지에 각각 seed를 추가한다.
- npm에는 DTCG가 없다. 대조 스크립트의 `REF`와 ADR 0011 결정 10 링크를 4.75.0 커밋으로 함께 고친다. 인증된 `gh api`를 쓰는 수동 검사로 유지한다. 공개 CI 호출과 ledger 사본은 없다.
- D141과 ADR 0011 결정 6에 공개 발행, 공개 CI 설치·CLI 실행, 0픽셀 차이 조건을 적는다. ADR 0011 머리말, ADR 0001 vivid lint 행, 아키텍처 본문과 표, 리뷰 프로필도 갱신한다.

Source: 루트 `package.json`의 `devDependencies`, `registry.npmjs.org`, 단두대 #617, [4.75.0 DTCG ledger](https://github.com/KantoRegion/vivid-ui/blob/2424aa770087a4d76fbfc80a59b3c28f1b1d1375/docs/tokens/ledger.tokens.json), `docs/architecture/adr/0001-layers-and-lint.md`, `docs/architecture/architecture.md`, `docs/architecture/architecture-tables.json`, `docs/architecture/architecture-tables.gen.md`, `review-profile.md`.

## Checks

- ==**공개 CI에서 인증 없이 4.75.0을 설치하고 설치된 CLI를 실행해야 한다.**==
- `CI`의 `check` job에서 frozen 설치 직후 `Verify installed vivid CLI` step을 둔다. `bun run vivid --version`은 `vivid 4.75.0`, `bun run vivid lint --self-test`는 종료 코드 0을 요구한다. 공개 CI 로그로 확인한다.
- 샌드박스에서 `bun install --frozen-lockfile`, `bun run check`, `bun run check:seeded`, `bun run test`, `bun audit --audit-level=high`, 웹 프로덕션 빌드를 실행한다.
- 새 forbidden 규칙에 seed를 추가한다. `headless-base`를 확장하면 기존 테스트의 seed 목록도 갱신한다.
- `vivid lint apps/web/src --json`은 기존 지적에 따른 종료 코드 1을 예상한다. 파일, 지적, 종료 코드를 남기고 남은 지적 건수를 D141에 적는다.
- 임시 Playwright와 Chromium으로 dev 서버의 `/someday`, `/day`, `/calendar`, `/album`, `/settings`를 phone 라이트·다크에서 `vivid audit`한다. 의존성은 추가하지 않는다. 결과와 종료 코드, 또는 막힌 원인과 미검사 경로를 남기면 이 검사 요건을 충족한다.
- 수동 DTCG 대조 결과에 일치·나봄만·vivid만·전체 경로 수를 남긴다. 4.75.0 기준은 각각 41·70·52·199다.

Source: `.github/workflows/ci.yml`, `tools/seeded/seeds-depcruise.ts`, `tools/test/design-base.test.ts`. NAS `projects/nabom-log/2026-12-09-vivid-install/`에 `vivid-lint.json`, `vivid-audit.json`, `role-comparison.json`을 둔다.

## 전후 비교 증거

### 웹 빌드

같은 빌드 설정으로 전후 산출물을 상대 경로별 SHA-256으로 비교한다. 달라도 되는 경로는 진입 청크, HTML 진입점, 서비스 워커뿐이다. 각 빌드의 진입 청크는 각자의 `VITE_APP_BUILD` 값만 같은 문자열로 치환해 바이트 일치를 확인한다. HTML 진입점은 진입 청크의 파일 이름만 치환해 바이트 일치를 확인한다. 나머지 파일은 정규화 없이 일치해야 한다.

Source: `assets/index-*.js`, `index.html`, `sw.js`. 원본 해시, 차이 경로, 치환 후 바이트 일치 여부를 `build-hashes.json`에 둔다.

### Android 화면

원격 Android Chrome `desk-journey-emu-phone-4c49`를 잠근다. 또뚱이 QA 데이터와 `2026-12-09T01:00:00+09:00`을 고정하고 데이터·폰트·이미지가 다 뜬 뒤 찍는다. 411 CSS px에서 할 일·하루·캘린더·사진첩·설정·시간표를 라이트·다크로 비교한다. 캡처마다 실제 서빙된 진입 청크를 `BUILD <asset>`으로 남긴다.

통과하려면 `tolerance`는 0, `screens`는 화면·테마가 중복되지 않는 12쌍이어야 한다. 각 쌍의 `crop`은 `[0,0,1080,1857]`, `differentPixels`는 0이어야 한다. `baseline`과 `candidate`는 각각 40자리 Git SHA로 기록한다.

같은 빌드를 다시 찍어 대조군을 만든다. 사진첩처럼 차이가 나는 쌍은 데이터·이미지와 화면 상태를 다시 맞춰 전후를 재촬영한다. 최초 비교와 대조군 결과를 따로 남겨 차이를 해석한다. 대조군에서 재현된 차이도 0픽셀을 대신하지 않는다. 재촬영 뒤에도 차이가 남으면 미통과로 기록한다.

Source: 같은 NAS 폴더에 원본 PNG, 캡처 로그, `pixel-diff.json`, `same-build-control.json`을 둔다.

## Out of scope

- vivid 기본 테마나 UI 컴포넌트로 교체, 기존 lint·audit 지적에 대한 화면 변경, 배포. 승인 전에 구현하거나 Canon evidence를 기록하지 않는다.

Approved: journey 2026-12-09T08:46:13Z — "clean plan review: round 3 approve, no open blocker (review 01M9CZGHB3KN3G2VCRHS9DBNG4)" (delegated to orchestrator nabom-owner under policy sha256:34e79fc08e73ab6924bafec81f0eb51c6ff12b20e7b18a0ef0eea3542122e881 after review 01M9CZGHB3KN3G2VCRHS9DBNG4) (code tree c5f30e84eb494d0f0a5f397035ac4ae93b0c196e) (brief sha256:bf262bf47f269aeed6f217098c2e03554f75cecb72bdb96c087c756ba6e81851)
