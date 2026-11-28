Feature: schedule repeat web
  # canon: {"schema":1,"at":"2026-11-28T02:30:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-28T02:30:01Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-timeline.F3
  @schedule.repeat-web.01
  Scenario: 일정을 반복으로 바꾸면 서버에 닿기 전에 서버와 같게 그려진다
    Given 시간과 메모와 장소가 있는 일정과 하루 종일인 일정과 이미 한 일정이 기기에 읽혀 있다
    When 각 일정을 매월 반복으로 바꾸는 쓰기를 한다
    Then 그 일정은 없어지고 반복의 날들이 서버가 같은 쓰기로 만드는 모습과 같으며 시간과 메모와 장소를 이어 가지고 한 일정은 그 날에 한 채로 남는다

  # canon: {"schema":1,"at":"2026-11-28T02:30:02Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-timeline.F3
  @schedule.repeat-web.02
  Scenario: 반복이 된 일정에 매달렸던 할 일은 놓아 준다
    Given 일정에 할 일이 매달려 있다
    When 그 일정을 반복으로 바꾼다
    Then 할 일은 그대로 남고 매달린 곳이 없으며 서버가 남기는 모습과 같다

  # canon: {"schema":1,"at":"2026-11-28T02:30:03Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-timeline.F3
  @schedule.repeat-web.03
  Scenario: 반복이 될 수 없는 일정은 서버가 받지 않고 까닭은 반복의 말로 알려 준다
    Given 미룬 일정과 미룸으로 온 일정과 여러 날의 일정과 언젠가의 일정이나 이미 있는 반복이 있다
    When 그 일정들을 반복으로 바꾸려 하고 거절된 쓰기의 까닭을 말한다
    Then 서버는 모두 거절하고 화면은 그대로이며 미룬 적이 있는 일정과 여러 날의 일정은 각자 한 문장을 가진다
