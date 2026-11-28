Feature: weather push
  # canon: {"schema":1,"at":"2026-11-28T09:35:44Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-28T09:35:44Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F4
  @weather.push.01
  Scenario: 기기는 구독에 쓸 공개 키를 받고 개인 키는 받지 않는다
    Given 키 쌍이 있는 서버가 있다
    When 공개 키를 묻는다
    Then 공개 키가 오고 개인 키는 어디에도 없다

  # canon: {"schema":1,"at":"2026-11-28T09:35:52Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F4
  @weather.push.02
  Scenario: 기기는 주소마다 한 줄이고 다시 구독하면 키만 바뀌며 지우면 사라진다
    Given 알림을 허용한 기기가 있다
    When 같은 주소로 다시 구독하고 목록을 읽고 지운다
    Then 한 줄이고 번호가 같고 키는 목록에 없으며 다른 사람에게는 없고 지우면 없어진다

  # canon: {"schema":1,"at":"2026-11-28T09:35:56Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F4
  @weather.push.03
  Scenario: https가 아닌 주소와 키가 아닌 값은 거절된다
    Given https가 아닌 주소와 키가 아닌 값이 있다
    When 구독하려 한다
    Then 400이고 저장된 기기가 없다
