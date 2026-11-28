Feature: weather profile
  # canon: {"schema":1,"at":"2026-11-28T09:35:23Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-28T09:35:23Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F2
  @weather.profile.01
  Scenario: 고른 동네는 계정에 남아 다른 기기에서도 같고 다른 사람의 것이 아니다
    Given 동네를 고른 사람과 다른 사람이 있다
    When 다른 기기로 로그인해 프로필을 읽는다
    Then 같은 동네가 나오고 다른 사람은 동네가 없다

  # canon: {"schema":1,"at":"2026-11-28T09:35:29Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F2
  @weather.profile.02
  Scenario: 시·군·구 표에 없는 동네는 거절되고 앞의 동네가 남는다
    Given 동네를 고른 사람이 있다
    When 표에 없는 동네를 고르려 한다
    Then 400이고 앞의 동네가 그대로다

  # canon: {"schema":1,"at":"2026-11-28T09:35:34Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F2
  @weather.profile.03
  Scenario: 로그인하지 않은 요청은 401이다
    Given 로그인하지 않은 요청이 있다
    When 프로필과 날씨를 읽는다
    Then 401이다
