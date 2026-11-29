Feature: weather web
  # canon: {"schema":1,"at":"2026-11-29T01:52:42Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-29T01:52:42Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:happy
  @flow:weather-rain.F2
  @weather.web.01
  Scenario: 동네를 고르기 전의 날짜 줄은 날씨 볼 동네 고르기를 내고, 마포구를 고르면 기온이 보인다
    Given 동네를 아직 고르지 않았다
    When 날짜 줄의 날씨 칸의 날씨 볼 동네 고르기를 눌러 마포구를 고른다
    Then 날짜 줄에 기온이 보이고 동네 고르기는 없다

  # canon: {"schema":1,"at":"2026-11-29T01:52:55Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:happy
  @flow:weather-rain.F7
  @weather.web.02
  Scenario: 야외 일정의 비 소식 한 줄은 오늘 맨 위에 있고 그대로 둘게요를 누르면 사라진다
    Given 모레 오후의 야외 일정에 비가 예보되어 있다
    When 오늘의 하루 보기를 열고 그대로 둘게요를 누른다
    Then 맨 위의 비 소식 한 줄이 사라지고 서버에 남는다

  # canon: {"schema":1,"at":"2026-11-29T01:53:04Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:happy
  @flow:weather-rain.F6
  @weather.web.03
  Scenario: 비 소식 한 줄의 옮기기는 그 일정을 들고 비 오는 날의 놓기 화면을 연다
    Given 모레 오후의 야외 일정에 비가 예보되어 있다
    When 비 소식 한 줄의 옮기기를 누른다
    Then 놓기 화면이 그 일정을 들고 그 날로 열린다

  # canon: {"schema":1,"at":"2026-11-29T01:53:19Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:failure
  @flow:weather-rain.F3
  @weather.web.04
  Scenario: 날씨를 읽지 못해도 날짜 줄은 그대로이고 오류 문장이 없다
    Given 동네는 골랐고 서버가 날씨를 주지 못한다
    When 하루 보기를 연다
    Then 날짜 줄의 칸은 비어 있고 오류 문장이 없다

  # canon: {"schema":1,"at":"2026-11-29T01:53:37Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:failure
  @flow:weather-rain.F4
  @weather.web.05
  Scenario: 알림을 받을 수 없는 브라우저의 설정에는 알림 줄이 없다
    Given 브라우저가 알림을 받을 수 없다
    When 설정의 날씨를 연다
    Then 알림 줄이 없다

  # canon: {"schema":1,"at":"2026-11-29T01:53:53Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:edge
  @flow:weather-rain.F2
  @weather.web.06
  Scenario: 설정의 동네 행은 정하지 않음 또는 동네 이름을 보이고 알림 스위치는 동네를 먼저 고르게 한다
    Given 동네를 고르지 않았다
    When 설정의 날씨를 연다
    Then 동네 행에 정하지 않음이 보이고 알림 스위치는 꺼져 눌리지 않으며 동네를 먼저 골라 달라는 한 줄이 있다

  # canon: {"schema":1,"at":"2026-11-29T01:54:15Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:happy
  @flow:weather-rain.F4
  @weather.web.07
  Scenario: 알림 스위치를 켜면 이 기기가 알림을 받고 끌 수 있다
    Given 동네를 골랐고 브라우저가 알림을 받을 수 있다
    When 알림 스위치를 켜고 다시 끈다
    Then 켤 때 이 기기가 서버에 등록되고 끄면 등록이 지워진다

  # canon: {"schema":1,"at":"2026-11-29T01:54:24Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:failure
  @flow:weather-rain.F4
  @weather.web.08
  Scenario: 기기에서 알림을 막아 두었으면 꺼져 있다는 말과 켜는 길이 있고 누를 스위치는 없다
    Given 동네를 골랐고 기기가 알림을 막아 두었다
    When 알림 스위치를 누른다
    Then 이 기기에서 알림이 꺼져 있다는 말과 켜는 길이 있고 스위치는 없다

  # canon: {"schema":1,"at":"2026-11-29T01:54:30Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:happy
  @flow:weather-rain.F4
  @weather.web.09
  Scenario: 일정에서 야외를 켜면 알림 받기 한 줄이 열리고 누르면 기기가 알림을 받는다
    Given 동네를 골랐고 야외를 켜지 않은 일정의 페이지가 열려 있다
    When 야외를 켜고 알림 받기를 누른다
    Then 알림 받기 한 줄이 열리고 이 기기가 알림을 받는다

  # canon: {"schema":1,"at":"2026-11-29T01:54:36Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:failure
  @flow:weather-rain.F4
  @weather.web.10
  Scenario: 괜찮아요를 누르면 그 기기에서는 다시 묻지 않는다
    Given 야외를 켠 일정의 페이지에 알림 받기 한 줄이 열려 있다
    When 괜찮아요를 누르고 야외를 껐다가 다시 켠다
    Then 그 기기에서는 다시 묻지 않고 기기는 등록되지 않는다

  # canon: {"schema":1,"at":"2026-11-29T01:54:42Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:happy
  @flow:weather-rain.F5
  @weather.web.11
  Scenario: 비 소식이 걸린 야외 일정의 블록에 우산과 비 소식이 붙고 시간 축에 비 오는 시간대가 있다
    Given 모레 오후의 야외 일정에 비가 예보되어 있다
    When 그날의 하루 보기를 연다
    Then 일정 블록의 시간 줄에 비 소식이 있고 시간 축에 비 오는 시간대의 띠가 있다

  # canon: {"schema":1,"at":"2026-11-29T01:54:47Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:happy
  @flow:weather-rain.F5
  @weather.web.12
  Scenario: 비가 예보된 날의 달력 칸 이름에 비 소식이 있다
    Given 모레 비가 예보되어 있다
    When 그 달의 달력을 연다
    Then 그날 칸의 이름에 비 소식이 있다

  # canon: {"schema":1,"at":"2026-11-29T01:54:52Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:edge
  @flow:weather-rain.F7
  @weather.web.13
  Scenario: 소식이 여럿이면 외 1개를 말하고 보기로 목록을 열며 그대로 둘게요는 모두 그대로 둔다
    Given 모레 야외 일정 둘에 비가 예보되어 있다
    When 오늘의 하루 보기에서 보기를 눌러 목록을 열고 줄의 그대로 둘게요를 누른다
    Then 한 줄은 외 1개를 말하고 목록에 둘이 있으며 누르면 둘 다 그대로 둔 것이 된다

  # canon: {"schema":1,"at":"2026-11-29T01:55:01Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:edge
  @flow:weather-rain.F7
  @weather.web.14
  Scenario: 열린 목록의 한 줄은 그 일정만 그대로 둔다
    Given 모레 야외 일정 둘에 비가 예보되어 있고 목록이 열려 있다
    When 목록의 한 줄의 그대로 둘게요를 누른다
    Then 그 일정만 그대로 두고 한 줄은 남은 하나를 말한다

  # canon: {"schema":1,"at":"2026-11-29T01:55:11Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:happy
  @flow:weather-rain.F3
  @weather.web.15
  Scenario: 앱으로 돌아오면 5분이 넘은 날씨를 다시 읽는다
    Given 하루 보기가 열려 있고 날씨를 읽은 지 5분이 넘었다
    When 앱이 뒤로 갔다가 다시 앞으로 온다
    Then 날씨를 다시 읽는다

  # canon: {"schema":1,"at":"2026-11-29T01:55:14Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:failure
  @flow:weather-rain.F5
  @weather.web.16
  Scenario: JSON이 아닌 push도 알림으로 보인다
    Given 서비스 워커가 JSON이 아닌 내용의 push를 받는다
    When push 이벤트가 온다
    Then 나봄로그라는 이름의 알림이 보인다

  # canon: {"schema":1,"at":"2026-11-29T01:55:18Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:happy
  @flow:weather-rain.F5
  @weather.web.17
  Scenario: push의 제목과 본문이 알림으로 보인다
    Given 서비스 워커가 제목과 본문이 있는 push를 받는다
    When push 이벤트가 온다
    Then 그 제목과 본문의 알림이 보인다

  # canon: {"schema":1,"at":"2026-11-29T01:55:21Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:failure
  @flow:weather-rain.F5
  @weather.web.18
  Scenario: 알림을 누르면 같은 출처의 주소만 열고 다른 출처는 하루 보기를 연다
    Given 알림이 있고 그 주소가 다른 출처이다
    When 알림을 누른다
    Then 하루 보기가 열리고 같은 출처의 주소는 그대로 열린다

  # canon: {"schema":1,"at":"2026-11-29T02:11:42Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:happy
  @flow:weather-rain.F10
  @weather.web.19
  Scenario: 오늘의 날씨 줄은 지금 기온을 관측값으로 보인다
    Given 동네를 골랐고 서버가 이 시각의 관측을 가지고 있다
    When 오늘의 하루 보기를 연다
    Then 날짜 줄의 기온이 관측한 기온이다

  # canon: {"schema":1,"at":"2026-11-29T02:11:50Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:failure
  @flow:weather-rain.F10
  @weather.web.20
  Scenario: 관측의 체감과 지금 내리는 비·눈이 오늘의 날씨 줄에 먼저 보이고 관측이 없으면 예보의 그 시간이다
    Given 오늘의 관측이 지금 비를 말하거나 체감이 기온과 다르다
    When 오늘의 날짜 줄을 본다
    Then 관측의 체감이 보이고 지금 비가 앞의 소식보다 먼저 있으며 관측이 없으면 예보의 그 시간의 값이다

  # canon: {"schema":1,"at":"2026-11-29T04:45:34Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:happy
  @flow:weather-rain.F2
  @weather.web.21
  Scenario: 설정에서 고른 동네의 날씨는 하루로 돌아오면 기다림 없이, 새로 고치지 않아도 채워진다
    Given 동네를 고르지 않은 채 하루 보기를 읽었다
    When 설정의 날씨에서 마포구를 고르고 하루 보기로 돌아온다
    Then 날씨 칸에 기온이 보이고 동네 고르기는 없다

  # canon: {"schema":1,"at":"2026-11-29T04:45:41Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:failure
  @flow:weather-rain.F2
  @weather.web.22
  Scenario: 서버가 아직 날씨를 주지 못하는 동안 날씨 자리는 같은 크기의 표시로 있고, 앱으로 돌아오면 다시 읽어 채운다
    Given 동네를 골랐고 서버가 처음 읽을 때 날짜를 주지 못한다
    When 하루 보기를 열고 앱이 뒤로 갔다가 앞으로 온다
    Then 읽는 동안 날씨 칸에 표시가 있고 오류 문장은 없으며 돌아온 뒤 기온이 채워진다

  # canon: {"schema":1,"at":"2026-11-29T04:45:46Z","actor":{"agent_id":"WeatherUI","role":"implementer"}}
  @subject:weather
  @case:edge
  @flow:weather-rain.F2
  @weather.web.23
  Scenario: 날씨 볼 동네 고르기는 날씨 줄에 한 줄로 있다
    Given 동네를 고르지 않았다
    When 하루 보기를 연다
    Then 날씨 볼 동네 고르기가 날씨 줄에 한 줄로 있고 회고 단추와 한 줄에 있지 않으며 날씨 칸은 비어 있다

  # canon: {"schema":1,"at":"2026-11-29T11:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:weather
  @case:failure
  @flow:weather-rain.F2
  @weather.web.24
  Scenario: 하루가 시작되기 전 시각의 야외 일정은 다음 날 아침 예보로 더위와 추위와 자외선을 읽는다
    Given 하루 시작 시각이 6시이고 새벽 1시의 야외 일정이 있다
    When 그 일정의 예보를 읽을 날을 정한다
    Then 그 날은 일정이 있는 날의 다음 날이고 6시 이후의 시각은 그 날 자신이다
