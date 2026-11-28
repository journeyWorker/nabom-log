Feature: insight banner
  # canon: {"schema":1,"at":"2026-11-25T16:36:41Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T16:36:41Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:month-banner.F1
  @insight.banner.01
  Scenario: 지난 일정 12개 중 10개 해냄에 다시 챙긴 일 2와 보너스 3이면 숫자가 그대로 나온다
    Given 지난 날 일정 10개와 미뤘다가 해낸 일 2개와 일찍 해낸 일 2개와 더 해냄 스티커 1개가 있다
    When 이 달을 읽는다
    Then 계획한 일 12 해냄 10 안함 2 다시 챙긴 일 2 보너스 3이다

  # canon: {"schema":1,"at":"2026-11-25T16:36:42Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:month-banner.F1
  @insight.banner.02
  Scenario: 오늘 계획한 안함 일정은 계획한 일에 들고 내일 일정은 들지 않는다
    Given 오늘과 내일에 안함 일정이 하나씩 있다
    When 오늘 기준으로 이 달을 읽는다
    Then 계획한 일은 오늘 것만 세고 안함에 든다

  # canon: {"schema":1,"at":"2026-11-25T16:36:42Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:month-banner.F2
  @insight.banner.03
  Scenario: 지난 달의 일을 이 달에 표시하면 그 일을 한 날이 속한 달의 숫자가 바뀐다
    Given 10월 31일 일정이 있다
    When 11월 1일에 함으로 표시하고 두 달을 읽는다
    Then 10월에 해냄이고 11월에는 없다

  # canon: {"schema":1,"at":"2026-11-25T16:36:42Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:month-banner.F1
  @insight.banner.04
  Scenario: 오늘이 없거나 하루 넘게 어긋나거나 달이 틀리거나 범위가 열려 있으면 읽지 않는다
    Given 읽기 조건이 틀린 요청이 있다
    When 읽는다
    Then 모두 400이고 이유의 위치가 있다

  # canon: {"schema":1,"at":"2026-11-25T16:36:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:edge
  @flow:month-banner.F1
  @insight.banner.05
  Scenario: 미뤘다가 계획한 날보다 앞서 해낸 일은 다시 챙긴 일과 보너스 둘 다에 들고 계획한 일에는 들지 않는다
    Given 미뤘다가 미룬 날보다 앞서 해낸 일이 있다
    When 이 달을 읽는다
    Then 다시 챙긴 일 1 보너스 1 계획한 일은 없다

  # canon: {"schema":1,"at":"2026-11-25T16:36:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:month-banner.F1
  @insight.banner.06
  Scenario: 반복 일정의 회차도 계획한 일과 해냄에 든다
    Given 매달 반복 일정의 이번 달 회차 하나를 해냈고 지난 회차는 그대로다
    When 이 달을 읽는다
    Then 회차가 계획한 일과 해냄에 들고 보너스는 없다

  # canon: {"schema":1,"at":"2026-11-25T16:36:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:edge
  @flow:month-banner.F3
  @insight.banner.07
  Scenario: 일정이 없는 달은 모두 0이고 판정이나 퍼센트가 답에 없다
    Given 기록이 없는 달이 있다
    When 읽는다
    Then 숫자는 0이고 답에는 개수 말고 아무 값도 없다

  # canon: {"schema":1,"at":"2026-11-25T16:36:44Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:month-banner.F4
  @insight.banner.08
  Scenario: 이 달의 한 장은 그 달 사진 중 최근 3장을 준다
    Given 한 달에 사진이 5장 있다
    When photos를 포함해 읽는다
    Then 가장 늦은 날의 사진부터 3장이다

  # canon: {"schema":1,"at":"2026-11-25T16:46:14Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:month-banner.F1
  @insight.banner.09
  Scenario: 일찍 해낸 반복 회차의 보너스를 서버와 웹이 같은 함수로 센다
    Given 반복 일정의 다음 회차를 일찍 해냈고 반복은 끝났다
    When 서버가 읽고 bonusCount도 같은 기록으로 센다
    Then 보너스는 둘 다 1이다

  # canon: {"schema":1,"at":"2026-11-25T22:02:52Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:month-banner.F2
  @insight.banner.10
  Scenario: 달을 넘기면 이전 달의 숫자가 새 달에 남지 않는다
    Given 10월에는 지난 날 일정이 있고 11월에는 없다
    When 10월에서 11월로 달을 넘긴다
    Then 11월에는 10월의 숫자가 남지 않고 줄이 없다

  # canon: {"schema":1,"at":"2026-11-25T22:02:53Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:month-banner.F3
  @insight.banner.11
  Scenario: 읽지 못한 달은 빈 달처럼 보이지 않고 이유와 다시 시도가 보인다
    Given 이번 달의 일정을 읽지 못한다
    When 달력을 연다
    Then 빈 달처럼 아무것도 없지 않고 이유와 다시 시도가 보인다

  # canon: {"schema":1,"at":"2026-11-25T22:02:54Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:month-banner.F4
  @insight.banner.12
  Scenario: 이번 달에는 이 달의 한 장이 없고 지난 달에는 있다
    Given 지난 달에는 안함이 많고 이번 달에도 일정이 있다
    When 이번 달과 지난 달의 한 줄 옆을 본다
    Then 이번 달에는 이 달의 한 장 버튼이 없고 지난 달에는 있다

  # canon: {"schema":1,"at":"2026-11-26T01:20:57Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:month-banner.F5
  @insight.banner.13
  Scenario: 한 달의 한 장이 처음 열릴 때 똥구리가 앉은 그림에서 뛰는 그림으로 한 번 바뀌었다가 다시 앉는다
    Given 지난 달에 안함 일정이 있고 이 기기가 그 달의 한 장을 한 번도 열지 않았다
    When 그 달의 한 장을 처음 연다
    Then 똥구리가 앉은 그림으로 시작해 뛰는 그림으로 바뀌었다가 다시 앉고 그 뒤로 다시 뛰지 않는다

  # canon: {"schema":1,"at":"2026-11-26T01:20:58Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:edge
  @flow:month-banner.F5
  @insight.banner.14
  Scenario: 움직임 줄이기를 켠 기기에서는 처음 여는 한 장에서도 똥구리가 뛰지 않고 한 장은 그대로다
    Given 이 기기가 움직임 줄이기로 정해져 있고 지난 달에 안함 일정이 있다
    When 그 달의 한 장을 처음 연다
    Then 한 장은 같은 모양으로 열리고 똥구리는 뛰는 그림으로 바뀌지 않는다

  # canon: {"schema":1,"at":"2026-11-26T01:27:51Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:month-banner.F5
  @insight.banner.15
  Scenario: 이미 연 달의 한 장을 다시 열거나 앱을 다시 열어도 똥구리는 뛰지 않고 한 번도 열지 않은 다른 달에서는 뛴다
    Given 지난 달의 한 장을 한 번 열어 본 기기가 있다
    When 같은 달의 한 장을 닫았다 다시 열고 앱을 닫았다 다시 열어 또 연 뒤 열어 본 적 없는 다른 달의 한 장도 연다
    Then 같은 달의 한 장에서는 똥구리가 앉은 그림 그대로이고 열어 본 적 없는 달의 한 장에서는 뛰는 그림으로 바뀐다
