Feature: schedule calendar
  # canon: {"schema":1,"at":"2026-11-25T15:19:50Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}

  # canon: {"schema":1,"at":"2026-11-25T15:19:50Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:monthly-repeat.F1
  @schedule.calendar.01
  Scenario: 오늘은 프로필 시간대의 날짜다
    Given UTC로는 아직 25일 16시이다
    When Asia/Seoul의 오늘을 구한다
    Then 26일이다

  # canon: {"schema":1,"at":"2026-11-25T15:23:53Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:monthly-repeat.F1
  @schedule.calendar.02
  Scenario: 없는 날짜는 날짜가 아니다
    Given 윤년이 아닌 해의 2월 29일이나 13월이 있다
    When 날짜인지 읽는다
    Then 날짜가 아니다
