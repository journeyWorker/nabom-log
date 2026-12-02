Feature: app empty
  # canon: {"schema":1,"at":"2026-11-29T01:10:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-29T01:11:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:release-judge.F1
  @app.empty.01
  Scenario: 아무것도 남기지 않은 계정의 사진첩은 무엇이 모이는지 한 줄과 첫 행동을 준다
    Given 사진도 일기도 없는 계정이다
    When 사진첩을 연다
    Then 남긴 사진과 일기가 모인다는 한 줄과 오늘 기록 남기기가 있고 누르면 오늘의 회고가 열린다

  # canon: {"schema":1,"at":"2026-11-29T01:12:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:release-judge.F1
  @app.empty.02
  Scenario: 성장 탭은 이번 달에는 모이는 것과 첫 행동을 주고 다른 달에는 같은 카드에 이번 달로 가는 길을 준다
    Given 아무것도 시작하지 않은 계정이다
    When 성장 탭의 이번 달과 다른 달을 연다
    Then 이번 달에는 모이는 것의 한 줄과 오늘 일정 추가가 있고 다른 달에는 같은 한 줄과 이번 달 보기가 있어 누르면 이번 달이다

  # canon: {"schema":1,"at":"2026-12-02T16:35:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r2"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:release-judge.F1
  @app.empty.03
  Scenario: 다른 달의 이번 달 보기를 누르면 초점이 이번 달의 이름에 있다
    Given 아무것도 시작하지 않은 계정의 성장 탭 다른 달이다
    When 이번 달 보기를 누른다
    Then 이번 달이고 초점이 머리의 달 이름에 있다
