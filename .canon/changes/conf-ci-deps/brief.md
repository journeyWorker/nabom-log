---
kind: chore
---

# CI와 의존성 표준 맞추기

## Intent

나봄로그의 공개 저장소에서 툴체인, CI, 의존성 설정을 `stack-standard` 1.2.0에 맞춘다.

## Category

ci

## Invariants

- 사용자 흐름, 화면 문구, 제품 코드와 데이터는 그대로 둔다.
- Bun과 Node 버전은 루트 매니페스트에서 읽는다. 의존성 버전 범위는 루트 카탈로그에 적고 설치 버전은 lockfile로 고정한다.
- 공개 CI에는 비밀이나 사내 레지스트리가 필요하지 않다.

## Checks

- 새 샌드박스 체크아웃에서 `bun install --frozen-lockfile`과 `bun run check`가 통과한다.
- `actionlint`로 워크플로를 확인한다. 외부 action은 SHA와 태그 주석을 붙이고, Bun 패키지 캐시와 의존성 취약점 검사를 둔다.

## Out of scope

- 공개 전인 `journeyWorker/ci` 공용 워크플로와 Renovate preset은 연결하지 않는다. 로컬 Renovate 설정은 쓸 수 있는 공개 preset만 참조한다.
- PR 개설, 머지, 배포는 오케스트레이터가 맡는다.

Approved: journey 2026-12-09T03:45:49Z — "clean plan review: round 1 approve, no open blocker (review 01M9CE84TW95GJ82SCMMBCM48B)" (delegated to orchestrator nabom-owner under policy sha256:34e79fc08e73ab6924bafec81f0eb51c6ff12b20e7b18a0ef0eea3542122e881 after review 01M9CE84TW95GJ82SCMMBCM48B) (code tree 69450d77556bee3fa65546bef1a68c5659fd1756) (brief sha256:cfe8e165925d56ea82e30198e469cb34269879d7763530dd00e0e47422a34de9)
