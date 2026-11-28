Feature: weather source
  # canon: {"schema":1,"at":"2026-11-28T09:36:53Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-28T09:36:53Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F1
  @weather.source.01
  Scenario: 키는 한 번 인코딩해 보내고 코드를 단 답은 이유가 나뉜다
    Given 결과 코드 03과 22와 30과 99를 답하는 기상청이 있다
    When 중기예보를 받는다
    Then 자료 없음, 한도, 키, 받지 못함으로 나뉘고 키는 한 번만 인코딩된다

  # canon: {"schema":1,"at":"2026-11-28T09:37:00Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F1
  @weather.source.02
  Scenario: 키가 없으면 묻기 전에 거절하고 오류에 키가 실려 나가지 않는다
    Given 키가 없는 경우와 주소에 키가 든 오류가 있다
    When 중기예보를 받는다
    Then 키 없음으로 거절되고 묻지 않으며 오류 글에 키가 없다

  # canon: {"schema":1,"at":"2026-11-28T09:37:04Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F1
  @weather.source.03
  Scenario: 게이트웨이 오류와 기상청의 답이 아닌 글은 자료가 아니라 받지 못함이다
    Given 502를 답하는 경우와 로그인 화면을 돌려주는 경우가 있다
    When 중기예보를 받는다
    Then 둘 다 받지 못함이다
