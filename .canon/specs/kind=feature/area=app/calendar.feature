Feature: app calendar
  # canon: {"schema":1,"at":"2026-11-28T12:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-28T12:01:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-month-only.F1
  @app.calendar.01
  Scenario: 달력 여섯 줄이 머리와 탭 막대 사이를 스크롤 없이 채우고 다가오는 날은 그 아래에 있다
    Given 폰 크기 창에 이번 달 달력이 열려 있다
    When 844px와 740px 높이에서 달력을 본다
    Then 여섯 줄이 모두 탭 막대 위에 있고 잘린 칸이 없으며 다가오는 날은 첫 화면 밖에 있다

  # canon: {"schema":1,"at":"2026-11-28T12:02:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-month-only.F2
  @app.calendar.02
  Scenario: 840px 밑에서는 날짜 칸이 하루 탭을 열고 840px부터는 오른쪽 단의 날을 바꾸며 탭은 그대로다
    Given 이번 달 달력이 열려 있다
    When 폰 폭과 690px 폭과 900px 폭에서 26일 칸을 누른다
    Then 폰 폭과 690px에서는 달력이 한 단 전체이고 하루 탭에 26일이 열리며 900px에서는 오른쪽 단이 26일이 되며 칸에 고른 표시가 있고 캘린더 탭이 서 있다

  # canon: {"schema":1,"at":"2026-11-28T12:03:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-month-only.F3
  @app.calendar.03
  Scenario: 달 이름을 누르면 해와 달을 고르는 시트가 열리고 달을 고르면 달력이 그 달이 된다
    Given 이번 달 달력이 열려 있다
    When 달 이름을 눌러 3월을 고른다
    Then 시트가 열렸다 닫히고 달력의 주소가 3월이 되며 달력에는 월·주 전환도 성취 줄도 이 달의 한 장도 없다

  # canon: {"schema":1,"at":"2026-11-28T12:04:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-month-only.F4
  @app.calendar.04
  Scenario: 오늘부터 30일 안의 이벤트와 중요일정과 빨간 날이 날짜순으로 셋까지 D-n과 함께 보인다
    Given 이벤트와 중요일정과 빨간 날과 할 일이 30일 안팎에 있다
    When 다가오는 날을 만든다
    Then 30일 안의 이벤트·중요일정·빨간 날만 날짜순 셋까지이고 끝낸 것과 지난 것과 31일째는 없다

  # canon: {"schema":1,"at":"2026-11-28T12:05:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F1
  @app.calendar.05
  Scenario: 읽지 못한 달은 빈 달처럼 보이지 않고 격자 자리에 이유와 다시 불러오기가 보이며 머리는 쓸 수 있다
    Given 이번 달의 일정을 읽지 못한다
    When 달력을 연다
    Then 이유와 다시 불러오기가 보이고 달을 넘기는 단추는 눌린다

  # canon: {"schema":1,"at":"2026-11-28T12:06:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F2
  @app.calendar.06
  Scenario: 하루 보기에서 뒤로 가면 캘린더의 같은 달이 열린다
    Given 지난 달 달력에서 20일 칸으로 하루를 열었다
    When 뒤로 간다
    Then 캘린더의 지난 달이 열린다

  # canon: {"schema":1,"at":"2026-11-28T12:07:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F3
  @app.calendar.07
  Scenario: 달의 주 수만큼만 줄을 그리고 달력의 높이는 다섯 주인 달과 여섯 주인 달에서 같으며 다가오는 날은 첫 화면 밖에서 탭 바 위로 온전히 닿는다
    Given 폰 크기 창에 다섯 주인 달과 여섯 주인 달이 있다
    When 두 달의 달력과 끝까지 민 다가오는 날을 본다
    Then 줄은 5와 6이고 빈 줄이 없으며 달력 높이는 같고 칸은 다섯 주에서 더 크며 다가오는 날은 첫 화면에 한 줄도 안 보이고 끝에서 탭 바 위에 있다

  # canon: {"schema":1,"at":"2026-11-28T12:08:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F4
  @app.calendar.08
  Scenario: 다가오는 날이 없으면 그 묶음이 이름까지 없다
    Given 30일 안에 이벤트도 중요일정도 빨간 날도 없다
    When 다가오는 날을 만든다
    Then 아무 줄도 없다

  # canon: {"schema":1,"at":"2026-11-29T02:01:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F1
  @app.calendar.09
  Scenario: 칸은 높이에 드는 만큼만 그리고 나머지는 +N개로 적어 자리와 개수가 겹치지 않는다
    Given 390×740, 690×740, 390×844의 이번 달 달력이다
    When 칸마다 안에 든 것의 높이를 잰다
    Then 어느 칸도 자기 높이보다 많이 담지 않고 자리와 +N개가 닿지 않으며 칸에 드는 자리 수는 두 개씩 한 줄이다

  # canon: {"schema":1,"at":"2026-11-29T05:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F1
  @app.calendar.10
  Scenario: 칸의 높이는 96px 밑으로 줄지 않고 창이 모자라면 달력이 스크롤된다
    Given 여섯 주인 달이 아주 낮은 폰 창에 열려 있다
    When 칸의 높이와 달력의 스크롤을 잰다
    Then 어느 칸도 96px보다 낮지 않고 잘리지 않으며 달력은 스크롤된다

  # canon: {"schema":1,"at":"2026-11-29T07:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:calendar-month-only.F1
  @app.calendar.11
  Scenario: 좁은 칸에서 감정 얼굴이 칸 밖으로 나가 잘리지 않는다
    Given 폭 900px의 달력을 연다
    When 칸 안의 표시들의 오른쪽 끝을 잰다
    Then 어느 칸도 표시가 칸의 오른쪽 밖으로 나가지 않는다
