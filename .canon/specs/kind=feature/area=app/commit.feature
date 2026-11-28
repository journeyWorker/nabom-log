Feature: app commit
  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:skeleton.F6
  @app.commit.01
  Scenario: 같은 key로 다시 보낸 command는 저장된 결과를 받고 한 번만 적용된다
    Given command가 한 번 commit됐다
    When 같은 key와 같은 입력으로 다시 보낸다
    Then 저장된 결과가 오고 journal에 event가 하나만 있다

  # canon: {"schema":1,"at":"2026-11-25T12:53:42Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F6
  @app.commit.02
  Scenario: 같은 key에 다른 입력은 OPERATION_REUSED로 거절된다
    Given command가 한 번 commit됐다
    When 같은 key에 다른 입력으로 보낸다
    Then OPERATION_REUSED로 거절되고 아무것도 더 쓰이지 않는다

  # canon: {"schema":1,"at":"2026-11-25T12:53:42Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:skeleton.F6
  @app.commit.03
  Scenario: 같은 key의 동시 요청은 하나만 적용되고 나머지는 저장된 결과를 받는다
    Given 같은 key와 같은 입력의 요청이 동시에 여럿이다
    When 모두 commit을 시도한다
    Then journal에 event가 하나만 있고 모든 요청이 같은 결과를 받는다

  # canon: {"schema":1,"at":"2026-11-25T12:53:42Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:skeleton.F6
  @app.commit.04
  Scenario: 다른 key의 동시 요청은 재시도로 모두 적용되고 seq가 빈틈없다
    Given 같은 사람의 다른 key command가 동시에 여럿이다
    When 모두 commit을 시도한다
    Then 모두 적용되고 seq가 1부터 빈틈없이 오른다

  # canon: {"schema":1,"at":"2026-11-25T12:53:42Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F6
  @app.commit.05
  Scenario: batch가 중간에 실패하면 아무 행도 남지 않는다
    Given batch의 둘째 문장이 유일 제약에 걸린다
    When commit한다
    Then 첫 문장의 idempotency 행과 event도 남지 않는다

  # canon: {"schema":1,"at":"2026-11-25T12:53:42Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F6
  @app.commit.06
  Scenario: 기록이 지워진 뒤 89일보다 오래된 key는 OPERATION_EXPIRED로 거절된다
    Given idempotency 기록이 90일 지나 지워졌고 key가 89일보다 오래됐다
    When 그 key로 다시 보낸다
    Then 실행하지 않고 OPERATION_EXPIRED로 거절된다

  # canon: {"schema":1,"at":"2026-11-25T12:53:42Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F6
  @app.commit.07
  Scenario: 서버보다 24시간 넘게 앞선 key는 INPUT_INVALID로 거절된다
    Given key의 시각이 서버보다 24시간 넘게 앞서 있다
    When commit한다
    Then INPUT_INVALID로 거절되고 아무것도 쓰이지 않는다

  # canon: {"schema":1,"at":"2026-11-25T12:53:42Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F6
  @app.commit.08
  Scenario: journal의 UPDATE와 DELETE는 trigger가 거절한다
    Given journal에 event가 있다
    When UPDATE나 DELETE를 시도한다
    Then trigger가 journal is append-only로 거절하고 행이 그대로다
