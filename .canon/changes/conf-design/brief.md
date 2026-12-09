---
kind: chore
---

# 나봄로그 디자인 표준 정리

## Intent

vivid-ui 4.59.1의 규칙으로 나봄로그 웹을 검사하고, 화면을 바꾸지 않는 범위에서 색상과 토큰 이름을 정리한다. ADR과 결정표에 팀 표준 및 부품 도입 조건을 적는다.

## Category

refactor

## Invariants

- 색상값, 레이아웃, 움직임, 사용자 문구와 동작을 유지한다.
- 공개 CI에서 `bun install --frozen-lockfile`로 설치할 수 있어야 한다. 사내 레지스트리 전용 의존성은 추가하지 않는다.

## Checks

- 샌드박스에서 `bun run check`와 디자인·토큰 테스트를 돌린다.
- Android Chrome의 녹색 테마에서 일정, 하루, 달력, 사진첩, 설정을 전후로 캡처해 비교한다.
- vivid lint의 전후 결과를 남기고, 모양이나 동작을 바꿔야 하는 사항은 별도로 적는다.

## Out of scope

- `@vivid/ui` 런타임 의존성 도입과 컴포넌트 재설계. 공개 CI에서 같은 버전을 설치할 수 있고 전후 화면이 일치할 때 도입한다.

Approved: journey 2026-12-09T03:46:42Z — "clean plan review: round 1 approve, no open blocker (review 01M9CEC52TK8AJ06AFBSHQRXE8)" (delegated to orchestrator nabom-owner under policy sha256:34e79fc08e73ab6924bafec81f0eb51c6ff12b20e7b18a0ef0eea3542122e881 after review 01M9CEC52TK8AJ06AFBSHQRXE8) (code tree dd2bb7cde701123b6359fd0af2b49a2e364413cb) (brief sha256:3ddbcb7597c409ec5bf60ee68f6cde05be6b477b4d056a05854a4338e200a4d2)
