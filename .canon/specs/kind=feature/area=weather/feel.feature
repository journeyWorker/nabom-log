Feature: weather feel
  # canon: {"schema":1,"at":"2026-11-28T09:31:40Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-28T09:31:40Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F3
  @weather.feel.01
  Scenario: 겨울에 기온 2도에 풍속 5m/s이면 체감온도는 영하 2.4도쯤이고 보일 만큼 다르다
    Given 겨울 낮의 기온 2도와 풍속 5m/s가 있다
    When 체감온도를 셈한다
    Then 영하 2.4도쯤이고 기온과 2도 넘게 달라 보인다

  # canon: {"schema":1,"at":"2026-11-28T09:31:49Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F3
  @weather.feel.02
  Scenario: 겨울에 기온이 12도이거나 바람이 약하면 체감온도가 없고 2도 미만의 차이는 보이지 않는다
    Given 겨울 낮의 기온 12도, 또는 풍속 1m/s가 있다
    When 체감온도를 셈한다
    Then 체감온도가 없고 차이가 2도 미만이면 보이지 않는다

  # canon: {"schema":1,"at":"2026-11-28T09:31:55Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F3
  @weather.feel.03
  Scenario: 여름에 기온 34도와 습도 70퍼센트이면 체감온도가 기온보다 높고 습도가 없으면 없다
    Given 여름 낮의 기온 34도와 습도 70퍼센트가 있다
    When 체감온도를 셈한다
    Then 기온보다 높게 나오고 습도가 없으면 체감온도가 없다
