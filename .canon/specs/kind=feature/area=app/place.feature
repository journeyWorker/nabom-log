Feature: app place
  # canon: {"schema":1,"at":"2026-11-29T01:41:26Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-29T01:41:26Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:place-on-date.F1
  @app.place.01
  Scenario: 좁은 폭에서 할 일 줄의 날짜에 놓기를 누르면 든 것의 제목이 위에 있는 놓기 화면이 열린다
    Given 390px 창의 할 일 탭에 언젠가의 할 일이 있다
    When 그 줄의 날짜에 놓기를 누른다
    Then 머리가 날짜에 놓기이고 든 것의 제목이 위에 있으며 완료와 뒤로가 있다

  # canon: {"schema":1,"at":"2026-11-29T01:41:38Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:place-on-date.F3
  @app.place.02
  Scenario: 오후 2시 자리를 누르면 그 할 일이 그날 오후 2:00 – 3:00에 놓이고 언젠가에서 빠지며 되돌리기가 언젠가로 돌려놓는다
    Given 놓기 화면이 할 일 하나를 들고 있다
    When 오후 2시 자리를 누르고 다른 자리를 누르고 되돌리기를 누른다
    Then 오후 2:00 – 3:00에 놓이고 다른 자리로 옮겨 가며 되돌리면 언젠가에 있다

  # canon: {"schema":1,"at":"2026-11-29T01:41:51Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:place-on-date.F5
  @app.place.03
  Scenario: 둘을 들고 들어가 둘을 놓으면 1 / 2에서 2 / 2로 넘어가고 들어온 화면으로 돌아간다
    Given 놓기 화면이 할 일 둘을 들고 있다
    When 둘을 차례로 자리에 놓는다
    Then 위에 1 / 2와 2 / 2가 차례로 보이고 둘 다 놓인 뒤 들어온 화면으로 돌아간다

  # canon: {"schema":1,"at":"2026-11-29T01:42:01Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:place-on-date.F4
  @app.place.04
  Scenario: 시간 없이 이 날에는 그날의 시간 없는 일로 놓고 다른 날을 누르면 그날의 일정이 흐리게 보인다
    Given 내일에 일정이 있고 놓기 화면이 할 일 하나를 들고 있다
    When 달력에서 내일을 누르고 시간 없이 이 날에를 누른다
    Then 내일의 일정이 흐리게 보이고 할 일은 내일의 시간 없는 일로 놓인다

  # canon: {"schema":1,"at":"2026-11-29T01:42:09Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:place-on-date.F7
  @app.place.05
  Scenario: 802px에서 할 일 탭의 오른쪽 단은 놓을 자리가 늘 있고 줄을 눌러 든 뒤 빈 자리를 누르면 놓인다
    Given 802px 창의 할 일 탭에 언젠가의 할 일이 있다
    When 줄의 날짜에 놓기를 누르고 오후 2시 자리를 누른다
    Then 들기 전에는 빈 자리가 눌리지 않고 손잡이가 있으며 든 뒤에는 오후 2:00 – 3:00에 놓인다

  # canon: {"schema":1,"at":"2026-11-29T01:42:17Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:place-on-date.F1
  @app.place.06
  Scenario: 그사이 지워진 할 일을 들고 열면 한 줄과 돌아가는 버튼이 보인다
    Given 지워진 할 일의 주소로 놓기 화면을 연다
    When 화면을 본다
    Then 지워졌다는 한 줄과 돌아가는 버튼이 있고 돌아가는 버튼은 할 일 탭으로 간다

  # canon: {"schema":1,"at":"2026-11-29T01:42:33Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:place-on-date.F3
  @app.place.07
  Scenario: 이벤트에 딸린 할 일을 들면 이벤트 이름이 앞에 붙고 고른 날 옆에 이벤트까지 며칠인지 보인다
    Given 9일 뒤의 이벤트에 딸린 할 일을 든 놓기 화면이다
    When 오늘과 이벤트 날을 차례로 고른다
    Then 오늘 옆에 이벤트 9일 전이 보이고 이벤트 날 칸에 이름이 있으며 이벤트 날에도 막히지 않고 당일이라고 보인다

  # canon: {"schema":1,"at":"2026-11-29T01:42:47Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @app.place.08
  Scenario: 840px부터의 달력 오른쪽 단에서 블록을 누르면 하루 탭으로 가지 않고 그 단에서 일정이 열린다
    Given 900px 창의 달력 오른쪽 단에 오늘의 블록이 있다
    When 블록을 누르고 닫기를 누른다
    Then 달력 탭에 머문 채 그 단에 일정이 열리고 닫으면 하루가 그 단으로 돌아온다

  # canon: {"schema":1,"at":"2026-11-29T01:43:02Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:plan-todos.F1
  @app.place.09
  Scenario: 일정 페이지에서 따로 놓기를 누르면 놓기 화면이 그 할 일을 들고 열린다
    Given 390px 창의 일정 페이지에 놓지 않은 딸린 할 일이 있다
    When 따로 놓기를 누른다
    Then 놓기 화면이 그 할 일을 들고 열린다

  # canon: {"schema":1,"at":"2026-11-29T02:11:02Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:place-on-date.F7
  @app.place.11
  Scenario: 끌고 가는 것이 축의 가장자리에서 잠깐 머물러야 스크롤되고 한 번 머묾에 한 시간만 가며 떼면 멈춘다
    Given 시간 축의 아래 가장자리에 손가락이 있다
    When 손가락이 거기 머무는 시간을 늘려 가며 축을 센다
    Then 잠깐은 스크롤되지 않고 머문 뒤에도 한 시간만 가며 가장자리를 떠나면 서고 다시 머물러야 한 시간 더 간다

  # canon: {"schema":1,"at":"2026-11-29T02:13:37Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:place-on-date.F6
  @app.place.10
  Scenario: 비 소식의 옮기기처럼 날짜가 있는 약속을 들고 열면 고른 날 시간에 놓이고 있던 날에는 옮겨 간 자국이 남는다
    Given 오늘 오후 2시의 약속을 from 날짜로 적어 든 놓기 화면이 내일을 열고 있다
    When 오후 4시 자리를 누른다
    Then 약속이 내일 오후 4:00 – 5:00에 놓이고 오늘의 약속에는 옮겨 간 자국이 남는다

  # canon: {"schema":1,"at":"2026-11-29T05:09:28Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:place-on-date.F1
  @app.place.12
  Scenario: 든 할 일의 시간 칸은 하루 보기처럼 그 시에 놓기이고 가리키거나 포커스하면 그 정시의 윤곽이 서며 칸 어디를 눌러도 그 정시에 놓인다
    Given 390px 놓기 화면에 언젠가의 할 일을 들었다
    When 오전 10시 칸을 가리키고, 포커스하고, 그 가운데를 누른 뒤 오전 11시 칸의 맨 아래를 누른다
    Then 칸 이름은 오전 10시에 놓기이고 가리키거나 포커스하면 오전 10:00에 놓기 윤곽이 서며, 할 일은 10:00, 다음에는 11:00에 놓여 하루 보기와 같은 시각을 낸다

  # canon: {"schema":1,"at":"2026-11-29T05:09:33Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:place-on-date.F7
  @app.place.13
  Scenario: 끌고 가는 일이 놓일 자리에 이미 일정이 있으면 미리보기가 겹친다고 말한다
    Given 오후 2시에 일정이 있는 날의 시간 축 위로 할 일을 끌고 있다
    When 끌고 가는 자리가 그 일정과 겹치거나 겹치지 않는다
    Then 겹치면 미리보기가 겹친다고 말하고 경고 색이며 겹치지 않으면 그냥 놓기라고 말한다
