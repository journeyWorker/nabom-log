---
kind: chore
waive:
  - rule: prose.ko-ending
    section: intent
    reason: "승상 원문 인용이라 끝맺음을 고치지 않는다"
    match: "병렬"
---

# CI 테스트 시간을 줄인다: 실제 Chrome 테스트를 따로 돌리고, 병렬 실행은 러너 코어에 맞춘다

Source: 승상 지시 2026-11-28(CI 2,000분 소진 뒤), `.github/workflows/ci.yml`, `vite.config.ts`.

## Intent

CI 무료 분량 2,000분이 다 찼다. 승상은 "병렬처리하고. 노드를 늘리는게 아니라 … e2e는 매번 하지말고", 이어서 "vitest 면 vitest 로 병렬처리하고 여튼간에 병렬로하라는거지"라고 했다. 지금 테스트는 vitest이고 파일끼리는 이미 병렬이다. 한 잡이 15~25분 걸리는 까닭은 직렬이어서가 아니라 비공개 저장소의 ubuntu-latest가 2 vCPU라서 테스트 1,219개가 CPU를 다 쓰기 때문이다. 이 일은 테스트 러너를 바꾸지 않고, 실제 Chrome을 띄우는 테스트를 PR 검사에서 빼 별도 잡으로 돌리고, 코어가 모자랄 때 시간 맞추기에 걸려 흔들리는 대기 시간을 늘린다. 화면이 하는 일은 그대로다.

## Category

build

## Invariants

- 화면, API, CLI가 하는 일은 그대로다. 바뀌는 것은 테스트를 도는 방법과 CI 구성뿐이다.
- 시나리오와 테스트 이름은 그대로다. 실제 Chrome 테스트는 `*-browser.test.ts` 파일에 있고, `app-pwa.test.ts`의 `app.pwa.10`만 `app-pwa-browser.test.ts`로 옮긴다.
- `bun run test`는 `*-browser.test.ts`를 뺀 전부를 돈다. `bun run test:e2e`는 그 파일들만 돈다. `bun run evidence:refresh`는 둘 다 돌고 시나리오 증거는 지금처럼 전체 실행 하나에서 만들어진다.
- Chrome 테스트 잡은 밤 검사, 수동 실행, 그리고 앱 껍데기·저장소·빌드·실험 도구가 바뀐 PR과 main push에서 돈다. 그 밖의 PR에서는 건너뛴다.
- 병렬로 막는 공유 자원은 없다. 임시 폴더, 포트, Chrome 프로필, Miniflare 상태는 테스트마다 따로이고, 같은 폴더를 쓰는 Paraglide 컴파일은 같은 내용이면 파일을 다시 쓰지 않는다.
- 이중 경로, 옛 스크립트, 하위호환을 남기지 않는다.

## Checks

- ==**`bun run test` 1,184개, `bun run test:e2e` 35개가 모두 통과한다.**==
- 코어가 모자란 기계에서 흔들리던 대기(`findBy`, `waitFor`)는 5초까지 기다린다. 그래도 흔들리는 실시간 의존 테스트는 목록으로 남긴다.
- 변경 전후 CPU 시간과 CI 시간을 견준다.

## Out of scope

- 테스트 러너를 `bun test`로 바꾸는 일(1,200개 중 jsdom, MSW, 가짜 시계 대응이 필요해 비용이 크고 얻는 것이 작다).
- main push의 테스트 생략, 캐시, `isolate: false` 같은 추가 단축은 따로 정한다.
