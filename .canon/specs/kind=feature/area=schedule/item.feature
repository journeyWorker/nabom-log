Feature: schedule item
  # canon: {"schema":1,"at":"2026-11-25T14:48:53Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}

  # canon: {"schema":1,"at":"2026-11-25T14:48:53Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:schedule-crud.F1
  @schedule.item.01
  Scenario: 제목과 카테고리로 추가하면 그 날 안함 일정이 생긴다
    Given 로그인한 사람이 있다
    When 제목과 카테고리와 날짜로 일정을 추가한다
    Then 그 날의 안함 일정이 생기고 카테고리 기본값은 할 일이다

  # canon: {"schema":1,"at":"2026-11-25T14:48:53Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:schedule-crud.F1
  @schedule.item.02
  Scenario: 빈 제목은 400으로 거절되고 일정이 생기지 않는다
    Given 로그인한 사람이 있다
    When 빈 제목이나 101자 제목으로 추가한다
    Then 400 INPUT_INVALID이고 일정이 생기지 않는다

  # canon: {"schema":1,"at":"2026-11-25T14:48:53Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:schedule-crud.F2
  @schedule.item.03
  Scenario: 앞날 일정을 함으로 바꾸면 해낸 날은 오늘이고 일찍 해냄이며 다시 누르면 안함이다
    Given 앞날 일정이 있다
    When 함으로 바꾸고 다시 안함으로 돌린다
    Then 해낸 날이 오늘이고 early가 true이며 돌리면 해낸 날과 early가 없다

  # canon: {"schema":1,"at":"2026-11-25T14:48:54Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:schedule-crud.F2
  @schedule.item.04
  Scenario: 오늘이나 지난날 일정의 해낸 날은 계획한 날이다
    Given 오늘과 지난날의 일정이 있다
    When 함으로 바꾼다
    Then 해낸 날은 각각 계획한 날이고 한 번 더 눌러도 그대로다

  # canon: {"schema":1,"at":"2026-11-25T14:48:54Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:schedule-crud.F3
  @schedule.item.05
  Scenario: 제목과 카테고리를 고치고 빈 제목은 거절된다
    Given 일정이 하나 있다
    When 제목과 카테고리를 고치거나 빈 제목, 날짜 변경을 보낸다
    Then 고친 값이 반영되고 빈 제목과 날짜 변경은 400이다

  # canon: {"schema":1,"at":"2026-11-25T14:48:54Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:schedule-crud.F4
  @schedule.item.06
  Scenario: 삭제하면 목록에서 빠지고 다시 삭제하거나 함으로 바꾸면 404다
    Given 일정이 하나 있다
    When 삭제하고 다시 삭제하거나 함으로 바꾼다
    Then 목록에서 빠지고 이후 요청은 404 PLAN_ITEM_NOT_FOUND다

  # canon: {"schema":1,"at":"2026-11-25T14:48:54Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:schedule-crud.F4
  @schedule.item.07
  Scenario: 추가·함·수정·삭제는 기록 네 줄이 순서대로 남고 다시 접어도 같다
    Given 일정을 추가·함·수정·삭제했다
    When journal을 읽고 처음부터 접는다
    Then 기록 네 줄이 순서대로 있고 접은 결과가 projection과 같다

  # canon: {"schema":1,"at":"2026-11-25T15:30:36Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:schedule-crud.F2
  @schedule.item.08
  Scenario: 기기의 오늘이 서버의 날보다 하루 넘게 앞서면 거절된다
    Given 기기의 시계가 이틀 어긋나 있다
    When 오늘을 보내 함·미루기·반복 삭제를 요청한다
    Then 400 INPUT_INVALID이고 error.field가 /today다

  # canon: {"schema":1,"at":"2026-11-26T01:31:55Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:schedule-crud.F3
  @schedule.item.09
  Scenario: 줄 상세에서 제목을 비우고 저장하면 제목 자리에 이유가 보이고 줄과 서버는 그대로다
    Given 오늘의 안함 일정의 줄 상세가 열려 있다
    When 제목을 모두 지우고 저장을 누른다
    Then 제목을 적어 달라는 이유가 제목 자리에 보이고 상세가 열린 채이며 올릴 기록도 서버가 받은 것도 없고 하루 페이지의 줄은 옛 제목 그대로다

  # canon: {"schema":1,"at":"2026-11-26T01:31:56Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:schedule-crud.F3
  @schedule.item.10
  Scenario: 서버가 새 제목을 받지 않으면 줄은 옛 제목으로 돌아오고 거절된 기록이 남는다
    Given 오늘의 안함 일정의 줄 상세가 열려 있고 서버가 이제 쓰기를 받지 않는다
    When 제목을 새로 적어 저장한다
    Then 하루 페이지로 돌아가 줄은 옛 제목이고 새 제목은 어디에도 없으며 반영하지 못한 기록 1개가 보이고 서버에는 새 제목이 없다
