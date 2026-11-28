Feature: schedule todo web
  # canon: {"schema":1,"at":"2026-11-28T01:00:01Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-28T01:00:02Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:todo-tab.F3
  @schedule.todo-web.01
  Scenario: 날짜 없는 할 일을 체크하면 서버에 닿기 전에 화면이 그 할 일을 목록에서 빼고 오늘에 도토리 함으로 두며 서버가 만드는 일정과 같다
    Given 날짜 없는 할 일이 기기에 읽혀 있고 서버에는 닿지 않는다
    When 그 할 일을 체크한다
    Then 목록에서 빠지고 오늘에 함과 도토리로 보이며 그 일정은 서버가 같은 쓰기로 만드는 일정과 한 칸 한 칸 같고 원래 할 일에는 오늘로 간 흔적이 남고 딸린 곳도 이어진다

  # canon: {"schema":1,"at":"2026-11-28T01:00:03Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:todo-tab.F3
  @schedule.todo-web.02
  Scenario: 체크한 할 일을 바로 되돌리면 만든 일정이 사라지고 할 일이 목록으로 돌아온다
    Given 날짜 없는 할 일을 체크해서 오늘의 함이 되었다
    When 되돌리기로 같은 쓰기를 물린다
    Then 오늘의 일정이 없어지고 원래 할 일이 흔적 없이 목록에 있으며 서버가 같은 쓰기로 얻는 모습과 같다

  # canon: {"schema":1,"at":"2026-11-28T01:00:04Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:todo-tab.F3
  @schedule.todo-web.03
  Scenario: 오늘 한 일로 남긴 할 일은 그날의 계획 숫자의 분모에도 함에도 들어가지 않고 보너스로만 센다
    Given 오늘에 계획이 하나 있고 날짜 없는 할 일을 체크했다
    When 그날의 숫자를 본다
    Then 계획은 하나이고 함은 없고 보너스는 하나이며 체크한 일은 하루 보기의 줄로는 있다. 먼 날에 미리 해낸 일은 그날의 계획에도 들어가고 해낸 날에 보너스로도 센다

  # canon: {"schema":1,"at":"2026-11-28T01:00:05Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:todo-tab.F1
  @schedule.todo-web.04
  Scenario: 날짜 없는 할 일의 목록은 다른 것에 딸리지 않은 할 일만 묻고 딸린 할 일은 목록에서 빠진다
    Given 날짜 없는 할 일 둘 가운데 하나가 이벤트에 딸려 있다
    When 언젠가 목록을 묻고 그리고 다른 하나를 이벤트에 딸리는 쓰기가 기다린다
    Then 묻는 조건이 부모 없음이고 서버는 딸리지 않은 하나만 돌려주며 기다리는 쓰기가 있으면 화면도 그 하나를 목록에서 뺀다

  # canon: {"schema":1,"at":"2026-11-28T01:00:06Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:todo-tab.F6
  @schedule.todo-web.05
  Scenario: 받을 수 없는 종류, 날짜 없는 할 일의 시간, 기기가 id를 빠뜨린 쓰기는 서버, 기기, 동기화를 말하지 않고 또뚱이의 말로 각자 다른 문장이다
    Given 서버가 종류, 시간, id로 쓰기를 거절했다
    When 거절된 쓰기의 까닭을 말한다
    Then 거절의 항목(/category, /when, /newId)마다 일어난 일 한 마디와 할 수 있는 일 한 마디가 있고 문장은 서로 다르며 느낌표와 앱 안의 사정을 가리키는 말이 없다

  # canon: {"schema":1,"at":"2026-11-28T01:00:07Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:todo-tab.F3
  @schedule.todo-web.06
  Scenario: 연결 없이 체크한 날짜 없는 할 일은 그 자리에서 오늘의 도토리 함이 되고 연결이 돌아오면 서버가 가진 일정과 같으며 그 사이에 줄이 사라지지 않는다
    Given 날짜 없는 할 일 둘이 있고 연결이 끊겼다
    When 하나를 체크하고 연결이 돌아온다
    Then 목록에는 다른 하나만 있고 오늘에 함과 도토리가 있고 오늘의 숫자에는 보너스만 있으며 기다리는 쓰기는 한 개이고 서버가 받은 뒤에도 같은 줄이며 그 사이 한 번도 사라지지 않는다

  # canon: {"schema":1,"at":"2026-11-28T01:00:08Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:todo-tab.F3
  @schedule.todo-web.07
  Scenario: 서버가 받지 않은 체크는 할 일을 목록으로 돌려놓고 오늘에는 남기지 않으며 거절된 쓰기가 문장과 함께 남는다
    Given 날짜 없는 할 일이 있고 서버가 쓰기를 거절한다
    When 그 할 일을 체크한다
    Then 잠깐 오늘에 보였다가 목록으로 돌아오고 오늘에는 남지 않으며 서버에는 변화가 없고 거절된 쓰기가 남는다

  # canon: {"schema":1,"at":"2026-11-28T01:00:09Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:todo-tab.F3
  @schedule.todo-web.08
  Scenario: 체크한 할 일의 되돌리기를 누르면 연결이 없어도 목록으로 돌아오고 연결이 돌아오면 서버도 같다
    Given 연결이 끊긴 채 날짜 없는 할 일을 체크해 `오늘 한 일로 남겼어요.`가 떴다
    When 되돌리기를 누르고 연결이 돌아온다
    Then 할 일이 목록에 있고 오늘에는 없으며 기다리는 쓰기는 체크와 되돌림 둘이고 서버에는 흔적 없는 할 일 하나만 남는다
