Feature: app todo
  # canon: {"schema":1,"at":"2026-11-28T11:27:29Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-28T11:27:29Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F2
  @app.todo.01
  Scenario: 할 일 셋을 언젠가의 끝 줄에 연달아 적으면 줄 셋이 끝에 순서대로 생기고 날짜를 묻는 화면이 없다
    Given 할 일 탭의 언젠가에 줄이 있다
    When 끝 줄에 제목 셋을 Enter로 차례로 적는다
    Then 줄 셋이 적은 차례로 끝에 있고 끝 줄은 다시 비어 있으며 날짜를 묻는 화면이 없다

  # canon: {"schema":1,"at":"2026-11-28T11:27:36Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:todo-tab.F2
  @app.todo.02
  Scenario: 빈 제목으로 Enter를 누르면 아무 일도 하지 않는다
    Given 할 일 탭을 연다
    When 끝 줄에 공백만 적고 Enter를 누른다
    Then 아무 줄도 생기지 않고 아무것도 적히지 않는다

  # canon: {"schema":1,"at":"2026-11-28T11:27:43Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F3
  @app.todo.03
  Scenario: 동그라미를 누르면 줄이 목록에서 빠지고 그 일이 오늘 날짜의 함으로 남는다
    Given 언젠가에 할 일이 있다
    When 그 줄의 동그라미를 누른다
    Then 줄이 목록에서 빠지고 그 일이 오늘 날짜의 함으로 남는다

  # canon: {"schema":1,"at":"2026-11-28T11:27:50Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:todo-tab.F1
  @app.todo.04
  Scenario: 이벤트 묶음을 읽지 못하면 한 줄과 다시 불러오기가 보이고 언젠가 묶음은 그대로다
    Given 이벤트를 읽지 못한다
    When 할 일 탭을 연다
    Then 이벤트 묶음에 한 줄과 다시 불러오기가 있고 언젠가 묶음의 적는 줄은 그대로 있다

  # canon: {"schema":1,"at":"2026-11-28T11:27:57Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F5
  @app.todo.05
  Scenario: 이벤트 적기에서 17일 뒤의 날을 누르면 이벤트가 생기고 카드에 D-17이 보인다
    Given 이벤트 적기를 열고 제목을 적었다
    When 17일 뒤의 날을 달력에서 누른다
    Then 이벤트가 생기고 할 일 탭의 카드에 D-17이 보인다

  # canon: {"schema":1,"at":"2026-11-28T11:28:08Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:todo-tab.F5
  @app.todo.06
  Scenario: 이벤트 적기의 달력에서 지난 날은 눌리지 않는다
    Given 이벤트 적기를 열었다
    When 달력에서 어제를 본다
    Then 어제는 눌리지 않는다

  # canon: {"schema":1,"at":"2026-11-28T11:28:13Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:routine-row.F6
  @app.todo.07
  Scenario: 할 일 탭의 루틴 묶음에서 루틴 추가로 만든 루틴이 묶음에 보이고 줄을 누르면 그 루틴의 설정이 열린다
    Given 할 일 탭을 연다
    When 루틴 묶음의 루틴 추가로 이름과 요일을 적어 만들고 그 줄을 누른다
    Then 루틴이 묶음에 보이고 그 루틴의 설정이 열려 이름이 적혀 있다

  # canon: {"schema":1,"at":"2026-11-28T11:28:16Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:routine-row.F6
  @app.todo.08
  Scenario: 루틴을 읽지 못하면 루틴 묶음 자리에 한 줄과 다시 불러오기가 보인다
    Given 루틴을 읽지 못한다
    When 할 일 탭을 연다
    Then 루틴 묶음 자리에 한 줄과 다시 불러오기가 있고 루틴 줄도 비었다는 줄도 없다

  # canon: {"schema":1,"at":"2026-11-28T11:28:19Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F4
  @app.todo.09
  Scenario: 할 일 화면에 메모를 적고 저장하면 목록의 줄에 메모 첫 줄이 보인다
    Given 언젠가의 할 일 화면을 연다
    When 메모 두 줄을 적고 저장한다
    Then 목록의 그 줄 아래에 메모 첫 줄이 보인다

  # canon: {"schema":1,"at":"2026-11-28T11:28:23Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:todo-tab.F4
  @app.todo.10
  Scenario: 없어진 할 일의 주소는 한 줄과 할 일로 돌아가기가 보이고 누르면 목록이다
    Given 없어진 할 일의 주소를 연다
    When 할 일로 돌아가기를 누른다
    Then 한 줄이 보이다가 할 일 탭의 목록이 열린다

  # canon: {"schema":1,"at":"2026-11-28T11:28:26Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F1
  @app.todo.11
  Scenario: 폭 802px에서 목록과 열린 설정이 나란히 있고 탭 막대는 그대로다
    Given 폭 802px의 창에서 루틴 추가를 연다
    When 화면을 본다
    Then 목록과 루틴 추가의 화면이 나란히 있고 탭 막대가 있다

  # canon: {"schema":1,"at":"2026-11-28T11:28:33Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:todo-tab.F2
  @app.todo.12
  Scenario: 폭을 접고 펼쳐도 적던 줄의 글이 사라지지 않는다
    Given 폭 802px에서 끝 줄에 제목을 적고 있다
    When 창을 접었다 펼친다
    Then 적던 글이 그대로 있다
