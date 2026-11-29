Feature: weather ultra
  # canon: {"schema":1,"at":"2026-11-29T01:42:38Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-29T01:42:38Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F10
  @weather.ultra.01
  Scenario: 초단기실황은 정시에 관측한 기온과 습도와 바람과 강수형태로 읽히고 강수가 없으면 비 글이 없다
    Given 초단기실황의 답이 있다
    When 그 답을 읽는다
    Then 관측한 시각과 기온과 습도와 바람이 있고 비가 없으면 강수 글이 없다

  # canon: {"schema":1,"at":"2026-11-29T01:42:51Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F10
  @weather.ultra.02
  Scenario: 초단기예보는 앞 여섯 시간을 한 시간씩 강수확률과 하늘과 함께 읽힌다
    Given 초단기예보의 답이 있다
    When 그 답을 읽는다
    Then 여섯 시간이 한 시간씩 있고 강수확률과 하늘이 있다

  # canon: {"schema":1,"at":"2026-11-29T01:43:04Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F10
  @weather.ultra.03
  Scenario: 빗방울과 눈날림은 비와 눈으로 읽고 줄이 없는 답은 자료 없음이다
    Given 빗방울, 빗방울눈날림, 눈날림이 든 답과 줄이 없는 답이 있다
    When 초단기실황을 읽는다
    Then 비, 비와 눈, 눈으로 읽히고 줄이 없으면 자료 없음이다

  # canon: {"schema":1,"at":"2026-11-29T01:43:17Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:edge
  @flow:weather-rain.F10
  @weather.ultra.04
  Scenario: 초단기실황은 정시의 관측을 40분 뒤에 받을 수 있고 밤 0시 30분에는 전날 밤 11시 것이다
    Given 한국 시각 10시 39분과 10시 40분과 0시 30분이 있다
    When 받을 실황의 발표를 묻는다
    Then 10시 39분은 9시 것, 10시 40분은 10시 것, 0시 30분은 전날 23시 것이다

  # canon: {"schema":1,"at":"2026-11-29T01:43:33Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:edge
  @flow:weather-rain.F10
  @weather.ultra.05
  Scenario: 초단기예보는 30분 발표를 45분 뒤에 받을 수 있어 10시 30분 발표는 11시 15분부터이고 11시 14분은 아니다
    Given 한국 시각 11시 14분과 11시 15분과 0시 14분과 0시 15분이 있다
    When 받을 초단기예보의 발표를 묻는다
    Then 11시 14분은 9시 30분 발표, 11시 15분은 10시 30분 발표이고 자정 무렵은 전날 22시 30분과 23시 30분이다

  # canon: {"schema":1,"at":"2026-11-29T01:43:44Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F10
  @weather.ultra.06
  Scenario: 하루 한 번 하는 일은 10분마다 도는 Cron의 02시 10분 UTC 실행에만 하고 앞뒤 실행에는 하지 않는다
    Given 02시 0분과 10분과 20분 UTC의 실행이 있다
    When 하루 한 번의 실행인지 묻는다
    Then 02시 10분만 그렇다

  # canon: {"schema":1,"at":"2026-11-29T01:43:56Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F10
  @weather.ultra.07
  Scenario: 관측과 초단기예보가 덮는 시간은 단기예보의 강수확률까지 그것의 것이고 나머지는 단기예보로 남는다
    Given 낮 10시부터 비가 올 확률이 90퍼센트인 단기예보와 관측과 맑다는 초단기예보가 있다
    When 초단기를 단기예보 위에 덮는다
    Then 관측한 시간과 앞 여섯 시간은 맑게 초단기의 것이고 그 뒤의 시간은 단기예보의 비로 남는다

  # canon: {"schema":1,"at":"2026-11-29T01:44:06Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F10
  @weather.ultra.08
  Scenario: 초단기예보가 닿는 세 시간 단위의 단기예보는 빠지고 초단기가 보는 비는 단기예보가 못 본 소식이 된다
    Given 저녁 9시 세 시간 단위의 맑은 단기예보와 비를 보는 초단기예보가 있다
    When 초단기를 덮고 소식을 가린다
    Then 단기예보의 시간은 빠지고 초단기의 비로 8시에서 9시 일정에 비 소식이 걸린다

  # canon: {"schema":1,"at":"2026-11-29T01:44:15Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F10
  @weather.ultra.09
  Scenario: 낡은 관측과 초단기예보는 말하지 않는다
    Given 발표보다 두세 번 뒤처진 관측과 초단기예보가 있다
    When 낡음을 가린다
    Then 관측은 두 발표, 초단기예보는 세 발표보다 뒤처지면 덮지 않는다

  # canon: {"schema":1,"at":"2026-11-29T01:44:24Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F10
  @weather.ultra.10
  Scenario: 오늘은 관측을 지금으로 가지고 시간마다 어느 예보인지 말하며 하루는 가장 새 발표만큼 새롭다
    Given 단기예보와 관측과 초단기예보가 있다
    When 날씨의 날들을 만든다
    Then 오늘에 지금의 기온과 체감이 있고 시간마다 관측·초단기·단기가 적히며 발표 시각은 가장 새 것이다
