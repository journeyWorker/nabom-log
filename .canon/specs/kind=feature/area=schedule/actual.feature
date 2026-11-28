Feature: schedule actual
  # canon: {"schema":1,"at":"2026-11-27T18:24:35Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-27T18:24:35Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:actual-time.F1
  @schedule.actual.01
  Scenario: 시간 지정 일정을 체크하면 실제 시간이 계획한 시간 그대로 놓이고 계획한 시간은 그대로다
    Given 오늘 오후 7:30에서 9:30까지의 일정이 있다
    When 그 일정을 체크한다
    Then 실제 시간이 19:30에서 21:30이고 계획한 시간도 그대로다

  # canon: {"schema":1,"at":"2026-11-27T18:24:36Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:actual-time.F1
  @schedule.actual.02
  Scenario: 시간이 없거나 여러 날이거나 끝이 없거나 날짜 없는 일을 체크하면 실제 시간은 없고 끝 없는 것은 끝을 적을 수 있다
    Given 종일 일정과 여러 날 일정과 끝 없는 시간 일정과 날짜 없는 할 일이 있다
    When 모두 체크하고 끝 없는 것에 끝을 적는다
    Then 앞의 셋과 할 일에는 실제 시간이 없고 끝 없는 것은 시작에서 적은 끝까지로 남으며 계획한 시간은 그대로다

  # canon: {"schema":1,"at":"2026-11-27T18:24:37Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:actual-time.F2
  @schedule.actual.03
  Scenario: 실제 시간의 끝이나 시작과 끝을 다시 적을 수 있고 계획은 그대로이며 같은 시간은 기록이 늘지 않는다
    Given 체크한 시간 지정 일정이 있다
    When 실제 끝을 늦추고 시작과 끝을 함께 고치고 같은 시간을 다시 보낸다
    Then 읽을 때마다 고친 실제 시간이고 계획한 시간은 그대로이며 같은 시간은 기록이 늘지 않는다

  # canon: {"schema":1,"at":"2026-11-27T18:24:38Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:actual-time.F3
  @schedule.actual.04
  Scenario: 끝이 시작 뒤가 아니거나 시각이 아니거나 안 한 일정이거나 시간 없는 일정이거나 없는 일정이면 거절되고 아무것도 적히지 않는다
    Given 체크한 일정과 안 한 일정과 종일 일정이 있다
    When 끝이 시작과 같거나 앞서게, 24:00이나 한 자리 시나 61분으로, 안 한 일정에, 종일 일정에, 없는 일정에 실제 시간을 적는다
    Then 끝이 문제면 400 /end이고 시각이 틀리면 400이며 안 한 것과 시간 없는 것은 400 /id이고 없는 것은 404이며 기록은 늘지 않는다

  # canon: {"schema":1,"at":"2026-11-27T18:24:39Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:actual-time.F4
  @schedule.actual.05
  Scenario: 끝이 없는 시간 일정을 체크하고 지금 시각을 끝으로 적으면 한 일정이 그 시간으로 남는다
    Given 끝 없는 오후 8시 일정이 있다
    When 체크하고 끝을 21:05로 적는다
    Then 함이고 실제 시간은 20:00에서 21:05이며 계획에는 끝이 없다

  # canon: {"schema":1,"at":"2026-11-27T18:24:40Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:actual-time.F5
  @schedule.actual.06
  Scenario: 체크를 풀면 실제 시간이 지워지고 계획한 시간은 그대로이며 다시 체크하면 계획한 시간에서 시작한다
    Given 실제 시간을 고친 체크한 일정이 있다
    When 체크를 풀고 풀린 일정에 실제 시간을 적어 보고 다시 체크한다
    Then 풀면 실제 시간이 없고 계획은 그대로이며 안 한 일정에는 적을 수 없고 다시 체크하면 계획한 시간이 실제 시간이 된다

  # canon: {"schema":1,"at":"2026-11-27T18:24:41Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:actual-time.F2
  @schedule.actual.07
  Scenario: 실제 시간을 적어도 그달의 계획과 한 것과 못 한 것의 숫자는 그대로다
    Given 한 달에 시간 지정 일정 셋이 있고 둘을 체크했다
    When 한 일정의 실제 끝을 밤늦게, 다른 일정을 계획보다 이른 시간으로 적는다
    Then 그달의 계획과 한 것과 못 한 것과 보너스가 같다

  # canon: {"schema":1,"at":"2026-11-27T18:24:42Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:actual-time.F2
  @schedule.actual.08
  Scenario: 반복 일정의 회차마다 실제 시간이 따로 있고 체크할 때 생기며 풀면 사라지고 안 한 회차에는 적을 수 없다
    Given 월요일마다 오후 7:30에서 9:30까지 하는 반복 일정이 있다
    When 안 한 회차에 적고 두 회차를 체크하고 한 회차의 끝을 고치고 풀고 종일로 바꾼 회차를 체크한다
    Then 안 한 회차는 400 /id이고 체크하면 계획한 시간이 실제 시간이며 회차마다 따로 읽히고 풀면 사라지고 종일 회차에는 없다

  # canon: {"schema":1,"at":"2026-11-27T18:24:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:actual-time.F2
  @schedule.actual.09
  Scenario: 내보내는 캘린더 파일의 끝난 시각은 실제로 끝난 시각이고 시작은 X-NABOM-ACTUAL-START로 적힌다
    Given 실제 시간이 있는 일정과 없는 일정과 실제 시간이 있는 반복의 회차가 있다
    When 캘린더 파일로 내보낸다
    Then COMPLETED가 실제 끝 시각의 UTC이고 시작은 X-NABOM-ACTUAL-START이며 없는 일정은 그날 0시 그대로다
