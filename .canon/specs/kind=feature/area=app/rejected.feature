Feature: app rejected
  # canon: {"schema":1,"at":"2026-11-26T00:53:54Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-26T00:53:54Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:rejected-records.F1
  @app.rejected.01
  Scenario: 서버가 거절한 기록 2개는 반영하지 못한 기록 2개로 세어지고 열면 종류와 날짜와 글과 이유가 보인다
    Given 연결 없이 적은 일정 2개를 서버가 거절했다
    When 반영하지 못한 기록 2개를 연다
    Then 기록마다 종류와 날짜와 글과 이유가 보이고 이유에 내부 코드가 없다

  # canon: {"schema":1,"at":"2026-11-26T00:53:55Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:rejected-records.F2
  @app.rejected.02
  Scenario: 하루 한도로 거절된 제보를 다시 보내기하면 올라가고 목록에서 빠진다
    Given 하루 한도로 거절된 제안이 있다
    When 내일 서버가 받을 때 다시 보내기를 누른다
    Then 제안이 서버에 올라가고 목록에서 빠진다

  # canon: {"schema":1,"at":"2026-11-26T00:53:56Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:rejected-records.F3
  @app.rejected.03
  Scenario: 반영하지 못한 기록은 지우기를 확인하면 기기에서 사라지고 수가 줄어든다
    Given 반영하지 못한 기록 2개가 있다
    When 하나의 지우기를 누르고 확인한다
    Then 그 기록이 사라지고 수가 1개로 줄며 다른 기록은 남는다

  # canon: {"schema":1,"at":"2026-11-26T00:53:57Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:rejected-records.F4
  @app.rejected.04
  Scenario: 연결을 끊고 적은 기록 3개는 올라갈 차례대로 아직 올리지 못한 기록에 보인다
    Given 연결 없이 적은 기록 3개가 있다
    When 아직 올리지 못한 기록을 열고 연결이 돌아온다
    Then 올라갈 차례대로 3줄이 보이고 올라간 뒤에는 그 줄이 사라진다

  # canon: {"schema":1,"at":"2026-11-26T00:53:59Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:rejected-records.F5
  @app.rejected.05
  Scenario: 너무 오래 올리지 못해 거절된 기록은 이유와 다시 보내기가 보이고 누르면 새 쓰기로 올라간다
    Given 90일 전에 만든 쓰기를 서버가 받지 않았다
    When 목록에서 다시 보내기를 누른다
    Then 이유와 다시 보내기가 보이고 누르면 새 쓰기로 올라가 목록에서 빠진다

  # canon: {"schema":1,"at":"2026-11-26T00:54:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:rejected-records.F6
  @app.rejected.06
  Scenario: 로그아웃하면 확인 뒤 반영하지 못한 기록이 기기에서 지워져 다른 계정에게도 앞 계정에게도 없고 로그인이 만료된 경우에만 그 계정이 다시 로그인하면 돌아온다
    Given 한 계정의 반영하지 못한 기록이 있는 기기에서 그 계정이 로그아웃하거나 로그인이 만료된 뒤 다른 계정이 로그인했다
    When 반영하지 못한 기록을 열고 앞 계정이 다시 로그인한다
    Then 로그아웃했다면 어느 계정에도 보이지 않고 돌아오지 않으며 로그인이 만료됐다면 다른 계정에는 보이지 않고 그 계정의 저장소에만 있다가 앞 계정이 다시 로그인하면 보인다

  # canon: {"schema":1,"at":"2026-11-26T01:10:51Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:rejected-records.F2
  @app.rejected.07
  Scenario: 이미 지운 일정에는 다시 보내기가 없고 지우기만 있으며 다시 보내도 거절되면 새 이유와 함께 목록에 돌아온다
    Given 이미 지운 일정에 대한 기록과 하루 한도에 걸렸던 기록이 반영하지 못한 기록에 있다
    When 목록을 열고 한도 기록을 다시 보내 다시 거절된다
    Then 지운 일정의 기록에는 다시 보내기가 없고 지우기만 있으며 거절된 기록은 새 이유와 함께 목록에 돌아온다

  # canon: {"schema":1,"at":"2026-11-26T01:10:52Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:rejected-records.F3
  @app.rejected.08
  Scenario: 지우기 확인에서 취소를 누르면 기록도 수도 바뀌지 않는다
    Given 반영하지 못한 기록이 있다
    When 지우기를 누르고 확인 창에서 취소를 누른다
    Then 기록과 수가 그대로다

  # canon: {"schema":1,"at":"2026-11-26T01:10:53Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:rejected-records.F4
  @app.rejected.09
  Scenario: 올라가려다 서버가 거절한 기록은 아직 올리지 못한 기록에서 빠져 반영하지 못한 기록에 이유와 함께 보인다
    Given 연결 없이 적은 기록 3개가 있다
    When 연결이 돌아오고 서버가 거절한다
    Then 아직 올리지 못한 기록 구역은 사라지고 반영하지 못한 기록 3개가 이유와 함께 보인다

  # canon: {"schema":1,"at":"2026-11-26T01:10:54Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:rejected-records.F5
  @app.rejected.10
  Scenario: 앱은 반영하지 못한 기록을 같은 키로 스스로 다시 보내지 않는다
    Given 너무 오래 올리지 못해 거절된 기록이 있다
    When 앱을 다시 열고 연결이 끊겼다 돌아온다
    Then 그 기록은 목록에 그대로 있고 서버로 다시 보내지지 않는다

  # canon: {"schema":1,"at":"2026-11-26T01:10:55Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:rejected-records.F6
  @app.rejected.11
  Scenario: 로그인이 만료된 계정의 반영하지 못한 기록은 다른 계정이 지우지 못하고 그 계정의 저장소에 그대로 남는다
    Given 로그인이 만료된 한 계정의 반영하지 못한 기록이 그 계정의 저장소에 남은 기기에서 다른 계정이 로그인했다
    When 그 기록을 지우려 한다
    Then 지워지지 않고 앞 계정의 기록이 앞 계정의 저장소에 그대로 남는다

  # canon: {"schema":1,"at":"2026-11-26T01:10:57Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:rejected-records.F1
  @app.rejected.12
  Scenario: 기기가 기록을 읽지 못하면 이유와 다시 시도가 보이고 누르면 목록이 열린다
    Given 기기가 쓴 기록을 읽지 못한다
    When 반영하지 못한 기록을 열고 다시 시도를 누른다
    Then 이유와 다시 시도가 보이고 누르면 목록이 열린다

  # canon: {"schema":1,"at":"2026-11-29T03:01:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:rejected-records.F1
  @app.rejected.13
  Scenario: 반영하지 못한 기록은 무엇에 대한 것이고 무엇을 하려던 것인지를 또뚱이의 말로 알려 준다
    Given 다른 곳에서 지워진 일정의 시간 바꾸기를 서버가 받지 않았다
    When 반영하지 못한 기록 목록을 연다
    Then 일정 이름과 시간 바꾸기가 보이고 이유는 줄이나 서버를 말하지 않으며 지우는 단추는 이 기록 치우기이고 설명은 이 기록만 치운다고 말한다

  # canon: {"schema":1,"at":"2026-11-29T03:02:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:rejected-records.F1
  @app.rejected.14
  Scenario: 머리의 빨간 경고는 처음 말할 때만 빨갛고 목록을 본 뒤에는 표시만 남으며 더 새로운 거절이 오면 다시 빨갛다
    Given 반영하지 못한 기록이 하나 있다
    When 목록을 열었다가 다른 화면에서 머리를 보고 새 거절이 생긴 뒤 다시 본다
    Then 처음에는 빨갛고 본 뒤에는 빨강 없이 같은 표시이며 새 거절 뒤에는 다시 빨갛다
