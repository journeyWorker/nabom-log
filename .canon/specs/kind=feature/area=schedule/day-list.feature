Feature: schedule day list
  # canon: {"schema":1,"at":"2026-12-01T05:48:37Z","actor":{"agent_id":"DayList1","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-12-01T05:48:37Z","actor":{"agent_id":"DayList1","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-list-order.F1
  @schedule.day-list.01
  Scenario: 처음 쓰는 기기에서 하루를 열면 시간을 정한 일 하나와 시간 없는 일 다섯이 루틴 줄 아래 한 목록에 적은 순서로 보이고 시간을 정한 줄은 제목 아래에 시간을 적는다
    Given 보기를 고른 적 없는 기기와 시간 없는 일 다섯 사이에 셋째로 적은 오후 2:30–3:30 치과가 있는 날이 있다
    When 그날의 하루를 연다
    Then 날짜 줄의 목록이 골라져 있고 루틴 줄 아래에 여섯 줄이 적은 순서로 서며 치과 줄의 제목 아래에 오후 2:30 – 3:30이 적혀 화면 낭독기도 제목 뒤에 읽는다

  # canon: {"schema":1,"at":"2026-12-01T05:48:46Z","actor":{"agent_id":"DayList1","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F1
  @schedule.day-list.02
  Scenario: 목록 보기에는 시간 축도 시간 없는 일을 접은 한 줄도 없고 이른 시각의 일정이 나중에 적혔으면 시간순으로 올라서지 않고 적은 자리에 있다
    Given 시간 없는 일 다섯과 치과 뒤에 오전 7시 아침 운동을 마지막으로 적은 날이 있다
    When 그날의 하루를 목록으로 연다
    Then 아침 운동은 끝 줄이고 시간 축과 블록과 띠와 띠의 접은 줄과 N개 더가 없다

  # canon: {"schema":1,"at":"2026-12-01T05:48:56Z","actor":{"agent_id":"DayList1","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F1
  @schedule.day-list.03
  Scenario: 목록의 줄은 동그라미로 해내고 누르면 상세가 열리며 왼쪽으로 밀면 미루기 시트가 열리고 일이 없는 날은 루틴 줄과 적는 줄만 있다
    Given 치과와 시간 없는 일 다섯이 있는 날과 아무것도 없는 날이 있다
    When 치과의 동그라미를 누르고 장보기 줄을 왼쪽으로 밀고 빨래 줄을 누르고 빈 날을 연다
    Then 치과는 함이 되어 그 자리에 남고 미루기 시트가 열리며 빨래의 상세가 열리고 빈 날에는 루틴 줄과 적는 줄만 있다

  # canon: {"schema":1,"at":"2026-12-01T05:49:08Z","actor":{"agent_id":"DayList1","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F1
  @schedule.day-list.04
  Scenario: 달력 옆의 하루도 같은 목록이다
    Given 1024px 화면과 오늘 빨래와 치과가 있다
    When 달력 탭을 연다
    Then 달력 옆의 하루는 시간 축 없이 두 줄의 목록이고 치과 줄에 시간이 적혀 있다

  # canon: {"schema":1,"at":"2026-12-01T05:49:18Z","actor":{"agent_id":"DayList1","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-list-order.F2
  @schedule.day-list.05
  Scenario: 목록 끝의 적는 줄에 우유 사기를 적고 Enter를 누르면 시간 없는 일이 되어 목록의 끝 줄이 된다
    Given 시간 없는 일 다섯과 치과가 있는 날이 목록으로 열려 있다
    When 목록 끝의 적는 줄에 우유 사기를 적고 Enter를 누른다
    Then 우유 사기가 목록의 끝 줄이 되고 포커스는 적는 줄에 남으며 서버에는 시간 없이 그날의 일로 적힌다

  # canon: {"schema":1,"at":"2026-12-01T05:49:29Z","actor":{"agent_id":"DayList1","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F2
  @schedule.day-list.06
  Scenario: 새로 적은 줄은 시간을 정한 줄의 앞이나 목록의 가운데에 끼지 않고 끝에 선다
    Given 빨래 다음에 오전 7시 아침 운동을 적은 날이 목록으로 열려 있다
    When 우유 사기와 택배 받기를 차례로 적는다
    Then 줄은 빨래, 아침 운동, 우유 사기, 택배 받기 순서이고 서버의 답이 온 뒤에도 같다

  # canon: {"schema":1,"at":"2026-12-01T05:49:36Z","actor":{"agent_id":"DayList1","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-list-order.F3
  @schedule.day-list.07
  Scenario: 날짜 줄의 시간표를 누르면 그날의 시간 축이 보이고 목록을 누르면 돌아오며 고른 보기는 다른 날과 앱을 다시 열어도 같다
    Given 치과와 시간 없는 일 다섯이 있는 날이 목록으로 열려 있다
    When 날짜 줄의 시간표를 누르고 다른 날로 가고 앱을 다시 열고 목록을 누르고 앱을 다시 연다
    Then 시간표에서는 치과가 축의 블록이고 시간 없는 일은 띠에 있으며 다른 날과 다시 연 앱도 시간표이고 목록을 고른 뒤 다시 연 앱은 목록이다

  # canon: {"schema":1,"at":"2026-12-01T05:49:41Z","actor":{"agent_id":"DayList1","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F3
  @schedule.day-list.08
  Scenario: 보기를 바꿀 때 머리와 주간 띠와 날짜 줄은 한 픽셀도 밀리지 않고 본문만 바뀌며 고른 표시는 옆 칸으로 미끄러진다
    Given 실제 Chrome의 412px 화면에 하루가 목록으로 열려 있다
    When 시간표를 누르고 다시 목록을 누르며 매 프레임 자리를 잰다
    Then 머리와 주간 띠와 날짜와 고르는 줄의 위치는 어느 프레임에서도 바뀌지 않고 고른 표시는 사이의 자리를 지나 300ms 안에 누른 칸에 선다

  # canon: {"schema":1,"at":"2026-12-01T05:49:49Z","actor":{"agent_id":"DayList1","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F3
  @schedule.day-list.09
  Scenario: 시간표 보기는 지금의 시간 축 화면 그대로라 빈 자리를 눌러 일정을 넣을 수 있고 다시 목록으로 오면 그 일정이 시간과 함께 목록의 끝 줄에 있다
    Given 빨래가 있는 날을 시간표로 보는 기기가 있다
    When 오후 2시 빈 자리를 눌러 산책을 적고 목록을 누른다
    Then 산책은 축의 블록이 되고 목록에서는 빨래 다음 끝 줄에 오후 2:00 – 3:00과 함께 있다

  # canon: {"schema":1,"at":"2026-12-01T06:12:01Z","actor":{"agent_id":"DayList1","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F3
  @schedule.day-list.10
  Scenario: 384px 화면에서도 날짜 줄의 해낸 수는 미룸과 보너스 스티커까지 잘리지 않고 보기 고르기는 날씨 줄의 오른쪽 끝에 화면 안으로 선다
    Given 실제 Chrome의 384px 화면에 해낸 일과 미룸과 보너스 스티커가 다 있는 오늘이 목록으로 열려 있다
    When 날짜 줄을 읽는다
    Then 해낸 수의 글자는 하나도 잘리지 않고 보기 고르기는 날씨 줄과 같은 높이의 오른쪽 끝에서 화면 안에 있다
