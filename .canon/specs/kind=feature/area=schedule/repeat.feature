Feature: schedule repeat
  # canon: {"schema":1,"at":"2026-11-25T15:19:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}

  # canon: {"schema":1,"at":"2026-11-25T15:19:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:monthly-repeat.F1
  @schedule.repeat.01
  Scenario: 31일 반복은 짧은 달 말일에 나타나고 말일 반복과 구분된다
    Given 31일, 30일, 말일 반복이 있다
    When 2월 4월 5월을 펼친다
    Then 31일 반복의 2월은 말일이고 4월은 30일이며 30일 반복의 5월은 30일이고 말일 반복의 5월은 31일이다

  # canon: {"schema":1,"at":"2026-11-25T15:19:48Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:monthly-repeat.F1
  @schedule.repeat.02
  Scenario: 일을 고르지 않은 반복은 만들어지지 않는다
    Given 반복을 만든다
    When rule 없이 보낸다
    Then 400 INPUT_INVALID이고 반복이 생기지 않는다

  # canon: {"schema":1,"at":"2026-11-25T15:19:48Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:monthly-repeat.F2
  @schedule.repeat.03
  Scenario: 시작일 이전에는 회차가 없다
    Given 11월에 시작한 반복이 있다
    When 10월을 펼친다
    Then 회차가 없다

  # canon: {"schema":1,"at":"2026-11-25T15:19:48Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:monthly-repeat.F3
  @schedule.repeat.04
  Scenario: 회차 하나를 함으로 바꾸면 그 회차만 바뀐다
    Given 매월 반복이 있다
    When 한 회차를 함으로 바꾼다
    Then 그 회차만 함이고 다른 회차는 안함이다

  # canon: {"schema":1,"at":"2026-11-25T15:19:48Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:monthly-repeat.F3
  @schedule.repeat.05
  Scenario: 회차를 미루면 원래 자리에 흔적이 남고 단건 일정이 생기며 규칙은 그대로다
    Given 매월 반복이 있다
    When 한 회차를 미루고 되돌린다
    Then 흔적과 단건 일정이 생기고 규칙은 그대로이며 되돌리면 회차가 다시 열린다

  # canon: {"schema":1,"at":"2026-11-25T15:19:49Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:monthly-repeat.F4
  @schedule.repeat.06
  Scenario: 이 날만 삭제하면 그 회차만 사라진다
    Given 매월 반복이 있다
    When 한 회차를 이 날만 삭제한다
    Then 그 회차만 빠지고 다른 회차와 규칙은 그대로다

  # canon: {"schema":1,"at":"2026-11-25T15:19:49Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:monthly-repeat.F4
  @schedule.repeat.07
  Scenario: 전체 삭제는 어제까지 남기고 오늘 회차는 함이나 미룸이면 남는다
    Given 오늘 회차를 함으로 바꾼 반복과 아무것도 안 한 반복이 있다
    When 각각 전체 삭제한다
    Then 지난 회차와 기록은 남고 함인 오늘 회차는 남으며 아닌 반복의 오늘 회차는 사라진다

  # canon: {"schema":1,"at":"2026-11-25T15:19:49Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:monthly-repeat.F4
  @schedule.repeat.08
  Scenario: 이미 지운 반복을 다시 지우면 404다
    Given 이미 전체 삭제한 반복이 있다
    When 다시 삭제한다
    Then 404 PLAN_SERIES_NOT_FOUND다

  # canon: {"schema":1,"at":"2026-11-25T15:19:49Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:monthly-repeat.F3
  @schedule.repeat.09
  Scenario: 규칙이 만들지 않는 날의 회차는 404다
    Given 매월 반복이 있다
    When 반복이 없는 날을 함으로 바꾼다
    Then 404 PLAN_SERIES_NOT_FOUND다

  # canon: {"schema":1,"at":"2026-11-25T15:30:35Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:monthly-repeat.F4
  @schedule.repeat.10
  Scenario: 끝난 반복의 손대지 않은 회차는 회차가 아니다
    Given 전체 삭제한 반복이 있다
    When 어제까지 끝난 뒤의 손대지 않은 날을 함으로 바꾼다
    Then 404 PLAN_SERIES_NOT_FOUND다

  # canon: {"schema":1,"at":"2026-11-25T15:30:35Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:monthly-repeat.F4
  @schedule.repeat.11
  Scenario: 전체 삭제해도 오늘 이후에 미리 함으로 바꾼 회차는 그 회차만 남는다
    Given 오늘 이후 회차 하나를 미리 함으로 바꿔 둔 반복이 있다
    When 전체 삭제한다
    Then 그 회차만 남고 사이의 손대지 않은 회차는 사라진다
