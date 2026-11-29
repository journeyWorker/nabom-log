Feature: weather schedule
  # canon: {"schema":1,"at":"2026-11-28T09:33:02Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-28T09:33:02Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:happy
  @flow:weather-rain.F1
  @weather.schedule.01
  Scenario: 받을 발표는 열 분 지난 가장 가까운 발표다
    Given 한국 시각 5시 15분과 5시 5분과 1시가 있다
    When 받을 단기·자외선·중기의 발표를 묻는다
    Then 5시 15분은 5시 발표, 5시 5분은 2시 발표, 1시는 전날 23시 발표이고 중기는 오후 6시 발표 뒤에 그날 것이다

  # canon: {"schema":1,"at":"2026-11-28T09:33:06Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:weather
  @lane:behavior
  @case:failure
  @flow:weather-rain.F5
  @weather.schedule.02
  Scenario: 알림은 오전 8시부터 오후 9시 사이에만 가고 하루에 한 번 하는 일은 02시 10분 UTC의 Cron에서만 한다
    Given 한국 시각 밤과 새벽과 낮이 있다
    When 알림을 보내도 되는 때와 하루 한 번의 Cron인지를 묻는다
    Then 8시에서 21시 사이만 되고 밤과 새벽은 안 되며 02시 10분 UTC만 하루 한 번의 Cron이다
