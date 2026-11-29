Feature: app doors
  # canon: {"schema":1,"at":"2026-11-28T11:32:14Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-28T11:32:21Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:review-doors.F1
  @app.doors.01
  Scenario: 오늘의 돌아보기 단추를 누르면 회고가 하루 위에 열린다
    Given 오늘의 하루 보기가 열려 있다
    When 날짜 줄 오른쪽의 얼굴 그림과 돌아보기 글자가 있는 단추를 누른다
    Then 회고가 하루 위에 열리고 감정 칸이 있다

  # canon: {"schema":1,"at":"2026-11-28T11:32:24Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:review-doors.F2
  @app.doors.02
  Scenario: 오후 5시에 연 하루에는 저녁 한 줄이 없다
    Given 오후 5시에 오늘의 하루 보기를 연다
    When 화면을 본다
    Then 저녁의 한 줄이 없다

  # canon: {"schema":1,"at":"2026-11-28T11:32:26Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:review-doors.F2
  @app.doors.03
  Scenario: 오후 7시에 연 오늘에는 저녁 한 줄이 있고 적기가 회고를 연다
    Given 오후 7시에 감정을 남기지 않은 오늘의 하루 보기를 연다
    When 적기를 누른다
    Then 오늘 하루 어땠어요 한 줄이 보였고 회고가 열린다

  # canon: {"schema":1,"at":"2026-11-28T11:32:28Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:review-doors.F2
  @app.doors.04
  Scenario: ×로 닫은 저녁 한 줄은 그날 다시 나오지 않는다
    Given 오후 8시에 저녁의 한 줄이 보인다
    When ×를 누른다
    Then 한 줄이 사라지고 그날이 이 기기에 기억된다

  # canon: {"schema":1,"at":"2026-11-28T11:32:30Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:review-doors.F3
  @app.doors.05
  Scenario: 오늘의 마지막 계획을 체크하면 장면이 덮고 버튼이 회고를 연다
    Given 계획이 하나 남은 오늘의 하루 보기이다
    When 그 계획을 체크한다
    Then 하루를 덮는 장면이 숫자와 함께 뜨고 오늘 어땠는지 적기가 회고를 연다

  # canon: {"schema":1,"at":"2026-11-29T01:43:24Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:review-doors.F2
  @app.doors.06
  Scenario: 하루를 연 뒤에 읽힌 저녁 한 줄은 하루의 발치에 떠서 자리를 밀지 않는다
    Given 오후 7시에 감정이 읽히기 전에 하루 보기를 연다
    When 감정이 읽혀 남기지 않은 날로 정해진다
    Then 저녁의 한 줄이 하루 발치 위에 떠서 나타나고 페이지의 자리를 만들지 않는다

  # canon: {"schema":1,"at":"2026-11-29T01:43:37Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:review-doors.F2
  @app.doors.07
  Scenario: 감정을 남긴 날은 저녁에도 묻지 않는다
    Given 오후 8시에 이미 감정을 남긴 오늘의 하루 보기를 연다
    When 화면을 본다
    Then 저녁의 한 줄이 없다
