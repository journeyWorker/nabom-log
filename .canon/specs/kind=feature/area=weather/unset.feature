Feature: weather unset
  # canon: {"schema":1,"at":"2026-11-28T09:36:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-28T09:36:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F1
  @weather.unset.01
  Scenario: 키가 없는 서버에서 날씨는 빈 목록이고 오류가 아니며 기상청은 부르지 않고 일정은 그대로 적힌다
    Given 기상청 키가 없는 서버가 있다
    When 동네를 고르고 날씨를 읽고 일정을 적는다
    Then 날씨는 빈 목록이고 호출은 없고 일정은 적힌다

  # canon: {"schema":1,"at":"2026-11-28T09:36:49Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F4
  @weather.unset.02
  Scenario: 알림 키 쌍이 없는 서버는 공개 키를 주지 않고 보내지 않는다
    Given 알림 키 쌍이 없는 서버가 있다
    When 공개 키를 묻고 알림을 보낸다
    Then 공개 키가 없고 아무것도 가지 않는다
