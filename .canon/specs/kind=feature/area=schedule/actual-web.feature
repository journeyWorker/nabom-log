Feature: schedule actual web
  # canon: {"schema":1,"at":"2026-11-28T01:00:23Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-28T01:00:24Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:actual-time.F1
  @schedule.actual-web.01
  Scenario: 시간 있는 일정을 함으로 체크하면 실제 시간이 계획한 시간과 같게 놓이고 고치면 계획은 그대로 둔 채 실제 시간만 바뀐다
    Given 시간이 있는 일정과 끝 없는 일정과 반복이 기기에 읽혀 있다
    When 체크하고 실제 시간을 쓴다
    Then 화면은 서버와 같고 계획한 시간은 그대로이며 끝 없는 일정은 쓰기 전까지 실제 시간이 없다

  # canon: {"schema":1,"at":"2026-11-28T01:00:25Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:actual-time.F5
  @schedule.actual-web.02
  Scenario: 체크를 풀면 실제 시간이 함께 없어진다
    Given 실제 시간을 쓴 일정이 있다
    When 체크를 푼다
    Then 일정에는 계획한 시간만 있고 서버와 같다

  # canon: {"schema":1,"at":"2026-11-28T01:00:26Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:actual-time.F1
  @schedule.actual-web.03
  Scenario: 함이 아닌 일정, 종일 일정, 끝이 시작보다 앞선 시간은 그리지 않고 거절되면 문장으로 말한다
    Given 시간 일정과 종일 일정이 있고 서버가 쓰기를 거절한다
    When 실제 시간을 쓴다
    Then 화면의 일정은 그대로이고 거절의 항목마다(/id, /end) 걸린 시간을 말하는 문장이 있다

  # canon: {"schema":1,"at":"2026-11-28T01:00:27Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:actual-time.F1
  @schedule.actual-web.04
  Scenario: 서버가 받지 않은 실제 시간은 화면을 서버의 모습으로 돌려놓는다
    Given 해내지 않은 일정이 서버에 있다
    When 그 일정의 실제 시간을 쓴다
    Then 거절된 쓰기가 남고 일정은 해내지 않은 모습 그대로이며 문장은 서버나 기기를 말하지 않는다

  # canon: {"schema":1,"at":"2026-11-28T01:00:28Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:actual-time.F1
  @schedule.actual-web.05
  Scenario: 연결 없이 장소를 적어 쓴 시간 일정을 체크하고 실제 시간을 쓰면 연결이 돌아온 뒤 서버가 가진 일정과 같다
    Given 연결이 끊겼고 읽은 날이 있다
    When 장소와 야외와 시간이 있는 일정을 쓰고 체크하고 실제 시간을 쓰고 연결이 돌아온다
    Then 차례마다 화면이 바뀌고 서버가 받은 뒤에도 같으며 계획한 시간과 장소는 그대로다
