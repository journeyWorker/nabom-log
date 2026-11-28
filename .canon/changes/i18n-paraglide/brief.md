---
kind: chore
waive:
  - rule: prose.ko-ending
    section: intent
    reason: "승상 원문 인용이라 끝맺음을 고치지 않는다"
    match: "그.."
---

# 화면 문구를 Paraglide JS로 관리한다

Source: `docs/architecture/adr/0011-frontend-state.md` 결정 8, `docs/design/system/copy.md`, 승상 지시 2026-11-27.

## Intent

승상이 화면 문구를 나중에 바꾸기 쉽게 관리하라고 했다. "그.. text 문구들 나중에 바꾸기 쉽게 paraglide js 인가 그 i18n 툴 써서 관리하자" 지금은 문구가 자체 읽기 함수와 JSON 카탈로그에 있다. 이것을 Paraglide JS(inlang)로 옮긴다. 이 일은 Paraglide를 쓰지 않는다는 결정을 되돌린다. 화면이 하는 일과 보이는 글자는 그대로다.

## Category

refactor

## Invariants

- ==**화면의 모든 문구는 이전과 같은 글자로 나온다.**== 360px와 390px의 주요 화면을 옛 빌드와 견줘서 확인한다.
- 문구는 한국어 JSON 카탈로그에만 있고 코드에는 한글이 없다. 금지어 검사는 같은 카탈로그를 계속 읽는다.
- 메시지 키가 없거나 매개변수가 맞지 않으면 타입 검사가 막는다.
- 문구 컴파일은 오류를 삼키지 않는다. 컴파일이 실패하거나 키가 빠지면 전체 검사가 실패한다.
- 자체 읽기 함수와 옛 카탈로그 코드는 남기지 않는다. 하위호환과 이중 경로를 두지 않는다.
- 생성물은 커밋하지 않고 빌드와 검사 때 만든다. 생성물 대조는 API 문서와 CLI 문서만 읽는다.

## Checks

- ==**전체 테스트와 전체 검사 일곱 단계를 통과한다.**==
- 같은 화면의 텍스트가 옛 빌드와 같다.
- 번들 크기를 옛 빌드(JS 1,671,451바이트, gzip 553,968바이트)와 견준다.

## Out of scope

- 영어 등 다른 언어를 더하는 일과 언어를 고르는 화면.
- 문구 내용을 고치는 일.

Approved: 승상 2026-11-27T14:54:12Z — "승인 (2026-11-27, ask)" (relayed by orchestrator nabom-log-OCO via ask) (code tree d19d28470a441ee90673732b77d188af2299fc3b) (brief sha256:68879bbe031bc59c41758ab75f04d1545bab3c2e2c5ce3e16d291d4974ebbf59)
