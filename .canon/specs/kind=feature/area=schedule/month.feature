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

  # canon: {"schema":1,"at":"2026-12-02T06:45:43Z","actor":{"agent_id":"CalendarHideTodo","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:calendar-hide-todo.F1
  @schedule.month.09
  Scenario: 약속 하나와 할 일 하나가 안 함으로 있는 날의 칸에는 약속의 동그라미 하나만 있다
    Given 12/10에 약속 하나와 할 일 하나가 있고 둘 다 안 함이다
    When 달력 탭에서 그 날의 칸을 본다
    Then 칸에는 약속의 동그라미 하나만 있고 할 일의 동그라미는 없으며 칸의 이름은 일정 1개다

  # canon: {"schema":1,"at":"2026-12-02T06:45:48Z","actor":{"agent_id":"CalendarHideTodo","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:calendar-hide-todo.F1
  @schedule.month.10
  Scenario: 해낸 할 일의 스티커는 칸에 붙지 않고 해낸 약속의 스티커는 붙는다
    Given 한 날에 해낸 할 일 하나와 해낸 약속 하나가 있다
    When 달력 탭에서 그 날의 칸을 본다
    Then 칸에는 약속의 스티커 하나만 있고 할 일의 스티커는 없다

  # canon: {"schema":1,"at":"2026-12-02T06:45:52Z","actor":{"agent_id":"CalendarHideTodo","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:calendar-hide-todo.F1
  @schedule.month.11
  Scenario: 약속 하나와 할 일 일곱이 있는 날은 동그라미 하나이고 빠진 할 일이 +N으로 세어지지 않는다
    Given 한 날에 약속 하나와 할 일 일곱이 있다
    When 달력 탭에서 그 날의 칸을 본다
    Then 칸에는 동그라미 하나가 있고 +N이 없으며 칸의 이름은 일정 1개다

  # canon: {"schema":1,"at":"2026-12-02T06:45:56Z","actor":{"agent_id":"CalendarHideTodo","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:calendar-hide-todo.F1
  @schedule.month.12
  Scenario: 96px 이상 칸에서 약속 하나와 할 일 둘은 약속의 제목 칩 하나이고 이틀에 걸친 할 일은 띠가 없고 이틀에 걸친 약속은 띠가 있다
    Given 한 날에 약속 하나와 할 일 둘이 있고 이틀에 걸친 할 일과 이틀에 걸친 약속이 있다
    When 96px 이상 칸의 달력 탭에서 칸을 본다
    Then 제목 칩은 약속의 것 하나뿐이고 띠는 이틀에 걸친 약속의 것만 있으며 할 일만 걸친 달은 띠 줄이 없다

  # canon: {"schema":1,"at":"2026-12-02T06:46:00Z","actor":{"agent_id":"CalendarHideTodo","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:calendar-hide-todo.F1
  @schedule.month.13
  Scenario: 할 일만 있는 날은 일정 없는 날과 같은 칸이고 칸의 이름에 일정 수가 없으며 그 칸을 눌러 연 하루에는 할 일이 있다
    Given 한 날에는 할 일만 있고 다른 날에는 아무 일정도 없다
    When 달력 탭에서 두 칸을 보고 할 일만 있는 칸을 누른다
    Then 두 칸은 같은 모습이고 칸의 이름에 일정 수가 없으며 연 하루에는 그 할 일이 있다

  # canon: {"schema":1,"at":"2026-12-02T06:46:05Z","actor":{"agent_id":"CalendarHideTodo","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:calendar-hide-todo.F2
  @schedule.month.14
  Scenario: 일찍 해낸 할 일은 해낸 날의 칸에 도토리가 없고 미룬 할 일은 원래 날의 칸에 화살표가 없으며 하루 페이지에는 보너스 스티커와 미룸이 남는다
    Given 날짜보다 일찍 해낸 할 일과 다른 날로 미룬 할 일이 있다
    When 달력 탭에서 해낸 날과 원래 날의 칸을 보고 그 하루를 연다
    Then 칸에는 도토리도 화살표도 없고 하루 페이지에는 보너스 스티커와 미룸이 있다

  # canon: {"schema":1,"at":"2026-12-02T06:46:09Z","actor":{"agent_id":"CalendarHideTodo","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:calendar-hide-todo.F3
  @schedule.month.15
  Scenario: 성장 탭의 계획한 일과 해낸 수는 할 일을 센다
    Given 이 달에 할 일과 약속이 있고 그중 몇은 해냈다
    When 성장 탭의 이 달 숫자를 본다
    Then 계획한 일과 해낸 수는 할 일을 센 숫자다

  # canon: {"schema":1,"at":"2026-12-02T06:46:13Z","actor":{"agent_id":"CalendarHideTodo","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:calendar-hide-todo.F4
  @schedule.month.16
  Scenario: 약속을 할 일로 바꾸면 칸에서 사라지고 할 일을 이벤트로 바꾸면 칸에 나타난다
    Given 칸에 약속 하나가 보이고 다른 날에 할 일 하나가 있다
    When 약속을 할 일로, 할 일을 이벤트로 바꾼다
    Then 약속은 칸에서 사라지고 이벤트가 된 일은 칸에 나타난다

  # canon: {"schema":1,"at":"2026-12-02T06:46:17Z","actor":{"agent_id":"CalendarHideTodo","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:calendar-hide-todo.F4
  @schedule.month.17
  Scenario: 서버가 종류 바꾸기를 거절하면 칸은 서버가 아는 모습이다
    Given 칸에 약속 하나가 보인다
    When 약속을 할 일로 바꾸는 쓰기를 서버가 거절한다
    Then 칸에는 그 약속의 동그라미가 다시 있다

  # canon: {"schema":1,"at":"2026-12-02T06:46:22Z","actor":{"agent_id":"CalendarHideTodo","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:calendar-hide-todo.F5
  @schedule.month.18
  Scenario: 일정 적기의 날짜 달력에서도 할 일의 동그라미나 칩이 칸에 없다
    Given 내일에 할 일 하나와 모레에 약속 하나가 있다
    When 일정 적기의 날짜 달력을 연다
    Then 내일 칸에는 할 일의 동그라미도 칩도 없고 일정 수도 없으며 모레 칸에는 약속의 동그라미가 있다
