Feature: weather forecast
  # canon: {"schema":1,"at":"2026-11-28T09:34:29Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-28T09:34:29Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F1
  @weather.forecast.01
  Scenario: Cron이 돈 뒤 마포구 격자 59,127의 단기예보가 보관되고 키는 한 번 인코딩해 보낸다
    Given 키를 넣은 서버와 마포구에 사는 사람이 있다
    When Cron이 낡은 예보를 받는다
    Then 격자 59,127의 단기예보가 발표한 때와 함께 보관되고 키는 인코딩된 채 한 번 보낸다

  # canon: {"schema":1,"at":"2026-11-28T09:34:32Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F1
  @weather.forecast.02
  Scenario: 낡은 것이 없으면 아무것도 묻지 않고 새 발표는 같은 격자의 사람 수와 상관없이 한 번 받는다
    Given 같은 격자에 사는 두 사람이 있다
    When 발표 직후에 Cron이 돌고 다음 발표 뒤에 또 돈다
    Then 앞의 Cron은 묻지 않고 다음은 한 격자에 한 번만 받는다

  # canon: {"schema":1,"at":"2026-11-28T09:34:36Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F1
  @weather.forecast.03
  Scenario: 기상청이 답하지 않으면 앞의 예보가 남고 Cron은 실패하지 않는다
    Given 앞에서 받은 예보와 답하지 않거나 한도나 오류를 말하는 기상청이 있다
    When Cron이 새 예보를 받으려 한다
    Then 받은 것이 없고 앞의 예보가 그대로이며 목록도 그대로다

  # canon: {"schema":1,"at":"2026-11-28T09:34:42Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F1
  @weather.forecast.04
  Scenario: 그날의 호출 한도가 다 됐다고 하면 그 실행에서는 더 묻지 않는다
    Given 한도가 다 됐다고 답하는 기상청이 있다
    When Cron이 돈다
    Then 한 번만 묻고 멈춘다

  # canon: {"schema":1,"at":"2026-11-28T09:34:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:edge
  @flow:weather-rain.F1
  @weather.forecast.05
  Scenario: 두 쪽으로 오는 단기예보는 끝까지 읽는다
    Given 두 쪽으로 나뉘는 단기예보가 있다
    When Cron이 받는다
    Then 두 쪽을 모두 묻고 84시간이 다 있다

  # canon: {"schema":1,"at":"2026-11-28T09:34:50Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F1
  @weather.forecast.06
  Scenario: 오후 6시의 중기예보는 서울.인천.경기의 육상예보와 서울의 기온으로 보관되고 자료 없음이면 다음 Cron이 다시 받는다
    Given 오후 6시 15분이고 아직 발표가 없다고 하는 기상청이 있다
    When Cron이 돌고 발표가 나온 뒤 또 돈다
    Then 처음에는 보관된 것이 없고 다음에는 육상 11B00000과 기온 11B10101이 그날의 발표로 보관된다
