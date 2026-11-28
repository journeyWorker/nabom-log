Feature: schedule month
  # canon: {"schema":1,"at":"2026-11-25T14:48:55Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}

  # canon: {"schema":1,"at":"2026-11-25T14:48:55Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:calendar-month.F1
  @schedule.month.01
  Scenario: 한 달 조회는 그 달의 일정만 적은 순서로 주고 허용되지 않은 필드는 거절한다
    Given 여러 달에 일정이 있다
    When 한 달 범위로 QUERY를 보낸다
    Then 그 달의 일정만 적은 순서로 오고 limit과 cursor로 이어진다

  # canon: {"schema":1,"at":"2026-11-25T15:01:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:calendar-month.F1
  @schedule.month.02
  Scenario: registry에 없는 필드는 QUERY_INVALID로 거절된다
    Given 일정 컬렉션이 있다
    When registry에 없는 필드로 QUERY를 보낸다
    Then 422 QUERY_INVALID이고 error.field가 그 필드의 JSON pointer다

  # canon: {"schema":1,"at":"2026-11-25T22:03:01Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:calendar-month.F2
  @schedule.month.03
  Scenario: 보는 달은 주소의 달이고 머리에 년월이 한 줄로 있다
    Given 주소에 지난 달이 있다
    When 달력을 연다
    Then 머리에 그 달의 년월이 한 줄로 있다

  # canon: {"schema":1,"at":"2026-11-25T22:03:02Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:calendar-month.F2
  @schedule.month.04
  Scenario: 주소의 달을 알아볼 수 없으면 이번 달이 열린다
    Given 주소의 달이 알아볼 수 없는 글이다
    When 달력을 연다
    Then 이번 달이 열린다

  # canon: {"schema":1,"at":"2026-11-25T22:03:03Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:calendar-month.F3
  @schedule.month.05
  Scenario: 칸 전체가 하나의 누름 대상이고 누르면 그 날이 열리며 낭독은 날짜와 일정 수와 해낸 수다
    Given 일정이 하나 있고 함인 날의 칸이 있다
    When 칸을 누른다
    Then 칸 전체가 누름 대상이고 그 날을 열며 낭독은 날짜와 일정 수와 해낸 수다

  # canon: {"schema":1,"at":"2026-11-25T22:03:04Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:calendar-month.F3
  @schedule.month.06
  Scenario: 달력의 주소에 날짜가 있어도 달만 열리고 하루는 하루 탭의 주소로만 열린다
    Given 달력의 주소에 날짜가 있다
    When 달력을 연다
    Then 달만 열리고 하루 페이지는 달력 위에 열리지 않는다

  # canon: {"schema":1,"at":"2026-11-25T22:03:05Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:calendar-month.F4
  @schedule.month.07
  Scenario: 하루 페이지에서 함으로 바꾸면 칸의 점선 자리가 스티커로 바뀐다
    Given 칸에 안함 일정이 하나 있다
    When 하루 페이지에서 그 일정을 함으로 바꾼다
    Then 칸의 점선 자리가 스티커로 바뀐다

  # canon: {"schema":1,"at":"2026-11-25T22:03:06Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:calendar-month.F4
  @schedule.month.08
  Scenario: 서버가 그 쓰기를 거절하면 칸은 서버가 아는 모습으로 돌아온다
    Given 하루 페이지에서 함으로 바꾼 쓰기를 서버가 거절한다
    When 칸을 본다
    Then 칸은 서버가 아는 모습인 점선 자리로 돌아온다
