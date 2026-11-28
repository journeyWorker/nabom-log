Feature: schedule someday
  # canon: {"schema":1,"at":"2026-11-25T15:19:45Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}

  # canon: {"schema":1,"at":"2026-11-25T15:19:45Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:someday-list.F2
  @schedule.someday.01
  Scenario: 언젠가 목록은 넣은 순서로 오래 기다린 일이 위에 온다
    Given 언젠가에 일을 여럿 적었다
    When placement가 someday이고 옮겨지지 않은 일을 QUERY로 읽는다
    Then 적은 순서대로 오고 날짜 없는 일정이다

  # canon: {"schema":1,"at":"2026-11-25T15:19:45Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:someday-list.F2
  @schedule.someday.02
  Scenario: 빈 제목은 언젠가에 적히지 않는다
    Given 로그인한 사람이 있다
    When 빈 제목으로 언젠가에 추가한다
    Then 400 INPUT_INVALID이고 목록이 그대로다

  # canon: {"schema":1,"at":"2026-11-25T15:19:45Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:someday-list.F1
  @schedule.someday.03
  Scenario: 일정을 언젠가로 미루면 원래 날짜와 함께 목록에 나타난다
    Given 날짜 일정이 있다
    When 언젠가로 미룬다
    Then 목록에 그 일이 chainRootOn과 movedFrom의 원래 날짜와 함께 있고 원래 날짜에는 흔적이 남는다

  # canon: {"schema":1,"at":"2026-11-25T15:19:45Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:someday-list.F3
  @schedule.someday.04
  Scenario: 날짜로 올리면 그 날에 안함 일정이 생기고 목록에서 빠진다
    Given 언젠가에 일이 있다
    When 날짜를 골라 올린다
    Then 그 날에 안함 일정이 있고 목록에서 사라지며 출처가 유지된다

  # canon: {"schema":1,"at":"2026-11-25T15:19:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:someday-list.F3
  @schedule.someday.05
  Scenario: 이미 올리거나 버린 언젠가 일은 다시 올릴 수 없다
    Given 언젠가의 일을 이미 올렸다
    When 다시 올린다
    Then 409 PLAN_ITEM_CONFLICT다

  # canon: {"schema":1,"at":"2026-11-25T15:19:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:someday-list.F4
  @schedule.someday.06
  Scenario: 버리면 목록에서 사라지고 기록은 남는다
    Given 언젠가에 일이 있다
    When 버린다
    Then 목록에서 사라지고 journal에 사건이 남는다

  # canon: {"schema":1,"at":"2026-11-25T15:19:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:someday-list.F4
  @schedule.someday.07
  Scenario: 이미 버린 일을 다시 버리면 404다
    Given 이미 버린 언젠가 일이 있다
    When 다시 버린다
    Then 404 PLAN_ITEM_NOT_FOUND다

  # canon: {"schema":1,"at":"2026-11-25T15:19:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:someday-list.F5
  @schedule.someday.08
  Scenario: 언젠가의 일은 달 조회에 나오지 않고 날짜 일정은 그대로다
    Given 언젠가에 일 3개가 있다
    When 한 달을 읽는다
    Then 그 달의 일정이 그대로다

  # canon: {"schema":1,"at":"2026-11-25T22:03:33Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:someday-list.F1
  @schedule.someday.09
  Scenario: 언젠가를 읽지 못하면 이유와 다시 시도가 보인다
    Given 서버가 언젠가의 목록에 답하지 않는다
    When 언젠가 탭을 연다
    Then 이유와 다시 시도가 보인다

  # canon: {"schema":1,"at":"2026-11-25T22:03:34Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:someday-list.F5
  @schedule.someday.10
  Scenario: 일정에서 미룬 일이 언젠가로 가면 원래 날짜의 분모에서 빠지고 언젠가에서는 세지 않는다
    Given 일정에서 미룬 일 하나가 언젠가로 갔다
    When 원래 날짜의 달 숫자와 언젠가의 목록을 본다
    Then 원래 날짜의 분모에서 빠지고 언젠가의 일은 어디에도 세지 않는다
