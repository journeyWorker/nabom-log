Feature: schedule place web
  # canon: {"schema":1,"at":"2026-11-28T01:00:20Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-28T01:00:21Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-place.F1
  @schedule.place-web.01
  Scenario: 장소와 야외를 적은 일정은 서버에 닿기 전에 서버와 같게 그려지고 공백만의 장소는 장소가 없는 것이며 고치면 통째로 바뀐다
    Given 일정이 기기에 읽혀 있다
    When 장소와 야외를 적어 일정을 쓰고 장소를 바꾸고 비우고 야외를 끈다
    Then 화면의 일정은 서버가 같은 쓰기로 만드는 모습과 같고 글은 다듬어지며 지역은 따라오고 빈 글은 장소를 떼고 false는 표시를 뗀다

  # canon: {"schema":1,"at":"2026-11-28T01:00:22Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-place.F1
  @schedule.place-web.02
  Scenario: 반복 일정과 미룬 일정은 장소와 야외를 그대로 이어 가진다
    Given 장소가 있는 일정과 반복이 있다
    When 일정과 반복의 하루를 미룬다
    Then 미룬 일정은 장소와 야외와 사슬의 열쇠를 가지고 반복의 하루도 장소를 가진다

  # canon: {"schema":1,"at":"2026-11-28T01:00:30Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-place.F1
  @schedule.place-web.03
  Scenario: 서버가 받지 않은 장소는 줄이거나 지역을 목록에서 고르라고 또뚱이의 말로 알려 준다
    Given 서버가 100자가 넘는 장소 글이나 목록에 없는 지역으로 쓰기를 거절했다
    When 거절된 쓰기의 까닭을 말한다
    Then 장소를 못 적었다는 한 마디와 할 수 있는 일 한 마디가 있고 다른 거절과 다른 문장이며 서버나 기기를 말하지 않는다
