Feature: schedule rule
  # canon: {"schema":1,"at":"2026-11-27T02:15:07Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-27T02:15:07Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:recurrence-rules.F1
  @schedule.rule.01
  Scenario: 11/28 토요일에 매월 둘째 토요일로 반복을 만들면 12/12와 이듬해 같은 규칙의 날에 회차가 있다
    Given 로그인한 사람이 있다
    When 11/28에 매월 둘째 토요일 반복을 만들고 회차를 펼친다
    Then 첫 회차는 12/12이고 이듬해의 둘째 토요일마다 회차가 있으며 읽은 반복의 규칙은 표준 반복 표기다

  # canon: {"schema":1,"at":"2026-11-27T02:15:09Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:recurrence-rules.F1
  @schedule.rule.02
  Scenario: 요일 없는 매주 규칙과 다섯째 요일과 읽지 못하는 규칙은 거절되고 이유가 규칙 칸에 말해진다
    Given 로그인한 사람이 있다
    When 요일을 고르지 않은 매주, 다섯째 요일, 모르는 조각이 든 규칙으로 반복을 만든다
    Then 400 INPUT_INVALID이고 이유가 /rrule에 적히며 반복이 생기지 않는다

  # canon: {"schema":1,"at":"2026-11-27T02:15:10Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:recurrence-rules.F2
  @schedule.rule.03
  Scenario: 매월 31일은 4월에 30일에 나오고 말일은 5월에 31일이며 30일은 5월에도 30일이다
    Given 시작을 1월로 하는 31일과 30일과 말일의 반복이 있다
    When 석 달에서 여섯 달의 회차를 펼친다
    Then 31일은 짧은 달 말일에, 30일은 31일이 있는 달에서도 30일에, 말일은 모든 달의 마지막 날에 나온다

  # canon: {"schema":1,"at":"2026-11-27T02:15:12Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:recurrence-rules.F2
  @schedule.rule.04
  Scenario: 어느 달에서도 회차가 사라지지 않아서 29~31일을 그대로 적은 규칙은 거절되고 보정 규칙은 열두 달 모두에 회차가 있다
    Given 로그인한 사람이 있다
    When BYMONTHDAY=31만 적은 규칙으로 만들고 보정 규칙의 열두 달을 펼친다
    Then 그대로 적은 규칙은 400이고 보정 규칙은 열두 달마다 회차 하나가 있다

  # canon: {"schema":1,"at":"2026-11-27T02:15:13Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:recurrence-rules.F3
  @schedule.rule.05
  Scenario: 끝을 횟수 3으로 하면 회차가 셋이고 날짜까지로 하면 그 날 뒤에는 없다
    Given 로그인한 사람이 있다
    When 횟수 3인 반복과 날짜까지인 반복을 만들고 펼친다
    Then 횟수 3은 회차 셋뿐이고 날짜까지는 그 날의 회차가 마지막이다

  # canon: {"schema":1,"at":"2026-11-27T02:15:14Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:recurrence-rules.F3
  @schedule.rule.06
  Scenario: 끝 날짜가 시작보다 앞서거나 횟수가 0이거나 둘을 함께 주면 거절된다
    Given 로그인한 사람이 있다
    When 시작보다 이른 UNTIL, COUNT=0, COUNT와 UNTIL을 함께 준다
    Then 400 INPUT_INVALID이고 반복이 생기지 않는다

  # canon: {"schema":1,"at":"2026-11-27T02:15:16Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:recurrence-rules.F4
  @schedule.rule.07
  Scenario: 일정 하나를 반복으로 바꾸면 그 일정의 날짜가 첫 회차이고 시간과 메모와 제목이 이어진다
    Given 시간과 메모가 있는 일정이 있다
    When 그 일정을 반복으로 바꾼다
    Then 일정은 없어지고 같은 날이 첫 회차인 반복이 생기며 시간과 메모와 제목이 같다

  # canon: {"schema":1,"at":"2026-11-27T02:15:17Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:recurrence-rules.F4
  @schedule.rule.08
  Scenario: 이미 한 일정의 함은 첫 회차에 남고 미룬 일정과 여러 날 일정과 언젠가의 일은 반복이 되지 않는다
    Given 한 일정과 미룬 일정과 여러 날 일정과 언젠가의 일이 있다
    When 각각 반복으로 바꾼다
    Then 한 일정은 첫 회차가 함인 채 바뀌고 나머지는 400이며 아무것도 바뀌지 않는다

  # canon: {"schema":1,"at":"2026-11-27T02:15:19Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:recurrence-rules.F5
  @schedule.rule.09
  Scenario: 이 일정부터 시간을 바꾸면 앞 회차는 그대로이고 뒤 회차만 바뀐다
    Given 시간이 있는 반복이 있다
    When 셋째 회차부터 시간을 바꾼다
    Then 앞 회차는 처음 시간이고 그 회차부터는 새 시간이며 반복은 하나다

  # canon: {"schema":1,"at":"2026-11-27T02:15:20Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:recurrence-rules.F5
  @schedule.rule.10
  Scenario: 모든 일정으로 규칙을 바꾸면 회차 전체가 새 규칙을 따르되 이미 한 회차는 남는다
    Given 지난 회차를 하나 한 반복이 있다
    When 모든 일정으로 규칙과 제목을 바꾼다
    Then 새 규칙의 날들이 나오고 한 회차는 새 규칙이 만들지 않는 날이어도 그대로 남는다

  # canon: {"schema":1,"at":"2026-11-27T02:15:22Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:recurrence-rules.F5
  @schedule.rule.11
  Scenario: 지난 회차의 기록은 어떤 범위의 고치기와 지우기에도 남고 이 일정부터에 회차가 아닌 날이나 날짜 없이 주면 거절된다
    Given 지난 회차를 한 반복이 있다
    When 이 일정부터와 모든 일정으로 지우고 회차가 아닌 날이나 날짜 없는 이 일정부터를 준다
    Then 한 회차는 남고 회차가 아닌 날은 404이며 날짜 없는 것은 400이다

  # canon: {"schema":1,"at":"2026-11-27T02:15:23Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:recurrence-rules.F5
  @schedule.rule.12
  Scenario: 이 일정만 고치면 그 회차의 제목과 시간만 바뀌고 이 일정만 지우면 그 회차만 빠진다
    Given 반복이 있다
    When 한 회차의 제목과 시간을 고치고 다른 회차를 지운다
    Then 그 회차만 바뀌고 다른 회차는 그대로이며 지운 회차만 없다

  # canon: {"schema":1,"at":"2026-11-27T02:15:25Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:recurrence-rules.F6
  @schedule.rule.13
  Scenario: 한 회차를 함으로 바꾸거나 미루면 다른 회차는 그대로이고 미룬 회차는 반복에서 떨어진 일정이다
    Given 시간과 메모가 있는 반복이 있다
    When 한 회차를 함으로 바꾸고 다른 회차를 미룬다
    Then 다른 회차는 그대로이고 미룬 회차는 시간과 메모를 가진 독립 일정이 된다

  # canon: {"schema":1,"at":"2026-11-27T02:15:26Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:recurrence-rules.F6
  @schedule.rule.14
  Scenario: 규칙이 만들지 않는 날이나 지운 회차는 함으로 바꿀 수 없다
    Given 반복이 있고 한 회차는 지워져 있다
    When 규칙이 만들지 않는 날과 지운 회차를 함으로 바꾼다
    Then 404이고 아무 기록도 생기지 않는다

  # canon: {"schema":1,"at":"2026-11-27T02:15:28Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:recurrence-rules.F2
  @schedule.rule.15
  Scenario: 예전 매월 반복은 규칙으로 한 번 옮겨져 같은 날에 나오고 예전 기록도 같은 규칙으로 읽힌다
    Given 규칙이 매월 날짜이던 때의 반복 행과 기록이 있다
    When 새 이전을 적용하고 예전 시작 기록을 다시 읽는다
    Then 31일과 29일과 말일과 26일이 보정 규칙과 말일과 날짜 규칙으로 바뀌고 예전 기록은 같은 규칙이 된다

  # canon: {"schema":1,"at":"2026-11-27T02:15:29Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:recurrence-rules.F6
  @schedule.rule.16
  Scenario: 내보낸 달력 파일에 규칙과 끝과 고친 구간과 이 회차만의 변경이 담긴다
    Given 끝이 있는 반복과 이 일정부터 바뀐 반복이 있다
    When 달력 파일로 내보낸다
    Then 구간마다 RRULE이 있고 끝은 UNTIL로 접혀 있으며 이 회차만의 변경은 RECURRENCE-ID다

  # canon: {"schema":1,"at":"2026-11-27T02:15:31Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:recurrence-rules.F1
  @schedule.rule.17
  Scenario: RFC 5545의 예시 규칙들이 표준이 적은 날들을 만든다
    Given 표준의 반복 예시 규칙이 있다
    When 펼친다
    Then 표준의 날들과 같다

  # canon: {"schema":1,"at":"2026-11-27T02:20:27Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:recurrence-rules.F1
  @schedule.rule.18
  Scenario: 표준 반복 라이브러리는 Temporal이 없는 workerd에서 돌고 같은 날들을 만든다
    Given 서버를 돌리는 workerd에는 Temporal이 없다
    When 서버와 같은 코드를 workerd에 올려 규칙을 펼친다
    Then Temporal이 채워져 있고 서버가 펼친 날들과 같은 날들이 나온다
