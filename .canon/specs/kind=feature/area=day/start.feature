Feature: day start
  # canon: {"schema":1,"at":"2026-11-29T07:28:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-29T07:28:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:day-start
  @lane:behavior
  @case:happy
  @flow:day-start.F1
  @day.start.01
  Scenario: 하루 시작 시각은 고르기 전에는 6시이고 고른 시각은 모든 기기에서 같으며 동네와 시각은 따로 바뀐다
    Given 로그인한 사람과 다른 기기와 다른 사람이 있다
    When 시각을 고르고 다른 기기로 읽고 동네와 시각을 따로, 또 함께 바꾼다
    Then 처음은 6시이고 고른 시각이 다른 기기에서도 읽히며 한쪽만 보내면 다른 쪽은 그대로이고 다른 사람은 6시다

  # canon: {"schema":1,"at":"2026-11-29T07:28:54Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:day-start
  @lane:behavior
  @case:failure
  @flow:day-start.F1
  @day.start.02
  Scenario: 정시가 아닌 값은 거절되고 앞의 시각이 남으며 바꿀 것이 없는 요청과 로그인 없는 요청도 거절된다
    Given 시각을 4시로 고른 사람이 있다
    When 24와 음수와 소수와 글자와 빈 요청을 보내고 로그인 없이 보낸다
    Then 400 INPUT_INVALID이고 4시가 그대로이며 로그인 없는 요청은 401이다

  # canon: {"schema":1,"at":"2026-11-29T07:29:03Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:day-start
  @lane:behavior
  @case:failure
  @flow:day-start.F2
  @day.start.03
  Scenario: 기기가 보낸 날짜는 그 사람의 하루와 하루까지만 다를 수 있다: 하루를 23시에 시작하는 사람은 낮에 하루 뒤처진다
    Given 23시에 시작하는 사람과 6시에 시작하는 사람이 같은 낮에 일정을 미룬다
    When 내일의 날짜와 오늘의 날짜와 모레의 날짜로 미룬다
    Then 23시에 시작하는 사람은 내일 날짜가 400 /today이고 오늘 날짜는 되며 6시에 시작하는 사람은 내일은 되고 모레는 400이다

  # canon: {"schema":1,"at":"2026-11-29T07:29:08Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:day-start
  @lane:behavior
  @case:failure
  @flow:day-start.F2
  @day.start.04
  Scenario: 달의 숫자는 그 사람의 하루를 기준으로 읽어 같은 날짜가 한 사람에게는 거절되고 다른 사람에게는 읽힌다
    Given 23시에 시작하는 사람과 6시에 시작하는 사람이 있다
    When 내일을 기준일로 달의 숫자를 읽는다
    Then 23시 사람은 400 /where/asOf이고 오늘은 읽히며 6시 사람은 내일이 읽힌다

  # canon: {"schema":1,"at":"2026-11-29T07:29:13Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:day-start
  @lane:behavior
  @case:happy
  @flow:day-start.F2
  @day.start.05
  Scenario: 새벽에 어제의 날짜로 한 해냄은 어제의 하루에 붙고 그 사람의 하루에서 이틀 떨어진 날짜는 거절된다
    Given 6시에 시작하는 사람과 어제의 일정이 있다
    When 새벽 1시 30분에 어제의 날짜로 해냄을 하고 모레의 날짜로 하려 한다
    Then 해냄이 어제에 붙고 모레의 날짜는 400이다

  # canon: {"schema":1,"at":"2026-11-29T07:29:17Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:day-start
  @lane:behavior
  @case:edge
  @flow:day-start.F2
  @day.start.06
  Scenario: 제보의 날은 그 사람의 하루라서 새벽에 6시 시작은 어제이고 자정 시작은 오늘이다
    Given 6시에 시작하는 사람과 0시에 시작하는 사람이 있다
    When 새벽 1시 30분에 제보를 보낸다
    Then 6시 사람의 제보는 어제의 날이고 0시 사람의 제보는 오늘의 날이다

  # canon: {"schema":1,"at":"2026-11-29T07:29:20Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:day-start
  @lane:behavior
  @case:happy
  @flow:day-start.F8
  @day.start.07
  Scenario: 새벽에 날씨의 첫 날은 어제의 날짜이고 지금 관측한 값이 있으며 하루가 시작하면 오늘이 첫 날이다
    Given 6시에 시작하는 사람과 마포구가 있다
    When 새벽 1시 30분과 6시 15분에 날씨를 읽는다
    Then 새벽에는 어제가 첫 날이고 지금의 기온이 있으며 자정 뒤의 시간은 다음 날이고 6시 15분에는 오늘이 첫 날이다

  # canon: {"schema":1,"at":"2026-11-29T07:29:25Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:day-start
  @lane:behavior
  @case:failure
  @flow:day-start.F8
  @day.start.08
  Scenario: 어제의 하루에 붙은 밤 11시 야외 일정은 새벽에 지난 시간이라 소식이 없고 같은 하루의 새벽 2시 일정은 새벽의 예보로 판단한다
    Given 6시에 시작하는 사람과 어제 밤 11시와 새벽 2시의 야외 일정과 그 시간의 비 예보가 있다
    When 새벽 1시 30분에 비 소식을 읽는다
    Then 새벽 2시 일정의 소식만 있고 밤 11시 일정에는 없다

  # canon: {"schema":1,"at":"2026-11-29T07:29:29Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:day-start
  @lane:behavior
  @case:happy
  @flow:day-start.F2
  @day.start.09
  Scenario: 하루는 시작 시각에 바뀌어 5시 59분은 어제이고 6시는 오늘이며 자정 시작은 자정에 바뀐다
    Given 6시와 0시와 23시에 시작하는 사람이 있다
    When 여러 시각의 사람의 날을 묻는다
    Then 6시 시작은 5시 59분이 어제 6시가 오늘이고 0시 시작은 자정에 바뀌며 23시 시작은 정오에 어제다

  # canon: {"schema":1,"at":"2026-11-29T07:29:35Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:day-start
  @lane:behavior
  @case:edge
  @flow:day-start.F2
  @day.start.10
  Scenario: 그날의 분은 그 날의 자정에서 세어 새벽 1시 30분은 1530분이고 시작 전의 시각이 새벽인지 안다
    Given 6시에 시작하는 사람과 새벽 1시 30분이 있다
    When 하루의 분을 묻는다
    Then 1530분이고 자정 시작이면 90분이며 6시 전 시각은 새벽이고 6시는 아니다

  # canon: {"schema":1,"at":"2026-11-29T07:29:40Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:day-start
  @lane:behavior
  @case:happy
  @flow:day-start.F7
  @day.start.11
  Scenario: 시작 시각보다 앞선 일정은 다음 날 새벽의 것이라 다음 날의 예보로 판단하고 일정의 날로 말한다
    Given 6시에 시작하는 사람의 새벽 2시 일정과 다음 날 새벽에 비 예보가 있다
    When 비 소식을 가린다
    Then 일정의 날로 비 소식이 걸리고 자정에 시작하는 사람이면 걸리지 않고 6시의 일정도 걸리지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:29:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:day-start
  @lane:behavior
  @case:failure
  @flow:day-start.F8
  @day.start.12
  Scenario: 지나간 시간은 그 사람의 하루의 자정에서 센 분으로 가려 새벽 1시 30분에 밤 11시 일정은 지났고 새벽 2시 일정은 아니다
    Given 6시에 시작하는 사람의 밤 11시와 새벽 2시 일정과 두 시간의 비 예보가 있다
    When 새벽 1시 30분 기준으로 비 소식을 가린다
    Then 밤 11시 일정은 소식이 없고 새벽 2시 일정은 있으며 지난 시간을 가리지 않으면 밤 11시도 걸린다

  # canon: {"schema":1,"at":"2026-11-29T07:29:52Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:day-start
  @lane:behavior
  @case:edge
  @flow:day-start.F8
  @day.start.13
  Scenario: 어제의 시간이 모두 지났어도 어제가 첫 날이고 지금 관측한 값을 가진다
    Given 어제의 시간이 없는 단기예보와 새벽의 관측이 있다
    When 6시에 시작하는 사람의 날씨를 만든다
    Then 첫 날이 어제이고 시간이 없으며 지금의 기온이 있고 다음 날에는 지금이 없다

  # canon: {"schema":1,"at":"2026-11-29T07:29:58Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:day-start
  @lane:behavior
  @case:failure
  @flow:day-start.F7
  @day.start.14
  Scenario: 시작 시각 전의 일정은 그 날짜에 적히고 그 날짜로 읽히며 자정을 넘는 시간은 여전히 거절된다
    Given 6시에 시작하는 사람이 있다
    When 새벽 1시에서 2시의 일정과 밤 11시에서 새벽 1시의 일정을 적고 읽는다
    Then 새벽 일정은 그 날짜에 있고 다음 날에는 없으며 자정을 넘는 시간은 400 INPUT_INVALID다
