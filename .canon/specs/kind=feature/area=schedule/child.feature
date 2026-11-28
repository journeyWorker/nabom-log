Feature: schedule child
  # canon: {"schema":1,"at":"2026-11-27T18:04:02Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-27T18:04:02Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-todos.F1
  @schedule.child.01
  Scenario: 이벤트의 준비할 일 넷을 날짜 없이 연달아 적으면 줄 넷이 순서대로 생기고 언젠가 목록에는 나오지 않는다
    Given 로그인한 사람에게 날짜 있는 이벤트가 있다
    When 그 이벤트에 딸린 할 일 넷을 날짜 없이 차례로 적고 언젠가 목록과 그 이벤트의 달을 읽는다
    Then 넷이 적은 차례로 이벤트에 딸려 읽히고 언젠가 목록에는 부모 없는 할 일만 나오며 달에는 이벤트만 있다

  # canon: {"schema":1,"at":"2026-11-27T18:04:03Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-todos.F1
  @schedule.child.02
  Scenario: 한 일정에 딸린 할 일은 쉰 개까지이고 쉰한 번째는 까닭과 함께 거절된다
    Given 이벤트에 딸린 할 일이 쉰 개 있다
    When 쉰한 번째를 적는다
    Then 400 INPUT_INVALID가 /parent를 가리키고 쉰 개는 그대로이며 다른 일정에는 새로 쉰 개까지 딸릴 수 있다

  # canon: {"schema":1,"at":"2026-11-27T18:04:04Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-todos.F1
  @schedule.child.03
  Scenario: 할 일만 딸리고 일정이나 이벤트에만 딸리며 없는 일정이나 지운 일정에는 딸리지 못한다
    Given 이벤트와 날짜 있는 할 일과 지운 일정이 있다
    When 일정이나 이벤트를 딸리게 적고 할 일이나 없는 일정, 지운 일정, 없는 반복에 딸리게 적는다
    Then 모두 400 INPUT_INVALID가 /parent를 가리키고 기록은 늘지 않는다. 같은 할 일을 부모 없이 적으면 된다

  # canon: {"schema":1,"at":"2026-11-27T18:04:04Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-todos.F2
  @schedule.child.04
  Scenario: 딸린 할 일을 체크해도 일정은 그대로이고 일정을 체크해도 딸린 할 일은 그대로다
    Given 오늘의 일정에 딸린 할 일 셋이 있다
    When 하나를 체크하고 일정을 체크하고 나머지를 체크한다
    Then 체크한 할 일은 딸린 채로 오늘 한 일로 남고 일정은 그대로 열려 있으며 일정을 체크해도 딸린 것은 그대로이고 마지막 할 일을 체크하면 일정이 함으로 남는다

  # canon: {"schema":1,"at":"2026-11-27T18:04:05Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-todos.F2
  @schedule.child.13
  Scenario: 이미 체크한 딸린 할 일을 다시 체크하거나 없는 할 일을 체크하면 거절되고 딸린 것은 그대로다
    Given 오늘 이벤트에 딸린 할 일이 있다
    When 한 번 체크하고 다시 체크하고 없는 할 일을 체크한다
    Then 두 번째는 409 reason moved이고 없는 것은 404이며 기록은 늘지 않고 딸린 할 일은 함 하나로 그대로다

  # canon: {"schema":1,"at":"2026-11-27T18:04:06Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-todos.F3
  @schedule.child.05
  Scenario: 딸린 할 일을 날짜와 시간에 따로 놓으면 일정에 딸린 채로 그날의 계획 숫자에 들어간다
    Given 이벤트에 딸린 할 일 둘이 날짜 없이 있다
    When 하나를 오늘 오후 2시에 놓고 다른 하나를 시간 없이 다른 날에 놓는다
    Then 놓인 할 일은 이벤트에 딸린 채로 그날에 시간과 함께 있고 그달의 계획 숫자는 하나 늘며 놓지 않은 것은 어느 날에도 들어가지 않는다

  # canon: {"schema":1,"at":"2026-11-27T18:04:07Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-todos.F3
  @schedule.child.06
  Scenario: 끝이 시작보다 앞선 시간, 날짜 없는 시간, 지난 날로 놓으면 거절되고 할 일은 있던 자리에 있다
    Given 이벤트에 딸린 할 일이 날짜 없이 있다
    When 끝이 시작보다 앞선 시간으로 놓고 날짜 없이 시간만 주고 지난 날에 놓는다
    Then 400 INPUT_INVALID이고 /when/end와 /to를 가리키며 기록은 늘지 않고 할 일은 언젠가에 있다

  # canon: {"schema":1,"at":"2026-11-27T18:04:08Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-todos.F6
  @schedule.child.07
  Scenario: 딸린 할 일이 있는 일정을 지우면 할 일은 지워지지 않고 같은 묶음으로 풀려 제자리에 남는다
    Given 언젠가의 할 일과 날짜에 놓은 할 일이 딸린 일정이 있다
    When 그 일정을 지우고 한 번 더 지운다
    Then 첫 번째는 일정을 지움과 딸린 것마다 풂이 한 번에 적히고 할 일은 남아 언젠가와 놓인 날에 있으며 부모가 떨어져 있다. 두 번째는 404이고 아무것도 더 적히지 않는다

  # canon: {"schema":1,"at":"2026-11-27T18:04:09Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-todos.F6
  @schedule.child.08
  Scenario: 일정을 미루면 딸린 할 일이 따라가고 미룬 일정에도 같은 묶음으로 딸릴 수 있다
    Given 딸린 할 일이 있는 일정이 있다
    When 그 일정을 다른 날로 미루고 미룬 일정에 딸리게 할 일을 하나 더 적고 미룸을 되돌린다
    Then 딸린 할 일은 날짜가 그대로이고 처음 일정의 열쇠로 계속 딸려 있으며 새로 적은 것도 같은 부모로 적히고 되돌려도 둘이 남는다

  # canon: {"schema":1,"at":"2026-11-27T18:04:10Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-todos.F6
  @schedule.child.09
  Scenario: 반복 일정의 할 일은 그 회차에만 붙고 회차가 빠지거나 반복이 끝나면 풀린다
    Given 월요일마다 하는 반복 일정이 있다
    When 세 월요일의 회차에 할 일을 딸리고 화요일과 반복 전체에도 딸려 보고 한 회차를 빼고 반복을 뒤의 날부터 끝낸다
    Then 화요일과 반복 전체는 400이고 빠진 회차와 끝난 뒤의 회차의 할 일은 풀려 언젠가에 남으며 남은 회차의 할 일은 딸려 있다

  # canon: {"schema":1,"at":"2026-11-27T18:04:10Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-todos.F1
  @schedule.child.10
  Scenario: 딸린 할 일을 다른 일정으로 옮기거나 풀 수 있고 없는 일정에는 옮길 수 없다
    Given 일정 둘과 한 일정에 딸린 할 일이 있다
    When 그 할 일을 다른 일정에 딸리게 옮기고 같은 일정에 다시 옮기고 풀고 다시 풀고 없는 일정에 옮긴다
    Then 옮기면 부모가 바뀌고 같은 일정은 기록이 늘지 않으며 풂은 부모를 떼어 언젠가에 두고 다시 풀면 아무 일도 없고 없는 일정은 400이다

  # canon: {"schema":1,"at":"2026-11-27T18:04:11Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-todos.F1
  @schedule.child.11
  Scenario: 딸린 할 일이 있는 일정은 할 일이 되지 못하고 딸린 할 일은 일정이 되지 못한다
    Given 딸린 할 일이 있는 이벤트와 딸린 할 일이 있다
    When 이벤트를 할 일로 바꾸고 딸린 할 일을 중요일정으로 바꾸고 딸린 것이 없는 일정은 할 일로 바꾼다
    Then 앞의 둘은 400 INPUT_INVALID가 /category와 /parent를 가리키고 딸린 것이 없는 쪽은 바뀐다

  # canon: {"schema":1,"at":"2026-11-27T18:04:12Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-todos.F1
  @schedule.child.12
  Scenario: 내보내는 캘린더 파일에서 딸린 할 일은 부모를 가리키는 표준 관계로 적힌다
    Given 딸린 할 일 둘이 있는데 하나는 날짜가 있고 하나는 언젠가에 있다
    When 캘린더 파일로 내보낸다
    Then 딸린 할 일마다 RELATED-TO;RELTYPE=PARENT로 부모의 UID가 적히고 딸리지 않은 일정에는 적히지 않는다
