Feature: data onboarding
  # canon: {"schema":1,"at":"2026-11-25T17:06:48Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T17:06:48Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:onboarding-empty.F1
  @data.onboarding.01
  Scenario: 새 계정에는 샘플 기록이 없고 감정 14종으로 시작한다
    Given 새 계정이 있다
    When 모든 읽기를 한다
    Then 일정과 루틴과 스티커와 일기와 사진은 비어 있고 감정은 14종이다

  # canon: {"schema":1,"at":"2026-11-25T17:14:54Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:onboarding-empty.F1
  @data.onboarding.02
  Scenario: 새 계정에서 맞지 않는 파일을 불러와도 계정은 비어 있다
    Given 새 계정이 있다
    When 맞지 않는 형식의 파일을 불러온다
    Then 파일은 거절되고 계정에는 일정도 기록도 생기지 않는다

  # canon: {"schema":1,"at":"2026-11-25T22:02:41Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:onboarding-empty.F2
  @data.onboarding.03
  Scenario: 이번 달이 비어 있어도 달력에는 격자만 있고 격자 아래의 줄도 문장도 없다
    Given 일정이 하나도 없는 이번 달 달력이 있다
    When 달력을 연다
    Then 격자뿐이고 오늘 일정 추가는 없다

  # canon: {"schema":1,"at":"2026-11-25T22:02:43Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:onboarding-empty.F2
  @data.onboarding.04
  Scenario: 지난 달에는 오늘 일정 추가 줄이 없다
    Given 일정이 없는 지난 달이 있다
    When 이전 달로 넘겨 본다
    Then 오늘 일정 추가가 보이지 않는다

  # canon: {"schema":1,"at":"2026-11-25T22:02:44Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:onboarding-empty.F3
  @data.onboarding.05
  Scenario: 언젠가가 비어 있으면 똥구리와 언젠가 추가 하나만 보인다
    Given 언젠가에 적어 둔 일이 하나도 없다
    When 언젠가 탭을 연다
    Then 똥구리와 언젠가 추가 하나가 보이고 적어 둔 일의 줄은 없다

  # canon: {"schema":1,"at":"2026-11-25T22:02:45Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:onboarding-empty.F3
  @data.onboarding.06
  Scenario: 일정에서 미룬 일이 하나라도 있으면 언젠가에 빈 화면이 나오지 않는다
    Given 일정에서 미룬 일 하나가 언젠가에 있다
    When 언젠가 탭을 연다
    Then 빈 화면의 똥구리는 나오지 않고 그 일의 줄이 보인다

  # canon: {"schema":1,"at":"2026-11-25T22:02:46Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:onboarding-empty.F4
  @data.onboarding.07
  Scenario: 루틴이 없는 하루 페이지의 루틴 섹션에는 루틴 추가 하나만 보인다
    Given 루틴이 하나도 없는 날이 있다
    When 그 날의 하루 페이지에서 루틴 섹션을 본다
    Then 루틴 줄은 없고 루틴 추가 하나만 보이며 더 해냄 붙이기는 없다

  # canon: {"schema":1,"at":"2026-11-25T22:02:47Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:onboarding-empty.F4
  @data.onboarding.08
  Scenario: 루틴을 하나 만들면 빈 상태가 끝나고 그 루틴의 줄이 나타난다
    Given 루틴이 하나도 없는 날에 루틴을 하나 만든다
    When 그 날의 루틴 섹션을 본다
    Then 빈 상태가 끝나고 그 루틴의 줄이 보인다

  # canon: {"schema":1,"at":"2026-11-25T22:02:48Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:onboarding-empty.F5
  @data.onboarding.09
  Scenario: 일정이 쌓인 계정의 빈 날 칸에는 스티커 자리도 문장도 없다
    Given 일정이 쌓인 계정의 이번 달에 일정이 없는 날이 있다
    When 달력을 연다
    Then 일정이 없는 날의 칸에는 스티커 자리도 문장도 없다

  # canon: {"schema":1,"at":"2026-11-25T22:02:49Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:onboarding-empty.F5
  @data.onboarding.10
  Scenario: 일정이 쌓인 계정의 빈 달은 달력에 문장도 시작 동작도 없고 성장 탭에는 그 달을 짚지 않는 빈 카드와 시작 동작 하나만 있다
    Given 기록이 쌓인 계정의 일정도 기록도 없는 지난 달이 있다
    When 달력과 성장 탭에서 그 달을 연다
    Then 달력에는 격자만 있고 성장 탭에는 카드 대신 모이는 것의 한 줄과 이번 달 보기 하나만 있으며 그 달이 비었다고 말하지 않는다

  # canon: {"schema":1,"at":"2026-11-25T22:02:50Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:onboarding-empty.F6
  @data.onboarding.11
  Scenario: 처음 연 달력에는 기록 가져오기가 없고 가져오기는 설정에 있다
    Given 계정에 일정도 루틴도 일기도 사진도 하나도 없다
    When 처음 연 달력을 본다
    Then 가져오기 화면으로 가는 길이 달력에 없다

  # canon: {"schema":1,"at":"2026-11-25T22:02:51Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:onboarding-empty.F6
  @data.onboarding.12
  Scenario: 읽지 못한 달에는 이유와 다시 시도만 보이고 오늘 일정 추가와 기록 가져오기는 없다
    Given 이번 달의 일정을 읽지 못한다
    When 달력을 연다
    Then 이유와 다시 시도가 보이고 오늘 일정 추가와 기록 가져오기는 없다
