Feature: app checks
  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:skeleton.F1
  @app.checks.01
  Scenario: 깨끗한 checkout에서 bun run check가 모든 검사를 돌리고 통과한다
    Given 깨끗한 checkout이다
    When 개발자가 bun run check를 돌린다
    Then 타입, oxlint, oxfmt, 600줄 제한, 의존 방향, 아키텍처 규칙, 생성물 대조가 모두 통과하고 exit 0이다

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F1
  @app.checks.02
  Scenario: 설정되지 않은 검사는 그 이름을 대며 실패한다
    Given package.json에 어떤 검사의 script가 없다
    When 개발자가 bun run check를 돌린다
    Then 설정되지 않은 검사의 이름을 대며 exit 1이다
    And 나머지 검사는 그대로 돈다

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F1
  @app.checks.03
  Scenario: 600줄을 넘는 source 파일은 파일 이름을 대며 실패한다
    Given 어떤 source 파일이 601줄이다
    When 개발자가 bun run check:arch를 돌린다
    Then max-file-lines가 그 파일의 경로와 줄 수를 대며 exit 1이다

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F1
  @app.checks.04
  Scenario: lockfile에 workerd나 miniflare가 둘 이상이면 실패한다
    Given bun.lock에 workerd가 두 버전이다
    When 개발자가 bun run check:workerd를 돌린다
    Then 두 버전을 대며 exit 1이다
