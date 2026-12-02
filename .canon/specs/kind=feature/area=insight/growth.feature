Feature: insight growth
  # canon: {"schema":1,"at":"2026-11-25T16:36:44Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T16:36:44Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:growth-stats.F2
  @insight.growth.01
  Scenario: 쉬는 날은 루틴 성취의 분모와 분자에 들지 않고 한 날 수는 따로 센다
    Given 월수금 루틴이 있고 수요일은 쉬는 날이며 스티커 둘을 붙였다
    When routines를 포함해 읽는다
    Then 회차 4일 중 스티커 2일이고 한 날 수는 2다

  # canon: {"schema":1,"at":"2026-11-25T16:36:44Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:growth-stats.F2
  @insight.growth.02
  Scenario: 이 달에 회차가 없는 루틴은 답에 없다
    Given 이 달에 만든 루틴과 다음 달에 만든 루틴이 있다
    When 이 달을 읽는다
    Then 다음 달 루틴은 답에 없다

  # canon: {"schema":1,"at":"2026-11-25T16:36:45Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:growth-stats.F3
  @insight.growth.03
  Scenario: 두 번 미룬 일은 계획한 일에 한 번만 들고 다시 챙긴 일은 해낸 달에 센다
    Given 한 일을 두 번 미뤄 다른 날 해냈다
    When 읽는다
    Then 계획한 일에 한 번 세고 다시 챙긴 일은 하나다

  # canon: {"schema":1,"at":"2026-11-25T16:36:45Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:growth-stats.F3
  @insight.growth.04
  Scenario: 언젠가에 있는 일과 일찍 해낸 일은 계획한 일에 들지 않는다
    Given 언젠가 일정과 일찍 해낸 일정이 있다
    When 읽는다
    Then 계획한 일은 0이다

  # canon: {"schema":1,"at":"2026-11-25T16:36:45Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:growth-stats.F4
  @insight.growth.05
  Scenario: 대표 감정은 날 수가 가장 많은 감정이고 숨긴 감정의 날도 센다
    Given 뿌듯함 3일 피곤함 1일을 남기고 피곤함을 숨겼다
    When moods를 포함해 읽는다
    Then 뿌듯함 3 피곤함 1이고 대표는 뿌듯함이다

  # canon: {"schema":1,"at":"2026-11-25T16:36:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:growth-stats.F4
  @insight.growth.06
  Scenario: 감정 기록이 없는 달은 분포도 대표 감정도 없고 동률이면 목록에서 앞선 감정이다
    Given 감정이 없는 달과 두 감정이 같은 날 수인 달이 있다
    When moods를 포함해 읽는다
    Then 없는 달은 빈 목록에 대표 없음이고 동률은 앞선 감정이 대표다

  # canon: {"schema":1,"at":"2026-11-25T16:46:14Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:growth-stats.F3
  @insight.growth.07
  Scenario: 날짜에서 언젠가로 갔다가 날짜로 올려 해낸 일도 다시 챙긴 일이고 서버와 domain의 숫자가 같다
    Given 일정을 언젠가로 미뤘다가 날짜로 올려 해냈다
    When 서버가 이 달을 읽고 domain도 체인 끝 하나와 체인 전체로 센다
    Then 셋 모두 다시 챙긴 일 1이다

  # canon: {"schema":1,"at":"2026-11-25T22:02:56Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:growth-stats.F1
  @insight.growth.08
  Scenario: 성장 탭은 달마다 그 달의 일정 숫자를 한 줄로 보인다
    Given 10월과 11월에 서버가 센 일정 숫자가 다르다
    When 성장 탭에서 달을 넘긴다
    Then 달마다 그 달의 한 줄이 보이고 다른 달의 숫자는 없다

  # canon: {"schema":1,"at":"2026-11-25T22:02:57Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:growth-stats.F1
  @insight.growth.09
  Scenario: 성장 탭을 읽지 못하면 카드 대신 이유와 다시 시도가 보인다
    Given 이번 달의 숫자를 읽지 못한다
    When 성장 탭을 연다
    Then 카드 대신 이유와 다시 시도가 보인다

  # canon: {"schema":1,"at":"2026-11-25T22:02:58Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:growth-stats.F5
  @insight.growth.10
  Scenario: 기록이 하나도 없는 처음 계정의 성장 탭에는 시작 동작이 하나 있다
    Given 일정도 루틴도 감정도 사진도 없는 처음 계정이다
    When 성장 탭의 이번 달을 연다
    Then 시작 동작 오늘 일정 추가 하나가 보인다

  # canon: {"schema":1,"at":"2026-11-25T22:02:59Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:growth-stats.F5
  @insight.growth.11
  Scenario: 기록이 있던 계정의 빈 달에도 처음 달과 같은 빈 카드가 있고 문장은 그 달을 짚지 않으며 시작 동작은 하나다
    Given 기록이 있던 계정의 일정도 기록도 없는 지난 달과 아직 기록이 없는 이번 달이다
    When 성장 탭에서 그 달을 연다
    Then 카드 대신 똥구리와 해낸 일정과 루틴, 감정이 달마다 여기 모여요 한 줄이 있고 지난 달에는 이번 달 보기, 이번 달에는 오늘 일정 추가 하나만 있다

  # canon: {"schema":1,"at":"2026-11-29T09:40:08Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:growth-stats.F5
  @insight.growth.12
  Scenario: 이 기기가 읽은 감정 목록에 없는 감정이 달에 있으면 목록을 다시 읽고 이름과 이모지를 그린다
    Given 이 기기가 읽은 감정 목록 뒤에 사용자가 감정 산책을 더했다
    When 성장 탭의 감정 분포를 본다
    Then 이름 없는 일 수는 그려지지 않고 목록을 다시 읽은 뒤 산책이 이모지와 이름으로 그려진다
