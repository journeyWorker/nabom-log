Feature: app reads and cost
  # canon: {"schema":1,"at":"2026-11-29T16:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-29T16:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:audit-reads.F1
  @app.reads.01
  Scenario: 스티커 하나를 붙이면 그 쓰기가 바꾸는 읽기만 다시 읽는다
    Given 오늘 하루 보기에서 일정 하나가 안함이다
    When 그 일정을 함으로 바꾼다
    Then 쓰기는 한 번 가고 일정 읽기 몇 번만 다시 가며 누구인지, 공휴일, 날씨, 사진, 날의 기록은 다시 읽지 않는다

  # canon: {"schema":1,"at":"2026-11-29T16:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:audit-reads.F2
  @app.reads.11
  Scenario: 읽기 하나가 새로 들어오면 기기에는 그 읽기만큼만 쓴다
    Given 읽기 마흔 개가 기기에 담겨 있다
    When 읽기 하나가 새로 들어온다
    Then 기기에 쓰는 글자는 그 읽기와 작은 표시 한 줄뿐이고 담아 둔 읽기 마흔 개는 다시 쓰지 않는다

  # canon: {"schema":1,"at":"2026-11-29T16:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:audit-reads.F2
  @app.reads.12
  Scenario: 화면이 열릴 때 다시 읽는 것은 기기에 담지 않는다
    Given 초대 목록과 일정 읽기가 앱에 있다
    When 기기에 담는 때가 된다
    Then 일정 읽기는 담기고 초대 목록은 담기지 않는다

  # canon: {"schema":1,"at":"2026-11-29T16:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:audit-reads.F3
  @app.reads.21
  Scenario: 달력을 빠르게 넘기는 동안에는 지나가는 달을 읽지 않는다
    Given 달력을 열었다
    When 한 해의 달이 지나가도록 빠르게 넘긴다
    Then 넘기는 동안은 달을 읽는 요청이 가지 않고 멈춘 뒤에 창에 있는 달만 읽는다

  # canon: {"schema":1,"at":"2026-11-29T16:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:audit-reads.F3
  @app.reads.22
  Scenario: 공휴일은 달마다 읽지 않고 한 번에 모두 읽는다
    Given 달력을 열었다
    When 여러 달이 그려진다
    Then 공휴일을 읽는 요청은 한 번이다

  # canon: {"schema":1,"at":"2026-11-29T16:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:audit-reads.F4
  @app.perf.01
  Scenario: 달력을 한 달 넘기면 새로 들어온 달의 칸만 다시 그린다
    Given 여러 달이 그려진 달력이다
    When 한 달만큼 넘긴다
    Then 이미 그려 둔 달의 날짜 칸은 다시 그리지 않는다

  # canon: {"schema":1,"at":"2026-11-29T16:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:audit-reads.F4
  @app.perf.02
  Scenario: 끌고 가는 줄은 가만히 있는 동안 화면에 다시 알리지 않는다
    Given 줄을 잡아 끌고 있다
    When 손가락이 두 초 동안 움직이지 않는다
    Then 화면은 한 번만 알림을 받고 스크롤하는 칸의 크기도 한 번만 잰다

  # canon: {"schema":1,"at":"2026-11-29T16:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:audit-reads.F5
  @app.perf.03
  Scenario: 올라가길 기다리는 사진을 한 장 더 담아도 앞의 사진 파일을 다시 읽지 않는다
    Given 올라가길 기다리는 사진 세 장의 타일이 그려져 있다
    When 사진 한 장이 더 기기에 담긴다
    Then 목록은 사진 파일을 담지 않고 앞 타일은 파일을 다시 읽거나 주소를 다시 만들지 않는다

  # canon: {"schema":1,"at":"2026-11-29T16:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:audit-reads.F6
  @app.day.41
  Scenario: 열두 일정이 있는 하루에서 딸린 할 일은 한 번에 읽는다
    Given 시간이 있는 일정 열두 개가 있는 하루이다
    When 그 하루를 연다
    Then 딸린 할 일을 읽는 요청은 일정마다가 아니라 한 번이다

  # canon: {"schema":1,"at":"2026-11-29T16:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:audit-reads.F6
  @app.day.42
  Scenario: 하루를 열면 그날의 일정만 읽고 그 달 전체는 읽지 않는다
    Given 일정 하나가 있는 하루이다
    When 그 하루를 연다
    Then 그날 일정 읽기는 한 번이고 달의 일정 읽기는 가지 않는다

  # canon: {"schema":1,"at":"2026-11-29T16:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:audit-reads.F6
  @app.day.43
  Scenario: 그날의 일정을 읽지 못할 때는 달에서 읽어 둔 것을 쓴다
    Given 달은 읽었고 그 하루는 읽은 적이 없는데 연결이 끊겼다
    When 그 하루를 연다
    Then 달에서 읽어 둔 그날의 일정이 보인다

  # canon: {"schema":1,"at":"2026-11-29T16:30:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:audit-reads.F5
  @app.perf.04
  Scenario: 기기에서 이미 사라진 사진의 파일은 주소를 만들지 않고 타일은 자리를 지킨다
    Given 올라가길 기다린다고 했지만 기기에는 파일이 없는 사진의 타일이다
    When 타일이 그려진다
    Then 주소를 만들지 않고 그림도 열리지 못한 사진 표시도 없이 자리만 지킨다
