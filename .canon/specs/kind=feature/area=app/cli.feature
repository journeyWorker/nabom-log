Feature: app cli
  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:skeleton.F4
  @app.cli.01
  Scenario: nabom status --json이 HTTP와 같은 envelope의 data를 준다
    Given dev Worker가 떠 있다
    When 개발자가 nabom status --json을 돌린다
    Then HTTP의 GET /v1/status와 같은 data가 atip envelope으로 오고 exit 0이다

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F4
  @app.cli.02
  Scenario: 잘못된 옵션은 USAGE 에러와 exit 2다
    Given nabom CLI가 있다
    When 개발자가 없는 옵션을 넣어 nabom status --nope --json을 돌린다
    Then error.code가 USAGE인 envelope이 오고 exit 2다

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:skeleton.F4
  @app.cli.03
  Scenario: atip check L1이 nabom에 대해 통과한다
    Given nabom 바이너리와 fixture가 있다
    When atip check를 L1, contract 1.6으로 돌린다
    Then 검사한 MUST가 모두 통과하고 exit 0이다
