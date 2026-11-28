Feature: schedule contract
  # canon: {"schema":1,"at":"2026-11-25T16:36:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T16:36:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:schedule-status.F3
  @schedule.contract.01
  Scenario: 거절된 일정 변경은 이유를 담아 화면이 문장을 고를 수 있다
    Given 이미 함인 일정과 옮겨진 일정이 있다
    When 다시 함으로 하고 다시 옮긴다
    Then 409의 details.reason이 done과 moved다

  # canon: {"schema":1,"at":"2026-11-25T16:36:48Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:schedule-crud.F1
  @schedule.contract.02
  Scenario: 언젠가 일정이 끼어 있어도 정렬 기본값과 쪽 나누기가 빠짐없이 이어진다
    Given 날짜 일정과 언젠가 일정이 섞여 있다
    When 한 건씩 끝까지 읽는다
    Then 모든 일정이 한 번씩 나온다
