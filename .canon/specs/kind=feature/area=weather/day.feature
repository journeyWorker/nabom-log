Feature: weather day
  # canon: {"schema":1,"at":"2026-11-28T09:34:16Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-28T09:34:16Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:edge
  @flow:weather-rain.F1
  @weather.day.01
  Scenario: 새 발표에 없는 오늘의 앞 시간은 남기고 어제 것은 버린다
    Given 앞의 예보와 새 발표가 있다
    When 두 예보를 합친다
    Then 오늘의 앞 시간이 남고 지난날은 없다

  # canon: {"schema":1,"at":"2026-11-28T09:34:22Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F3
  @weather.day.02
  Scenario: 단기예보가 닿는 날은 시간별이고 닿지 않는 날은 중기예보의 반나절이며 예보가 없는 날은 없다
    Given 단기와 중기와 기온 예보가 있다
    When 날씨의 날들을 만든다
    Then 단기의 날은 체감온도가 든 시간들이고 중기의 날은 오전·오후와 최저·최고이며 예보 없는 날은 없다

  # canon: {"schema":1,"at":"2026-11-28T09:34:55Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F3
  @weather.day.03
  Scenario: 마포구를 고르면 오늘의 시간별 기온과 체감온도와 자외선, 이어지는 날들이 읽힌다
    Given 기온 2도에 풍속 5m/s이고 자외선 7인 예보와 마포구를 고른 사람이 있다
    When 날씨를 읽는다
    Then 오늘은 시간별이고 체감온도 영하 2.4도와 자외선 7이 있으며 단기의 날 뒤로 중기의 날이 이어진다

  # canon: {"schema":1,"at":"2026-11-28T09:35:00Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F3
  @weather.day.04
  Scenario: 오후 6시 발표 뒤에는 중기의 날이 오전·오후와 최저·최고로 읽히고 예보가 닿지 않는 날은 없다
    Given 오후 6시 발표 뒤이고 닷새 뒤 오후가 비인 예보가 있다
    When 날씨를 읽는다
    Then 닷새 뒤는 오전과 오후의 강수확률과 문구와 최저 1도와 최고 8도이며 나흘 뒤는 목록에 없다

  # canon: {"schema":1,"at":"2026-11-28T09:35:09Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F2
  @weather.day.05
  Scenario: 날의 조건과 다른 동네를 걸어 읽을 수 있다
    Given 마포구를 고른 사람이 있다
    When 하루만 읽고 울릉군의 날씨를 읽고 한 번 더 읽는다
    Then 그 하루만 나오고 울릉군은 처음 읽을 땐 비어 있고 받아 온 뒤의 읽기에는 예보가 있다

  # canon: {"schema":1,"at":"2026-11-28T09:35:14Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F2
  @weather.day.06
  Scenario: 동네를 고르기 전에는 빈 목록이고 표에 없는 동네는 거절된다
    Given 동네를 고르지 않은 사람이 있다
    When 날씨를 읽고 표에 없는 동네로 읽는다
    Then 빈 목록이 오고 기상청은 부르지 않으며 표에 없는 동네는 400 INPUT_INVALID다

  # canon: {"schema":1,"at":"2026-11-28T09:35:18Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F3
  @weather.day.07
  Scenario: 기상청이 답하지 않는 동안 날씨는 빈 목록이고 오류가 아니며 일정은 그대로 적힌다
    Given 기상청이 답하지 않고 동네를 고른 사람이 있다
    When 날씨를 읽고 야외 일정을 적는다
    Then 날씨는 빈 목록이고 일정은 적힌다
