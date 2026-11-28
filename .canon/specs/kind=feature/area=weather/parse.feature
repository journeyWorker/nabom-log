Feature: weather parse
  # canon: {"schema":1,"at":"2026-11-28T09:31:28Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-28T09:31:28Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F1
  @weather.parse.01
  Scenario: 기상청의 단기예보 답은 시간별 기온·풍속·강수와 하루의 최저·최고, 발표한 때로 읽힌다
    Given 기상청의 단기예보 답이 있다
    When 그 답을 읽는다
    Then 시간마다 기온과 풍속이 있고 하루의 최저와 최고가 있으며 발표한 때가 적힌다

  # canon: {"schema":1,"at":"2026-11-28T09:31:29Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F1
  @weather.parse.02
  Scenario: 자외선지수의 답은 발표한 시각부터 세 시간마다의 값으로 읽히고 빈 칸은 값이 아니다
    Given 자외선지수의 답이 있다
    When 그 답을 읽는다
    Then 세 시간마다 값이 있고 끝의 빈 칸은 점으로 들지 않는다

  # canon: {"schema":1,"at":"2026-11-28T09:31:30Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F1
  @weather.parse.03
  Scenario: 중기예보의 답은 닷새부터 이레까지는 오전·오후로, 여드레부터는 하루로 문구와 함께 읽힌다
    Given 중기 육상예보의 답이 있다
    When 그 답을 읽는다
    Then 닷새 뒤부터 열흘 뒤까지 날마다 강수확률과 날씨 문구가 있다

  # canon: {"schema":1,"at":"2026-11-28T09:31:32Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F1
  @weather.parse.04
  Scenario: 결과 코드가 정상이 아니면 자료 없음, 한도, 키, 오류로 나뉘고 기상청의 답이 아닌 글은 읽히지 않는다
    Given 결과 코드가 정상이 아닌 답과 기상청의 답이 아닌 글이 있다
    When 답을 읽는다
    Then 03은 자료 없음, 22는 한도, 30에서 32는 키, 그 밖은 오류이고 다른 글은 읽을 수 없다고 나온다
