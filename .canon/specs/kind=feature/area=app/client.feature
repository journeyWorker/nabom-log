Feature: app client
  # canon: {"schema":1,"at":"2026-11-25T14:48:55Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}

  # canon: {"schema":1,"at":"2026-11-25T14:48:55Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:pwa-install.F5
  @app.client.01
  Scenario: 옛 앱의 쓰기는 422 CLIENT_UNSUPPORTED로 거절된다
    Given 서버가 읽지 않는 옛 contract 버전의 앱이다
    When 쓰기를 보낸다
    Then 422 CLIENT_UNSUPPORTED이고 현재 버전은 읽힌다
