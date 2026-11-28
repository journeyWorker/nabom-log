Feature: schedule child web
  # canon: {"schema":1,"at":"2026-11-28T01:00:10Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-28T01:00:11Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-todos.F1
  @schedule.child-web.01
  Scenario: 할 일을 일정에 딸리거나 떼면 서버에 닿기 전에 화면이 서버와 같게 그리고 미룬 사슬의 어느 일정을 이름해도 처음 일정에 딸린다
    Given 일정과 날짜 없는 할 일이 기기에 읽혀 있다
    When 할 일을 일정에 딸리는 쓰기와 떼는 쓰기와 다른 일정으로 옮기는 쓰기가 기다린다
    Then 화면의 일정은 서버가 같은 쓰기로 만드는 모습과 같고 떼어도 자리는 그대로이며 다른 일정에 딸리면 옮겨 간다

  # canon: {"schema":1,"at":"2026-11-28T01:00:12Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-todos.F1
  @schedule.child-web.02
  Scenario: 딸릴 일정을 정해 적은 할 일은 날짜 없는 목록에도 날이 있는 쪽에도 반복의 하루에도 서버와 같게 그려진다
    Given 이벤트와 반복 일정이 있다
    When 딸릴 곳을 가진 할 일을 날짜 없이, 날을 정해, 반복의 하루에 적는다
    Then 화면의 일정은 서버가 쓰는 일정과 같고 각자 자기 묶음에 있다

  # canon: {"schema":1,"at":"2026-11-28T01:00:13Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-todos.F6
  @schedule.child-web.03
  Scenario: 딸린 할 일이 있는 일정을 지우거나 반복의 한 날을 빼거나 반복을 끝내면 딸린 할 일은 남고 떨어진다
    Given 딸린 할 일이 있는 일정과 반복이 있다
    When 일정을 지우고 반복의 한 날을 빼고 반복을 끝낸다
    Then 딸린 할 일은 자리 그대로 남고 부모만 떨어지며 화면은 서버의 모습과 같다

  # canon: {"schema":1,"at":"2026-11-28T01:00:14Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-todos.F6
  @schedule.child-web.04
  Scenario: 일정을 미루면 딸린 할 일은 미룬 일정을 따라가고 따로 놓은 것의 날짜는 바뀌지 않는다
    Given 딸린 할 일 둘이 있고 하나는 날에 놓여 있다
    When 일정을 다른 날로 미룬다
    Then 딸린 할 일은 같은 묶음의 열쇠로 이어지고 놓은 하나의 날짜는 그대로다

  # canon: {"schema":1,"at":"2026-11-28T01:00:15Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-todos.F1
  @schedule.child-web.05
  Scenario: 딸린 할 일의 목록은 묶음의 열쇠로 묻고 서버가 이름 붙이는 범위로 표시된다
    Given 일정, 미룬 일정, 반복의 하루가 있다
    When 딸린 할 일을 묻는 열쇠를 만든다
    Then 열쇠는 사슬의 처음 일정이나 `<반복>/<날>`이고 읽기는 `schedule:children:<열쇠>`로 표시되며 서버가 쓰기에 돌려주는 범위와 같다

  # canon: {"schema":1,"at":"2026-11-28T01:00:16Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-todos.F1
  @schedule.child-web.06
  Scenario: 51번째 딸린 할 일은 거절되고 까닭이 한 줄로 남는다
    Given 한 일정에 딸린 할 일이 50개 있다
    When 하나를 더 딸린다
    Then 서버가 /parent로 거절하고 거절된 쓰기가 또뚱이의 말로 50개와 다른 일정을 말한다

  # canon: {"schema":1,"at":"2026-11-28T01:00:17Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-todos.F1
  @schedule.child-web.07
  Scenario: 연결 없이 일정에 딸린 할 일은 목록에서 빠지고 그 일정의 묶음에 들어가며 연결이 돌아오면 서버도 그렇다
    Given 이벤트와 날짜 없는 할 일 둘이 있고 연결이 끊겼다
    When 할 일 하나를 이벤트에 딸린다
    Then 언젠가 목록에는 다른 하나만 있고 이벤트의 묶음에는 그 할 일이 있으며 서버가 받은 뒤에도 같고 묶음에서 한 번도 사라지지 않는다

  # canon: {"schema":1,"at":"2026-11-28T01:00:18Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-todos.F1
  @schedule.child-web.08
  Scenario: 연결 없이 일정에서 뗀 할 일은 묶음에서 빠지고 같은 순간 언젠가 목록에 있으며 연결이 돌아오면 서버도 그렇다
    Given 이벤트에 딸린 할 일이 있고 연결이 끊겼다
    When 할 일을 뗀다
    Then 묶음에는 없고 언젠가 목록에 있고 서버가 받은 뒤에도 같다

  # canon: {"schema":1,"at":"2026-11-28T01:00:19Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-todos.F6
  @schedule.child-web.09
  Scenario: 연결 없이 일정을 미뤄도 딸린 할 일은 그 일정의 묶음에 그대로 있고 미룬 일정도 같은 열쇠를 가진다
    Given 딸린 할 일이 있는 이벤트가 있고 연결이 끊겼다
    When 이벤트를 다른 날로 미룬다
    Then 미룬 흔적과 새 일정이 있고 묶음의 할 일은 그대로이며 새 일정의 열쇠는 처음 일정이다
