Feature: weather fresh
  # canon: {"schema":1,"at":"2026-11-29T01:44:32Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-29T01:44:32Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F10
  @weather.fresh.01
  Scenario: Cron이 사는 동네의 격자에서 정시의 관측과 반 시간 앞 발표의 초단기예보를 받아 보관한다
    Given 마포구에 사는 사람과 오후 2시 45분이 있다
    When Cron이 낡은 예보를 받는다
    Then 관측은 2시 것과 초단기예보는 1시 30분 발표를 한 번씩 부르고 격자 59,127로 보관된다

  # canon: {"schema":1,"at":"2026-11-29T01:44:38Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:edge
  @flow:weather-rain.F10
  @weather.fresh.02
  Scenario: 발표 사이의 실행은 기상청을 부르지 않고 3시 15분에는 초단기예보를 3시 40분에는 관측을 부른다
    Given 마포구에 사는 사람과 2시 45분에 받은 초단기가 있다
    When 2시 55분부터 3시 50분까지 Cron이 도는 때마다 묻는다
    Then 3시 15분에 초단기예보 하나, 3시 40분에 관측 하나이고 나머지 실행은 초단기를 부르지 않는다

  # canon: {"schema":1,"at":"2026-11-29T01:44:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F10
  @weather.fresh.03
  Scenario: 단기예보가 3시부터 비라 해도 초단기가 앞 여섯 시간을 맑다고 하면 맑게 보이고 그 뒤 시간은 단기예보로 남으며 지금은 관측값이다
    Given 단기예보는 3시부터 비이고 초단기는 맑으며 관측 기온이 7도다
    When 날씨를 읽는다
    Then 앞 여섯 시간은 초단기의 맑음이고 그 뒤는 단기예보의 비이며 오늘의 지금이 7도이고 발표 시각이 가장 새 것이다

  # canon: {"schema":1,"at":"2026-11-29T01:44:54Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F10
  @weather.fresh.04
  Scenario: 동네의 초단기가 한 시간보다 낡았으면 읽을 때 그 자리에서 받고 한 시간 안이면 부르지 않는다
    Given 9시 15분에 받은 초단기가 있다
    When 9시 55분과 10시 20분과 10시 30분에 날씨를 읽는다
    Then 9시 55분에는 부르지 않고 10시 20분에는 실황과 초단기예보를 한 번씩 부르고 10시 30분에는 더 부르지 않는다

  # canon: {"schema":1,"at":"2026-11-29T01:45:02Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:edge
  @flow:weather-rain.F10
  @weather.fresh.05
  Scenario: 낡은 동네를 여섯 사람이 함께 읽어도 기상청은 한 번만 부른다
    Given 초단기가 낡은 같은 동네의 여섯 사람이 있다
    When 여섯 사람이 동시에 날씨를 읽는다
    Then 실황 한 번과 초단기예보 한 번만 부르고 모두 날씨를 받는다

  # canon: {"schema":1,"at":"2026-11-29T01:45:11Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F10
  @weather.fresh.06
  Scenario: 기상청이 이 시간의 자료가 없다고 하면 초단기 없이 단기예보로 보이고 다음 실행이 다시 받는다
    Given 초단기가 아직 없다고 답하는 기상청이 있다
    When Cron과 읽기를 하고 자료가 나온 뒤 Cron을 다시 돌린다
    Then 보관되는 초단기가 없고 오늘의 지금이 없으며 시간은 단기예보이고 나온 뒤에는 둘을 받는다

  # canon: {"schema":1,"at":"2026-11-29T01:45:18Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F10
  @weather.fresh.07
  Scenario: 한 번의 실행은 45번까지만 부르고 가장 빨리 낡는 초단기부터 받으며 다음 실행들이 이어 받아 격자마다 한 번씩 받는다
    Given 격자 서른 곳에 사는 사람이 있다
    When Cron을 거듭 돌린다
    Then 처음 실행은 45번 모두 초단기이고 단기예보는 아직 없고 다음 실행들로 격자마다 한 번씩만 받아 모두 보관된다

  # canon: {"schema":1,"at":"2026-11-29T01:45:29Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F10
  @weather.fresh.08
  Scenario: 초단기가 앞 여섯 시간 안의 오늘 일정에 비를 새로 보면 알림이 한 번 가고 다음 시간에 비가 사라지면 한 줄이 사라지고 알림은 더 가지 않는다
    Given 오늘 오후 6시 야외 일정과 허용한 기기와 단기예보는 맑고 초단기는 6시에 비인 때가 있다
    When Cron과 알림을 돌리고 한 시간 뒤 비가 사라진 예보로 다시 돌린다
    Then 비 소식이 한 줄 보이고 알림이 한 번 가며 한 시간 뒤에는 한 줄이 없고 알림도 더 가지 않는다
