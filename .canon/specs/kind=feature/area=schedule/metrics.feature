Feature: schedule metrics
  # canon: {"schema":1,"at":"2026-11-25T15:19:44Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}

  # canon: {"schema":1,"at":"2026-11-25T15:19:44Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:schedule-status.F5
  @schedule.metrics.01
  Scenario: 미루고 다른 날 해낸 일은 원래 날짜의 분모에서 빠지고 다시 챙긴 일로 센다
    Given 일정 10개 중 2개를 미루고 그 2개를 다른 날 해냈다
    When 완료율과 다시 챙긴 일을 계산한다
    Then 원래 날짜의 분모는 8이고 다시 챙긴 일은 2다

  # canon: {"schema":1,"at":"2026-11-25T15:19:44Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:schedule-status.F5
  @schedule.metrics.02
  Scenario: 언젠가에 둔 일은 분모에도 다시 챙긴 일에도 들어가지 않는다
    Given 일정을 언젠가로 미뤘다
    When 계산한다
    Then 그 일은 어느 쪽에도 세지 않는다
