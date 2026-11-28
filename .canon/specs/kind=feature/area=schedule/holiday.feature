Feature: schedule holiday
  # canon: {"schema":1,"at":"2026-11-27T02:31:01Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-27T02:31:01Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:kr-holidays.F1
  @schedule.holiday.01
  Scenario: 받은 휴일 표에 대통령 선거와 지방선거일과 노동절이 있고 식목일은 없다
    Given 공개 휴일 캘린더에 선거일과 노동절과 식목일이 있다
    When 서버가 그 캘린더를 받아 표를 갱신하고 로그인한 사람이 읽는다
    Then 2025-06-03 대통령 선거, 2026-06-03 지방선거일, 2026-05-01 노동절이 있고 2026-04-05 식목일은 없다. 받은 곳은 캘린더의 공개 주소뿐이다

  # canon: {"schema":1,"at":"2026-11-27T02:31:03Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:kr-holidays.F1
  @schedule.holiday.02
  Scenario: 설명이 기념일인 날은 표에 없다
    Given 공개 휴일 캘린더에 설명이 기념일인 식목일, 어버이날, 스승의날, 국군의날, 크리스마스 이브, 섣달 그믐날이 있다
    When 서버가 받아 표를 갱신한다
    Then 그 날들은 표에 없고 같은 달력의 설명이 공휴일인 날은 있다. 해마다 달력의 설명이 정하므로 2025년 노동절은 없고 2026년 노동절은 있다

  # canon: {"schema":1,"at":"2026-11-27T02:31:04Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:kr-holidays.F2
  @schedule.holiday.03
  Scenario: 새해첫날은 새해 첫날로, 쉬는 날이나 대체공휴일이 든 이름은 대체공휴일로 보이고 나머지 이름은 그대로다
    Given 공개 휴일 캘린더에 새해첫날, 삼일절, 쉬는 날 삼일절, 추석 (대체공휴일), 석가탄신일 대체공휴일, 부처님오신날이 공휴일로 있다
    When 서버가 받아 표를 갱신한다
    Then 새해 첫날, 삼일절, 대체공휴일 셋, 부처님오신날로 읽힌다

  # canon: {"schema":1,"at":"2026-11-27T02:31:06Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:kr-holidays.F1
  @schedule.holiday.04
  Scenario: 받기가 실패하면 있던 표가 그대로 남고 다음에 잘 받으면 바뀐다
    Given 휴일 표가 받아져 있다
    When 받기가 503, 연결 실패, 달력이 아닌 글, 휴일이 하나도 없는 달력, 빈 글로 실패한다
    Then 표는 그대로이고 달력이 비지 않으며, 다음에 잘 받으면 새 표로 바뀐다

  # canon: {"schema":1,"at":"2026-11-27T02:31:07Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:kr-holidays.F1
  @schedule.holiday.05
  Scenario: 하루에 한 번 다시 받아도 휴일이 겹치지 않고 없어진 휴일은 표에서 빠진다
    Given 휴일 표가 받아져 있다
    When 같은 달력을 한 번 더 받고, 그다음 노동절이 빠진 달력을 받는다
    Then 첫 번째 뒤에도 항목은 그대로 한 번씩이고 두 번째 뒤에는 노동절이 없다

  # canon: {"schema":1,"at":"2026-11-27T02:31:08Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:kr-holidays.F3
  @schedule.holiday.06
  Scenario: 달은 날짜 순으로 읽히고 같은 날의 휴일 둘이 다 나오며 쪽을 넘겨 읽을 수 있다
    Given 휴일 표가 받아져 있다
    When 2026년 5월을 날짜 범위로 읽고 2025년 5월을 두 개씩 쪽으로 읽는다
    Then 5월은 노동절, 어린이날, 부처님오신날, 대체공휴일 순서로 나오고 2025-05-05의 휴일 둘이 다 나오며 쪽이 이어져 모두 한 번씩 읽힌다

  # canon: {"schema":1,"at":"2026-11-27T02:31:10Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:kr-holidays.F3
  @schedule.holiday.07
  Scenario: 휴일이 없는 날과 표 밖의 해는 빈 목록이고 모르는 조건과 로그인 없음은 거절된다
    Given 휴일 표가 받아져 있다
    When 휴일이 없는 날과 표 밖의 해를 읽고, 표에 없는 조건으로 읽고, 로그인 없이 읽는다
    Then 앞의 둘은 빈 목록이고 모르는 조건은 422 QUERY_INVALID로 /where/name을 가리키며 로그인 없음은 401 AUTH_REQUIRED다

  # canon: {"schema":1,"at":"2026-11-27T02:31:11Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:kr-holidays.F4
  @schedule.holiday.08
  Scenario: 표를 아직 받지 못했으면 오류 없이 빈 목록이다
    Given 서버가 휴일 표를 아직 받지 못했다
    When 로그인한 사람이 휴일을 읽는다
    Then 200이고 오류 없이 빈 목록이며, 받기가 실패해도 여전히 빈 목록이다

  # canon: {"schema":1,"at":"2026-11-27T02:31:13Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:kr-holidays.F5
  @schedule.holiday.09
  Scenario: 공휴일은 루틴을 쉬게 하지 않고 일정을 옮기지 않는다
    Given 모든 요일에 하는 루틴과 오늘의 일정이 있다
    When 서버가 받은 표에 오늘이 공휴일로 들어온다
    Then 오늘이 읽히지만 일정과 루틴과 쉬는 기간은 그대로이고 새 기록이 생기지 않는다

  # canon: {"schema":1,"at":"2026-11-27T02:31:14Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:kr-holidays.F1
  @schedule.holiday.10
  Scenario: 여러 날의 일정은 날마다 빨간 날이 되고 접힌 줄은 한 줄로 읽으며 달력이 아닌 글은 빈 표다
    Given 공개 휴일 캘린더에 사흘짜리 일정과 접힌 줄의 이름, 시각이 있는 일정, 이름 없는 일정, 없는 날짜의 일정이 있다
    When 그 글을 읽는다
    Then 사흘은 날마다 하나씩, 접힌 줄은 한 줄 이름으로 나오고 나머지는 없으며 달력이 아닌 글은 빈 표다

  # canon: {"schema":1,"at":"2026-11-27T02:36:57Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:kr-holidays.F1
  @schedule.holiday.11
  Scenario: 공개 캘린더가 열 초 안에 오지 않거나 반 메가바이트를 넘으면 받기가 실패하고 표가 그대로 남는다
    Given 서버가 휴일 표를 받아 두었다
    When 공개 캘린더가 시간 안에 오지 않거나, 크기를 알리거나 알리지 않고 반 메가바이트를 넘는다
    Then 받기는 실패하고 표는 그대로이며 로그에 이유가 남는다

  # canon: {"schema":1,"at":"2026-11-27T02:36:59Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:kr-holidays.F1
  @schedule.holiday.12
  Scenario: 열나흘이 넘는 하루짜리 일정은 휴일이 아니고 열나흘까지는 날마다 빨간 날이다
    Given 공개 캘린더에 열나흘, 열닷새, 끝이 없는 일정이 있다
    When 서버가 받아 표를 갱신한다
    Then 열나흘은 날마다 14일이 빨간 날이고 열닷새와 끝없는 일정은 표에 없다
