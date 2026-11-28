Feature: app query
  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:skeleton.F5
  @app.query.01
  Scenario: QUERY /v1/trial-items가 조건에 맞는 항목만 준다
    Given 시험 컬렉션에 이름이나 날짜가 다른 항목이 여럿 있다
    When QUERY /v1/trial-items에 { where, sort }를 보낸다
    Then 조건에 맞는 항목만 { items, nextCursor? }로 온다

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F5
  @app.query.02
  Scenario: $regex는 QUERY_INVALID 에러 envelope으로 거절된다
    Given 시험 컬렉션이 있다
    When where에 $regex를 넣어 QUERY를 보낸다
    Then 422이고 error.code가 QUERY_INVALID다
    And error.field가 그 연산자의 JSON pointer다

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F5
  @app.query.03
  Scenario: 허용되지 않은 필드는 JSON pointer와 함께 거절된다
    Given 시험 컬렉션의 registry에 없는 필드가 있다
    When where에 그 필드를 넣어 QUERY를 보낸다
    Then 422이고 error.code가 QUERY_INVALID다
    And error.field가 그 필드의 JSON pointer이고 허용하는 필드가 error.expected에 있다

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F5
  @app.query.04
  Scenario: JSON이 아닌 body는 415로 거절된다
    Given 시험 컬렉션이 있다
    When Content-Type이 application/json이 아닌 body로 QUERY를 보낸다
    Then 415이고 응답에 Accept-Query가 있다

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:skeleton.F5
  @app.query.05
  Scenario: limit과 cursor는 URL에 있고 다음 page를 이어서 준다
    Given 같은 조건에 맞는 항목이 limit보다 많다
    When QUERY를 URL의 limit과 함께 보내고 nextCursor를 URL의 cursor로 이어서 보낸다
    Then 항목이 빠지거나 겹치지 않고 차례로 온다
    And 다른 조건에 그 cursor를 쓰면 거절된다
