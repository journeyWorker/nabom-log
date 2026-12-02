Feature: record mood
  # canon: {"schema":1,"at":"2026-11-25T16:09:29Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T16:09:29Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:day-mood.F1
  @record.mood.01
  Scenario: 감정을 고르면 그날의 대표 감정이 되고 다른 감정을 고르면 바뀐다
    Given 오늘의 감정이 정해지지 않았다
    When 뿌듯함을 고르고 다른 감정을 고른다
    Then 대표 감정이 마지막으로 고른 것이고 두 지정이 기록에 남는다

  # canon: {"schema":1,"at":"2026-11-25T16:09:29Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-mood.F1
  @record.mood.02
  Scenario: 앞날과 목록에 없는 감정과 숨긴 감정은 고를 수 없다
    Given 내일과 숨긴 감정이 있다
    When 내일에 감정을 고르고 목록에 없는 감정과 숨긴 감정을 고른다
    Then 앞날은 400이고 목록에 없는 감정은 404이고 숨긴 감정은 409다

  # canon: {"schema":1,"at":"2026-11-25T16:09:29Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:day-mood.F2
  @record.mood.03
  Scenario: 감정을 해제하면 지정과 해제가 둘 다 기록에 남고 이미 해제된 날은 그대로 끝난다
    Given 오늘 감정을 골랐다
    When 해제하고 다시 해제한다
    Then 지정과 해제가 둘 다 기록에 있고 두 번째 해제는 해제된 채 끝난다

  # canon: {"schema":1,"at":"2026-11-25T16:09:30Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:day-mood.F3
  @record.mood.04
  Scenario: 한 줄은 100자까지 저장되고 비우면 없어진다
    Given 오늘 한 줄이 없다
    When 100자 한 줄을 쓰고 빈 글로 다시 쓴다
    Then 한 줄이 저장되고 빈 글에는 없어진다

  # canon: {"schema":1,"at":"2026-11-25T16:09:30Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-mood.F3
  @record.mood.05
  Scenario: 101자와 줄바꿈과 앞날의 한 줄은 저장되지 않는다
    Given 오늘과 내일이 있다
    When 101자와 줄바꿈이 든 글과 내일의 글을 쓴다
    Then 모두 400이고 저장되지 않는다

  # canon: {"schema":1,"at":"2026-11-25T16:09:30Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:day-mood.F4
  @record.mood.06
  Scenario: 기본 14종에서 시작해 더하고 이름과 이모지를 고치고 숨기고 순서를 바꾼다
    Given 처음 쓰는 사람이다
    When 감정 목록을 보고 더하고 고치고 숨기고 순서를 바꾼다
    Then 기본 8종이 순서대로 있고 더한 것과 고친 것과 숨긴 것과 새 순서가 목록에 보인다

  # canon: {"schema":1,"at":"2026-11-25T16:09:30Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-mood.F4
  @record.mood.07
  Scenario: 이름이 비었거나 8자를 넘거나 이모지가 둘이면 저장되지 않고 같은 감정을 두 번 적은 순서도 거절된다
    Given 기본 8종이 있다
    When 빈 이름과 9자 이름과 이모지 둘과 같은 감정을 두 번 적은 순서를 보낸다
    Then 모두 400이고 목록은 그대로다

  # canon: {"schema":1,"at":"2026-11-25T16:09:31Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:day-mood.F5
  @record.mood.08
  Scenario: 숨기거나 이름을 바꾼 감정의 지난 날은 그대로 그 감정이고 감정이 없는 날은 목록에 없다
    Given 피곤함을 고른 지난 날이 있고 감정이 없는 날도 있다
    When 피곤함을 숨기고 이름을 바꾸고 달의 날들을 읽는다
    Then 지난 날은 그 감정 id를 그대로 갖고 감정이 없는 날은 목록에 없다

  # canon: {"schema":1,"at":"2026-11-25T22:03:07Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-mood.F2
  @record.mood.09
  Scenario: 이미 해제된 날의 해제는 오류 없이 해제된 상태로 끝난다
    Given 감정이 해제된 날이 있다
    When 같은 날의 해제를 다시 누른다
    Then 오류 없이 감정이 없는 날로 끝나고 기록한 날이 되지 않는다

  # canon: {"schema":1,"at":"2026-11-25T22:03:09Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-mood.F5
  @record.mood.10
  Scenario: 감정을 남기지 않은 날의 칸에는 얼굴도 문구도 없다
    Given 다른 날에는 감정이 있고 이 날에는 감정을 남기지 않았다
    When 달력의 칸을 본다
    Then 감정을 남기지 않은 날의 칸에는 얼굴도 문구도 없다
