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
- 루트 catalog에 `"@vivid/ui": "npm:@journeykit/vivid-ui@^4.75.0"`을 추가한다. 도구에서는 `@vivid/ui` 이름을 유지하고 lockfile에서 4.75.0을 고정한다. vivid 때문에 추가한 사내 레지스트리 설정이 있으면 제거한다.
- 공개 CI에서 인증 없이 `bun install --frozen-lockfile`로 설치하고 설치한 `vivid` CLI를 실행한다. 기존 디자인 검사 결과는 기록하되 이 작업에서 디자인을 바꿔 지적을 없애지 않는다.
- 4.75.0 npm tarball에는 DTCG 파일이 없다. 토큰 이름을 대조할 때만 기존 수동 스크립트에서 인증된 `gh api`로 4.75.0 태그 커밋의 ledger를 읽는다. 공개 CI에서는 비공개 저장소를 조회하지 않으며 ledger 사본도 추가하지 않는다.
- 제품의 CSS 값, 화면 구성, 문구, 동작과 `shared/ui` 부품을 유지한다. D141과 ADR 0011에는 실제 도입 범위와 확인 조건을 적는다.

Source: `package.json`, 단두대 #617, [4.75.0 소스의 DTCG ledger](https://github.com/KantoRegion/vivid-ui/blob/2424aa770087a4d76fbfc80a59b3c28f1b1d1375/docs/tokens/ledger.tokens.json).

## Checks

- ==**공개 CI에서 인증 없이 4.75.0을 설치하고 설치된 `vivid` CLI를 실행해야 감사 항목을 닫을 수 있다.**==
- 샌드박스의 깨끗한 checkout에서 공개 레지스트리로 `bun install --frozen-lockfile`과 `bun run check`를 실행한다. 공개 CI에서는 같은 frozen 설치 후 `vivid lint --self-test`로 설치된 CLI와 검사 규칙이 작동하는지 확인한다.
- 설치된 `vivid lint`와 `vivid audit`을 실행한다. 검사 범위, 지적 건수, 종료 코드와 미검사 항목을 기록한다.
- 잠근 원격 Android Chrome에서 또뚱이 QA 데이터와 고정 시각으로 할 일, 하루, 캘린더, 사진첩, 설정, 시간표를 전후 비교한다. 라이트·다크 모두 0픽셀 차이가 인수 기준이다. 재촬영에서도 차이가 남으면 수치를 그대로 남기고 통과로 처리하지 않는다.

Source: 원본 캡처와 비교 결과는 NAS `projects/nabom-log/2026-12-09-conf-design/`에 둔다.

## Out of scope

- vivid 기본 테마나 UI 컴포넌트로 교체, 기존 lint·audit 지적에 대한 화면 변경, 배포. 승인 전에 구현하거나 Canon evidence를 기록하지 않는다.
