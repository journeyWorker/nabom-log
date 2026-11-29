Feature: app kind
  # canon: {"schema":1,"at":"2026-11-29T07:17:47Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-29T07:17:47Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @app.kind.01
  Scenario: 하루 줄의 동그라미는 처음부터 종류의 옅은 면과 그림으로 채워져 있고, 해내면 그 위에 초록 스티커가 붙고 종류는 그대로 남는다
    Given 다섯 종류의 일정이 오늘 줄에 있다
    When 하루 보기를 열고 약속 하나를 눌러 해낸다
    Then 줄마다 동그라미가 그 종류의 옅은 면과 그림으로 채워져 있고 해낸 줄에는 그 위에 초록 스티커가 붙으며 종류의 그림도 남아 있다

  # canon: {"schema":1,"at":"2026-11-29T07:17:50Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @app.kind.02
  Scenario: 할 일 탭 줄의 동그라미는 할 일 종류의 면과 그림으로 채워져 있다
    Given 언젠가에 할 일이 있다
    When 할 일 탭을 연다
    Then 그 줄의 동그라미가 할 일 종류의 옅은 면과 그림으로 채워져 있다

  # canon: {"schema":1,"at":"2026-11-29T07:17:53Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @app.kind.03
  Scenario: 일정 화면 머리의 동그라미도 그 일정의 종류로 채워져 있다
    Given 중요일정 종류의 일정이 있다
    When 그 일정 화면을 연다
    Then 머리의 동그라미가 중요일정의 옅은 면으로 채워져 있다

  # canon: {"schema":1,"at":"2026-11-29T07:18:02Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @app.kind.04
  Scenario: 미룬 일정 줄에는 누를 동그라미가 없고 펜 화살표만 있다
    Given 다른 날로 미룬 일정이 오늘 줄에 있다
    When 오늘 하루 보기를 연다
    Then 그 줄에는 눌러서 해낼 동그라미가 없고 펜 화살표가 있다

  # canon: {"schema":1,"at":"2026-11-29T08:38:05Z","actor":{"agent_id":"Integrator","session_id":"ses_374a36e68f46cc8a282aa6b0"}}
  @subject:app
  @lane:behavior
  @case:happy
  @app.kind.05
  Scenario: 달력 칸의 일정 표시는 종류의 면과 링뿐인 20px 동그라미이고 해낸 것에는 그 위에 초록 스티커가 붙는다
    Given 오늘에 안 한 약속과 해낸 할 일이 있다
    When 달력 탭을 연다
    Then 오늘 칸의 표시가 종류의 면과 링만 있고 그림이 없는 동그라미이며 해낸 것에만 그 위에 초록 스티커가 붙는다
