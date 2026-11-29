Feature: schedule todo
  # canon: {"schema":1,"at":"2026-11-27T17:51:56Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-27T17:51:56Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:todo-tab.F2
  @schedule.todo.01
  Scenario: 할 일 셋을 날짜 없이 연달아 적으면 줄 셋이 순서대로 생기고 날짜를 묻지 않는다
    Given 로그인한 사람이 있다
    When 제목 셋을 날짜 없이 차례로 적는다
    Then 줄 셋이 적은 차례로 있고 날짜도 시간도 없으며 달에는 나오지 않는다

  # canon: {"schema":1,"at":"2026-11-27T17:51:57Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:todo-tab.F2
  @schedule.todo.02
  Scenario: 약속, 중요일정, 고정일정, 이벤트는 날짜 없이 적을 수 없고 아무것도 적히지 않는다
    Given 로그인한 사람이 있다
    When 약속, 중요일정, 고정일정, 이벤트를 날짜 없이 적는다
    Then 400 INPUT_INVALID가 /category를 가리키고 목록에도 기록에도 남지 않는다. 같은 이벤트를 날짜와 함께 적으면 생긴다

  # canon: {"schema":1,"at":"2026-11-27T17:51:58Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:todo-tab.F3
  @schedule.todo.03
  Scenario: 날짜 없는 할 일을 체크하면 날짜 없이 해낸 줄로 언젠가 목록에 남고 하루와 달에는 없다
    Given 언젠가에 할 일 둘이 있다
    When 그 가운데 하나를 체크한다
    Then 답은 같은 항목이 해낸 것이고 날짜도 옮김도 없으며 목록에 해낸 줄과 남은 줄이 있고 달에는 일정이 없다

  # canon: {"schema":1,"at":"2026-11-27T17:51:59Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:todo-tab.F3
  @schedule.todo.04
  Scenario: 해냄은 언젠가의 사건 하나로 적히고 다시 보내거나 다시 체크해도 더 적히지 않는다
    Given 언젠가에 할 일이 있다
    When 체크하고 같은 열쇠로 한 번 더, 다른 열쇠로 한 번 더 보낸다
    Then 기록에는 함이 한 번만 적히고 두 번째 답은 첫 번째와 같다

  # canon: {"schema":1,"at":"2026-11-27T17:52:00Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:todo-tab.F3
  @schedule.todo.05
  Scenario: 체크한 할 일은 계획에도 도토리에도 들지 않고 그달의 할 일 수만 늘어난다
    Given 그달에 한 일정과 못 한 일정이 있고 언젠가에 할 일이 있다
    When 그 할 일을 체크한다
    Then 계획과 한 것과 못 한 것과 도토리의 숫자는 그대로이고 체크한 달의 할 일 수가 하나 늘어난다

  # canon: {"schema":1,"at":"2026-11-27T17:52:01Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:todo-tab.F3
  @schedule.todo.06
  Scenario: 날짜에 옮겨진 할 일이나 없는 할 일은 체크할 수 없고 옛 계약의 새 id는 문에서 거절되며 아무것도 적히지 않는다
    Given 언젠가에 할 일이 있다
    When 날짜에 옮긴 것과 없는 것을 체크하고 새 id를 붙여 체크한다
    Then 옮긴 것은 409 moved이고 없는 것은 404이며 새 id를 붙이면 400이고 기록은 거절마다 늘지 않는다

  # canon: {"schema":1,"at":"2026-11-27T17:52:01Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:todo-tab.F3
  @schedule.todo.07
  Scenario: 체크를 되돌리면 같은 줄이 제자리에서 열리고 하루와 숫자에는 그 일이 없다
    Given 언젠가에 할 일 둘이 있고 뒤의 것을 체크했다
    When 체크를 되돌린다
    Then 뒤의 것이 앞의 것 다음 자리에서 열린 줄이 되고 날짜가 없으며 달에는 일정이 없고 숫자는 체크 전과 같으며 다시 체크할 수 있다

  # canon: {"schema":1,"at":"2026-11-27T17:52:02Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:todo-tab.F3
  @schedule.todo.08
  Scenario: 해낸 할 일은 날짜에 놓을 수 없고 체크를 풀면 놓을 수 있다
    Given 언젠가의 할 일을 체크했다
    When 날짜에 놓으려 하고 체크를 풀고 다시 놓는다
    Then 해낸 채로는 409 done이고 체크를 풀면 날짜에 놓인 열린 일정이 된다

  # canon: {"schema":1,"at":"2026-11-27T17:52:03Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:todo-tab.F4
  @schedule.todo.09
  Scenario: 할 일의 메모는 저장되고 버린 할 일은 다시 열면 404다
    Given 언젠가에 할 일이 있다
    When 메모를 적고 저장한 뒤 버리고 다시 고친다
    Then 메모는 목록에 읽히고 버린 뒤 고치면 404 PLAN_ITEM_NOT_FOUND다

  # canon: {"schema":1,"at":"2026-11-27T17:52:04Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:todo-tab.F6
  @schedule.todo.10
  Scenario: 날짜 있는 할 일은 일정이나 이벤트로 바뀌고 날짜 없는 것은 할 일로만 남는다
    Given 날짜 있는 할 일과 날짜 없는 할 일이 있다
    When 날짜 있는 것을 일정과 이벤트로 바꾸고 언젠가로 보내 보고 날짜 없는 것을 일정으로 바꾼다
    Then 앞의 둘은 바뀌고 일정을 언젠가로 보내는 것과 날짜 없는 것의 바꾸기는 400 INPUT_INVALID가 /category를 가리키며, 할 일을 언젠가로 미루는 것은 된다
