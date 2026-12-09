---
kind: chore
---

# 문서·계층·QA·테스트 표준 적용

## Intent

팀 표준 감사에서 맡은 계층, 팩, 데이터 문서, 글쓰기, CLI, QA, 테스트 항목을 정리한다.

## Category

refactor

## Invariants

==**앱과 CLI 동작, 화면 문구, 사용자 데이터를 바꾸지 않는다.**== 사용자가 확인할 수 있는 동작을 검증하는 테스트는 유지한다.

## Checks

==**팩 검사, `bun run check`, `bun run test -- --maxWorkers=1`, `canon gate check`를 실행한다.**== 공개 main에 이미 있던 지적과 이번 변경에서 생긴 지적을 구분한다.

## Out of scope

`package.json`, CI workflow, 사진 읽기 경로, PR 생성과 배포는 범위에 넣지 않는다.

Approved: journey 2026-12-09T03:46:33Z — "clean plan review: round 1 approve, no open blocker (review 01M9CE9VYRA9CKMW9RY88047R0)" (delegated to orchestrator nabom-owner under policy sha256:34e79fc08e73ab6924bafec81f0eb51c6ff12b20e7b18a0ef0eea3542122e881 after review 01M9CE9VYRA9CKMW9RY88047R0) (code tree 55783d36816cc660df7a32e99855c39ce9597482) (brief sha256:6f607e90d10d511c30f9b766ab2a6c65200128830c62cd8e3d84ca92f3a35137)
