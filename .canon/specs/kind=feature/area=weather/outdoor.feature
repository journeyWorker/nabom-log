Feature: weather outdoor
  # canon: {"schema":1,"at":"2026-11-28T09:33:51Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-28T09:33:51Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F9
  @weather.outdoor.01
  Scenario: 일정의 시간에 체감온도가 34도이면 더위의 한 줄이 나오고 다른 시간의 더위는 아니다
    Given 오후 12시 일정과 12시의 체감 34도와 18시의 체감 36도가 있다
    When 야외 일정의 한 줄을 가린다
    Then 더위 34도가 나오고 아침 일정에는 나오지 않는다

  # canon: {"schema":1,"at":"2026-11-28T09:33:56Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F9
  @weather.outdoor.02
  Scenario: 더위와 추위가 자외선보다 먼저이고 자외선은 6부터이며 5는 아니다
    Given 체감 34도에 자외선 8인 시간과 체감 영하 13도인 시간과 자외선 6과 5인 시간이 있다
    When 야외 일정의 한 줄을 가린다
    Then 더위가 먼저이고 추위가 있으며 자외선은 6에서만 나오고 5에서는 나오지 않는다

  # canon: {"schema":1,"at":"2026-11-28T09:34:00Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F5
  @weather.outdoor.03
  Scenario: 일정은 적은 장소의 지역으로, 없으면 사는 동네로 보고 둘 다 없으면 읽을 날씨가 없다
    Given 장소가 있는 일정과 없는 일정이 있고 사는 동네가 있기도 없기도 하다
    When 야외 일정을 모은다
    Then 장소의 지역이 먼저이고 없으면 사는 동네이며 둘 다 없으면 빠진다

  # canon: {"schema":1,"at":"2026-11-28T09:34:06Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F5
  @weather.outdoor.04
  Scenario: 끝냈거나 옮겼거나 야외가 아닌 일정은 소식에 들지 않는다
    Given 끝낸 일정과 옮긴 일정과 야외가 아닌 일정이 있다
    When 야외 일정을 모은다
    Then 하나도 들지 않는다

  # canon: {"schema":1,"at":"2026-11-28T09:34:10Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F5
  @weather.outdoor.05
  Scenario: 야외인 반복은 날마다 제 키가 있는 일정이 되고 그날만 야외를 뗀 날은 빠진다
    Given 야외인 날마다 반복과 하루만 야외를 뗀 날이 있다
    When 야외 일정을 모은다
    Then 날마다 시리즈 아이디와 날짜로 된 키가 있고 뗀 날은 없다
