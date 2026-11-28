Feature: app status
  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:skeleton.F3
  @app.status.01
  Scenario: GET /v1/status가 200과 atip envelope으로 상태를 준다
    Given dev Worker가 떠 있다
    When 누구나 GET /v1/status를 보낸다
    Then 200이고 본문이 { ok: true, data, meta }이다
    And meta에 requestId와 schemaVersion이 있다

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F3
  @app.status.02
  Scenario: 없는 경로는 atip 에러 envelope의 404다
    Given dev Worker가 떠 있다
    When 없는 경로로 요청을 보낸다
    Then 404이고 본문이 { ok: false, error, meta }인 atip 에러 envelope이다
    And error에 code, message, hint, retryable이 있다
