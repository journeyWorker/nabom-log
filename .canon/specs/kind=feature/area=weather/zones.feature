Feature: weather zones
  # canon: {"schema":1,"at":"2026-11-28T09:32:29Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-28T09:32:29Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F8
  @weather.zones.01
  Scenario: 구역 목록으로 256개 시·군·구가 모두 이어지고 마포구는 서울 기온 구역에 이어진다
    Given 기상청의 구역 목록이 있다
    When 지역 표를 구역에 잇는다
    Then 256개가 모두 이어지고 마포구는 기온 구역 11B10101과 육상 구역 11B00000이다

  # canon: {"schema":1,"at":"2026-11-28T09:32:39Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F8
  @weather.zones.02
  Scenario: 중기 육상예보가 답하지 않는 울릉군은 육상 구역이 없고 기온 구역만 있다
    Given 기상청의 구역 목록이 있다
    When 울릉군을 잇는다
    Then 육상 구역이 없고 도시 구역만 있다

  # canon: {"schema":1,"at":"2026-11-28T09:32:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:edge
  @flow:weather-rain.F8
  @weather.zones.03
  Scenario: 같은 이름의 구역이 둘이면 가까운 쪽에 잇고 육상 구역은 열 곳 안에서만 나온다
    Given 같은 이름의 시가 둘인 구역 목록이 있다
    When 광주시와 광주광역시를 잇는다
    Then 두 곳은 서로 다른 상위 구역에 이어지고 육상 구역은 중기예보가 답하는 열 곳뿐이다

  # canon: {"schema":1,"at":"2026-11-28T09:32:51Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F8
  @weather.zones.04
  Scenario: 구역 목록을 받은 뒤 마포구가 서울 기온 구역과 서울.인천.경기 육상 구역에 이어져 저장돼 있다
    Given 키가 있는 서버가 있다
    When Cron이 구역 목록을 받는다
    Then 이은 결과 256줄이 저장되고 마포구는 11B10101과 11B00000이며 울릉군의 육상 구역은 비어 있다

  # canon: {"schema":1,"at":"2026-11-28T09:32:57Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F8
  @weather.zones.05
  Scenario: 구역 목록을 받지 못하면 앞의 잇기가 그대로 남는다
    Given 구역이 이어져 있고 기상청이 답하지 않는다
    When Cron이 구역 목록을 받으려 한다
    Then 받지 못했다고 끝나고 앞의 256줄이 남는다
