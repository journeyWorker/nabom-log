Feature: weather rain
  # canon: {"schema":1,"at":"2026-11-28T09:33:11Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-28T09:33:11Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F5
  @weather.rain.01
  Scenario: 일정의 시간에 강수확률이 70퍼센트이면 소식이 걸리고 다른 시간의 비는 걸리지 않는다
    Given 오후 2시부터 4시까지의 야외 일정과 오후 2시와 3시와 6시의 강수확률 70퍼센트가 있다
    When 소식을 가린다
    Then 오후 2시 일정은 비 소식이 걸리고 오전 일정에는 걸리지 않는다

  # canon: {"schema":1,"at":"2026-11-28T09:33:17Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F5
  @weather.rain.02
  Scenario: 눈이 예보된 시간은 눈이고 비와 눈이 함께면 둘 다다
    Given 눈이 예보된 시간과 비와 눈이 예보된 시간이 있다
    When 소식을 가린다
    Then 눈 소식과 비나 눈 소식이 걸린다

  # canon: {"schema":1,"at":"2026-11-28T09:33:25Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:edge
  @flow:weather-rain.F5
  @weather.rain.03
  Scenario: 시간이 없는 일정은 오전 6시부터 오후 10시를 보고 밤 시간의 비는 세지 않는다
    Given 시간이 없는 야외 일정과 새벽 3시의 비와 낮 12시의 비가 있다
    When 소식을 가린다
    Then 새벽의 비는 걸리지 않고 낮의 비는 걸린다

  # canon: {"schema":1,"at":"2026-11-28T09:33:30Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F5
  @weather.rain.04
  Scenario: 중기예보만 닿는 날에는 일정이 걸친 오전이나 오후를 보고 오전만 비이면 오후 일정에는 걸리지 않는다
    Given 엿새 뒤 오후 3시 야외 일정과 오전만 비인 중기예보와 오후가 비인 중기예보가 있다
    When 소식을 가린다
    Then 오전만 비이면 걸리지 않고 오후가 비이면 중기예보로 걸리며 시간 없는 일정은 오전도 본다

  # canon: {"schema":1,"at":"2026-11-28T09:33:34Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:edge
  @flow:weather-rain.F5
  @weather.rain.05
  Scenario: 여드레 뒤부터는 하루를 보고 날씨 문구의 소나기로도 걸리며 단기예보가 닿으면 단기예보를 믿는다
    Given 여드레 뒤의 야외 일정과 소나기라고 적힌 중기예보와 같은 날의 단기예보가 있다
    When 소식을 가린다
    Then 중기예보의 문구로 걸리고 단기예보가 닿으면 단기예보로 다시 본다

  # canon: {"schema":1,"at":"2026-11-28T09:33:40Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:edge
  @flow:weather-rain.F5
  @weather.rain.06
  Scenario: 오늘 이미 지난 시간은 빼고 며칠에 걸친 일정은 어느 하루라도 걸리면 걸린다
    Given 오늘 아침 일정과 이틀에 걸친 일정이 있다
    When 지난 시간을 빼고 소식을 가린다
    Then 지난 시간은 걸리지 않고 이틀째에 비가 오면 그날로 걸린다

  # canon: {"schema":1,"at":"2026-11-28T09:33:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F5
  @weather.rain.07
  Scenario: 알림의 말은 한 일정이면 옮길지 묻고 눈이면 눈이 온다고 하며 여럿이면 가까운 하나에 외 몇 개를 붙인다
    Given 소식이 한 개인 경우와 눈인 경우와 여럿인 경우가 있다
    When 알림의 글을 만든다
    Then 토요일 '한강 산책'에 비 소식이 있어요와 다른 날로 옮길까요, 눈은 옮길까요, 여럿은 외 1개다

  # canon: {"schema":1,"at":"2026-11-28T09:36:00Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F5
  @weather.rain.08
  Scenario: 모레 오후 2시부터 4시까지 야외 일정에 강수확률 70퍼센트가 걸리면 알림이 한 번 오고 앱에 한 줄이 보이며 야외가 아닌 일정에는 오지 않는다
    Given 마포구를 고른 사람과 허용한 기기와 모레 오후 2시부터 4시까지의 야외 일정, 야외가 아닌 일정이 있다
    When Cron이 알림을 보내고 같은 예보가 또 온다
    Then 알림이 한 번 가고 말은 '한강 산책'에 비 소식이고 앱의 목록에 한 줄이 있고 두 번째에는 가지 않는다

  # canon: {"schema":1,"at":"2026-11-28T09:36:05Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F5
  @weather.rain.09
  Scenario: 일정의 시간에 비가 없으면 소식이 없고 다른 사람의 비는 내 소식이 아니다
    Given 오후에 비가 오고 오전에 일정이 있는 사람과 오후 일정이 있는 사람이 있다
    When 소식을 읽고 알림을 보낸다
    Then 오전 일정에는 없고 오후 일정에만 있으며 보낼 것이 없다

  # canon: {"schema":1,"at":"2026-11-28T09:36:09Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F5
  @weather.rain.10
  Scenario: 밤에 걸린 소식은 밤에 가지 않고 다음 날 오전 8시 15분에 간다
    Given 밤 11시 15분에 걸린 소식이 있다
    When 밤에 한 번 보내고 다음 날 오전 8시 15분에 또 보낸다
    Then 밤에는 가지 않고 앱에는 보이며 오전 8시 15분에 한 번 간다

  # canon: {"schema":1,"at":"2026-11-28T09:36:16Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F5
  @weather.rain.11
  Scenario: 일정의 시간을 바꾼 뒤 새로 걸리면 알림이 다시 간다
    Given 알림이 간 일정이 있다
    When 시간을 바꾸고 다시 보낸다
    Then 알림이 한 번 더 간다

  # canon: {"schema":1,"at":"2026-11-28T09:36:21Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F7
  @weather.rain.12
  Scenario: 그대로 두면 모든 기기에서 한 줄이 없고 알림도 가지 않으며 소식이 없는 일정이나 남의 일정은 찾을 수 없다
    Given 소식이 걸린 일정과 다른 기기와 다른 사람이 있다
    When 그대로 두고 다른 기기로 읽고 알림을 보내고 남이 같은 번호로 그대로 두려 한다
    Then 다른 기기에서도 그대로 둔 것으로 읽히고 알림은 가지 않으며 남은 404 PLAN_ITEM_NOT_FOUND다

  # canon: {"schema":1,"at":"2026-11-28T09:36:28Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F5
  @weather.rain.13
  Scenario: 기기가 사라졌다고 답하면 기기를 지우고 푸시 서비스가 멈췄으면 다음 실행에서 다시 보낸다
    Given 푸시 서비스가 503을 답하는 기기와 410을 답하는 기기가 있다
    When 알림을 보낸다
    Then 503에서는 보낸 것으로 적히지 않고 다음에 간다. 410에서는 기기가 지워진다

  # canon: {"schema":1,"at":"2026-11-28T09:36:34Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F5
  @weather.rain.14
  Scenario: 단기예보가 닿지 않는 일정은 그날의 오후를 보고 오전이 비이면 오후 일정에 걸리지 않는다
    Given 엿새 뒤 오후가 비인 중기예보와 오후 일정과 아침 일정이 있다
    When 소식을 읽는다
    Then 오후 일정만 중기예보로 걸린다

  # canon: {"schema":1,"at":"2026-11-28T09:36:39Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F5
  @weather.rain.15
  Scenario: 육상 구역이 없는 동네는 단기예보가 닿는 날에만 소식이 걸린다
    Given 울릉군에서 엿새 뒤 일정과 모레 일정이 있고 둘 다 비가 온다
    When 소식을 읽는다
    Then 모레 일정에만 걸린다

  # canon: {"schema":1,"at":"2026-11-29T01:42:24Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F6
  @weather.rain.16
  Scenario: 다른 날로 옮긴 일정은 새 날로 다시 판단되고 남은 자취에는 소식이 없으며 비 오는 날로 되돌리면 소식이 다시 걸린다
    Given 모레 오후 야외 일정에 비 소식이 걸려 있다
    When 맑은 날로 옮기고 다시 비 오는 날로 옮긴다
    Then 맑은 날로 옮기면 소식이 없고 비 오는 날로 되돌리면 새 일정에 소식이 걸린다

  # canon: {"schema":1,"at":"2026-11-29T02:07:02Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F6
  @weather.rain.17
  Scenario: 서버가 거절한 옮기기는 일정과 그 소식을 그대로 둔다
    Given 모레 오후 야외 일정에 비 소식이 걸려 있다
    When 지난 날로 옮기려 한다
    Then 서버가 거절하고 일정과 그 소식이 그대로다
