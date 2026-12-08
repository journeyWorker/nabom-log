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

Approved: journey 2026-12-08T15:43:49Z — "그니까 규격을 6시까지 최종안을 다 뽑고 오너 전원이 병렬로 고쳐서 10시까지 끝내." (relayed by orchestrator nabom-owner via buzz) (code tree 60cd8a034dcef6000e11b7e64cef485291fc2121) (brief sha256:6f607e90d10d511c30f9b766ab2a6c65200128830c62cd8e3d84ca92f3a35137)
