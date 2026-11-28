Feature: schedule move
  # canon: {"schema":1,"at":"2026-11-25T15:19:42Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}

  # canon: {"schema":1,"at":"2026-11-25T15:19:42Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:schedule-status.F1
  @schedule.move.01
  Scenario: 오늘 일정을 내일로 미루면 흔적이 남고 내일에 안함 일정이 생긴다
    Given 오늘 일정이 있다
    When 내일을 목적지로 미룬다
    Then 원래 일정에 movedTo가 남고 내일에 안함 일정이 생기며 ItemMoved 사건이 change로 쌓인다

  # canon: {"schema":1,"at":"2026-11-25T15:19:42Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:schedule-status.F1
  @schedule.move.02
  Scenario: 미룬 직후 되돌리기는 바로잡은 기록으로 쌓이고 흔적이 남지 않는다
    Given 방금 미룬 일정이 있다
    When correction으로 미룸을 되돌린다
    Then 일정이 원래대로 돌아오고 옮겨진 일정이 사라지며 MoveChainReverted가 correction으로 쌓인다

  # canon: {"schema":1,"at":"2026-11-25T15:19:42Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:schedule-status.F1
  @schedule.move.03
  Scenario: 지난 날이나 같은 날로는 미룰 수 없다
    Given 오늘 일정이 있다
    When 어제나 같은 날을 목적지로 미룬다
    Then 400 INPUT_INVALID이고 error.field가 /to이며 아무것도 바뀌지 않는다

  # canon: {"schema":1,"at":"2026-11-25T15:19:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:schedule-status.F2
  @schedule.move.04
  Scenario: 세 번 미룬 일은 거친 날짜마다 흔적이 있고 끝 일정 하나만 열려 있다
    Given 일정을 세 번 미룬다
    When 그 달을 읽는다
    Then 거친 날짜마다 movedTo가 있고 안 미뤄진 일정은 끝 하나뿐이다

  # canon: {"schema":1,"at":"2026-11-25T15:19:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:schedule-status.F2
  @schedule.move.05
  Scenario: 이미 지워진 일정을 미루면 404다
    Given 지워진 일정의 id가 있다
    When 그 일정을 미룬다
    Then 404 PLAN_ITEM_NOT_FOUND다

  # canon: {"schema":1,"at":"2026-11-25T15:19:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:schedule-status.F3
  @schedule.move.06
  Scenario: 끝이 안함이면 미룸 취소로 체인 전체가 돌아오고 기록은 남는다
    Given 여러 번 미룬 일의 끝이 안함이다
    When 원래 일정에서 미룸을 취소한다
    Then 원래 일정에 흔적이 없고 옮겨진 일정은 모두 사라지며 journal에 사건이 남는다

  # canon: {"schema":1,"at":"2026-11-25T15:19:44Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:schedule-status.F3
  @schedule.move.07
  Scenario: 끝이 함이면 미룸 취소는 거절되고 아무것도 바뀌지 않는다
    Given 미룬 일의 끝이 함이다
    When 미룸을 취소한다
    Then 409 PLAN_ITEM_CONFLICT이고 흔적과 옮겨진 일정이 그대로다

  # canon: {"schema":1,"at":"2026-11-25T15:19:44Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:schedule-status.F4
  @schedule.move.08
  Scenario: 옮겨진 일정은 원래 날짜를 알고 같은 날 요청은 거절된다
    Given 일정을 미뤘다
    When 옮겨진 일정을 읽고 같은 날로 다시 미룬다
    Then movedFrom과 chainRootOn이 원래 날짜이고 같은 날 요청은 400이다

  # canon: {"schema":1,"at":"2026-11-25T15:30:35Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:schedule-status.F2
  @schedule.move.09
  Scenario: 이미 미룬 원본은 지울 수 없다
    Given 미룬 일의 원래 일정이 있다
    When 원래 일정을 삭제한다
    Then 409 PLAN_ITEM_CONFLICT이고 체인이 그대로다
