Feature: app plugins
  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:skeleton.F6
  @app.plugins.01
  Scenario: setup에서 plugin 하나를 빼면 그 route와 명령이 사라진다
    Given setup과 plugins 배열에 시험용 plugin이 있다
    When setup과 배열에서 그 plugin을 뺀다
    Then HTTP route는 404가 되고 CLI의 그 명령과 spec에서 그 operation이 사라진다

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F6
  @app.plugins.02
  Scenario: setup과 plugins 배열이 어긋나면 compile되지 않는다
    Given setup에는 plugin이 있다
    When plugins 배열에서만 그 plugin을 뺀다
    Then tsc가 그 어긋남으로 실패한다
