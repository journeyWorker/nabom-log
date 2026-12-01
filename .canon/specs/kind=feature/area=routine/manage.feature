Feature: routine manage
  # canon: {"schema":1,"at":"2026-11-25T15:42:07Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T15:42:07Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-manage.F1
  @routine.manage.01
  Scenario: 이름·색·요일로 루틴을 만들면 맨 아래에 나타난다
    Given 루틴이 하나 있다
    When 운동 월·수·금 루틴을 만든다
    Then 목록의 맨 아래에 오고 회차는 만든 날부터다

  # canon: {"schema":1,"at":"2026-11-25T15:42:07Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-manage.F1
  @routine.manage.02
  Scenario: 빈 이름, 9자 이름, 없는 요일, 없는 색은 만들어지지 않는다
    Given 로그인한 사람이 있다
    When 그런 루틴을 보낸다
    Then 400 INPUT_INVALID이고 루틴이 생기지 않는다

  # canon: {"schema":1,"at":"2026-11-25T15:42:08Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-manage.F2
  @routine.manage.03
  Scenario: 요일을 바꾸면 오늘부터 적용되고 지난 회차는 그대로다
    Given 월·수·금 루틴이 지난주부터 있다
    When 요일을 화·목으로 바꾼다
    Then 오늘부터 화·목이고 지난 주의 회차는 월·수·금 그대로다

  # canon: {"schema":1,"at":"2026-11-25T15:42:08Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:edge
  @flow:routine-manage.F2
  @routine.manage.04
  Scenario: 오늘 스티커가 있으면 요일 변경은 내일부터다
    Given 오늘 스티커가 붙은 루틴이 있다
    When 요일을 바꾼다
    Then 오늘의 회차는 그대로이고 내일부터 새 요일이다

  # canon: {"schema":1,"at":"2026-11-25T15:42:08Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-manage.F2
  @routine.manage.05
  Scenario: 이름을 비우고 저장하면 저장되지 않는다
    Given 루틴이 있다
    When 이름을 비워 고친다
    Then 400 INPUT_INVALID이고 루틴이 그대로다

  # canon: {"schema":1,"at":"2026-11-25T15:42:08Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-manage.F3
  @routine.manage.06
  Scenario: 보관하면 오늘부터 빠지고 지난 스티커는 남으며 오늘 스티커가 있으면 내일부터 빠진다
    Given 스티커가 있는 루틴들이 있다
    When 보관한다
    Then 지난 스티커는 남고 오늘 스티커가 없으면 오늘부터, 있으면 내일부터 회차가 없다

  # canon: {"schema":1,"at":"2026-11-25T15:42:09Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-manage.F3
  @routine.manage.07
  Scenario: 이미 보관한 루틴의 보관은 그대로 끝나고 고칠 수는 없다
    Given 보관한 루틴이 있다
    When 다시 보관하고 이름을 고친다
    Then 보관은 같은 답이고 고치기는 409 ROUTINE_CONFLICT다

  # canon: {"schema":1,"at":"2026-11-25T15:42:09Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-manage.F4
  @routine.manage.08
  Scenario: 순서를 바꾸면 목록의 순서가 바뀐다
    Given 루틴이 셋 있다
    When 순서를 바꾼다
    Then 목록이 그 순서이고 RoutinesReordered가 남는다

  # canon: {"schema":1,"at":"2026-11-25T15:42:09Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-manage.F4
  @routine.manage.09
  Scenario: 같은 루틴을 두 번 적은 순서는 거절되고 루틴을 뺀 순서는 받아 빠진 루틴이 끝에 선다
    Given 루틴이 셋 있다
    When 같은 루틴을 두 번 적은 순서와 하나만 적고 없는 루틴을 더한 순서를 보낸다
    Then 앞의 것은 400 INPUT_INVALID이고 error.field가 /order이며 뒤의 것은 받아 적은 루틴 다음에 나머지가 있던 차례로 선다

  # canon: {"schema":1,"at":"2026-11-25T15:42:10Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-manage.F5
  @routine.manage.10
  Scenario: 쉬는 날은 회차가 아니라서 안함과 구분된다
    Given 월·수·금 루틴이 있다
    When 수요일 하루 쉬기를 넣는다
    Then 그 수요일은 회차가 아니다

  # canon: {"schema":1,"at":"2026-11-25T15:42:10Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-manage.F5
  @routine.manage.11
  Scenario: 스티커가 붙은 날을 포함하거나 지난 날에 시작하는 쉬기는 거절된다
    Given 스티커가 붙은 날이 있다
    When 그 날을 포함해 쉬거나 어제부터 쉰다
    Then 스티커는 409 REST_PERIOD_CONFLICT, 어제는 400 /from이다

  # canon: {"schema":1,"at":"2026-11-25T15:42:10Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-manage.F6
  @routine.manage.12
  Scenario: 진행 중인 쉬기를 끝내면 오늘부터 회차가 돌아오고 시작 전 쉬기는 없어진다
    Given 쉬는 중인 기간과 시작 전 기간이 있다
    When 각각 끝내기를 한다
    Then 진행 중은 어제까지로 끝나고 시작 전은 없어지며 RestEnded가 남는다

  # canon: {"schema":1,"at":"2026-11-25T15:42:11Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-manage.F6
  @routine.manage.13
  Scenario: 이미 끝난 기간의 끝내기는 그대로 끝나고 끝도 다시 볼 날도 없는 쉬기는 저장되지 않는다
    Given 끝난 기간이 있다
    When 다시 끝내거나 끝 없이 쉰다
    Then 끝내기는 같은 답이고 끝 없는 쉬기는 400 /reviewOn이다

  # canon: {"schema":1,"at":"2026-11-25T15:42:11Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:edge
  @flow:routine-manage.F6
  @routine.manage.14
  Scenario: 쉬기는 오늘 끝나고 더 쉬기는 새 다시 볼 날을 받는다
    Given 쉬는 중 루틴이 있다
    When 더 쉬고 쉬기를 끝내고 다시 더 쉰다
    Then reviewOn이 바뀌고 쉬기는 어제까지 쉰 것으로 끝나며 끝난 쉬기의 더 쉬기는 409다
