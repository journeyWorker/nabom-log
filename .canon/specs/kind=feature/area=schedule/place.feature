Feature: schedule place
  # canon: {"schema":1,"at":"2026-11-27T18:14:42Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-27T18:14:42Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-place.F1
  @schedule.place.01
  Scenario: 장소를 적고 저장하면 그날의 일정에 장소가 읽히고 장소 없는 일정에는 없다
    Given 로그인한 사람이 있다
    When 장소와 함께 일정을 적고 장소 없는 일정도 적은 뒤 그날을 읽는다
    Then 장소가 적힌 일정에는 장소가 읽히고 없는 일정에는 장소도 야외도 없으며 날짜 없는 할 일에도 장소를 적을 수 있다

  # canon: {"schema":1,"at":"2026-11-27T18:14:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-place.F1
  @schedule.place.02
  Scenario: 장소는 백 자까지이고 백한 자는 거절되며 공백은 장소가 아니고 글이 없는 장소는 장소를 뗀다
    Given 로그인한 사람이 있다
    When 백 자의 장소와 백한 자의 장소를 적고 공백만 적고 있는 장소를 글 없이 고친다
    Then 백 자는 되고 백한 자는 400 INPUT_INVALID이며 기록은 늘지 않고 공백은 장소가 없으며 글이 없는 장소는 장소를 떼고 없는 장소를 또 떼면 아무것도 적히지 않는다

  # canon: {"schema":1,"at":"2026-11-27T18:14:44Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-place.F1
  @schedule.place.03
  Scenario: 장소를 바꾸면 지역까지 새 장소로 바뀌고 같은 장소는 기록이 늘지 않으며 메모에 적은 장소는 그대로다
    Given 메모에 장소를 적은 일정이 지역이 있는 장소와 함께 있다
    When 장소를 다른 글로 바꾸고 같은 글을 다시 보낸다
    Then 새 장소에는 지역이 없고 메모는 그대로이며 같은 장소는 기록이 늘지 않는다

  # canon: {"schema":1,"at":"2026-11-27T18:14:45Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-place.F3
  @schedule.place.04
  Scenario: 야외는 처음에 꺼져 있고 켜면 다시 읽어도 켜져 있으며 끄면 사라진다
    Given 야외 표시가 없는 일정이 있다
    When 야외를 켜고 다시 켜고 끄고 야외인 일정을 새로 적는다
    Then 켜면 읽을 때마다 켜져 있고 다시 켜도 기록이 늘지 않으며 끄면 야외가 사라지고 처음부터 야외로 적을 수 있다

  # canon: {"schema":1,"at":"2026-11-27T18:14:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-place.F4
  @schedule.place.05
  Scenario: 고른 지역은 장소와 함께 읽히고 지역 없이 장소를 다시 적으면 지역이 빠진다
    Given 제주시를 지역으로 둔 장소의 일정이 있다
    When 지역 없이 같은 장소를 적고 서울 종로구를 지역으로 적는다
    Then 지역이 장소와 함께 읽히고 없이 적으면 빠지고 다른 지역으로 바뀐다

  # canon: {"schema":1,"at":"2026-11-27T18:14:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-place.F4
  @schedule.place.06
  Scenario: 지역표에 없는 지역은 어디에 적어도 거절되고 아무것도 적히지 않는다
    Given 장소가 있는 일정이 있다
    When 99999와 네 자리와 열 자리와 지역 이름과 빈 글을 지역으로 적고 고친다
    Then 모두 400 INPUT_INVALID이고 /place/region이 말해지며 기록은 늘지 않는다

  # canon: {"schema":1,"at":"2026-11-27T18:14:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-place.F1
  @schedule.place.07
  Scenario: 반복 일정에도 장소와 야외가 있고 한 회차만 다르거나 없게 할 수 있으며 뒤의 날부터 바꿀 수 있다
    Given 장소와 야외가 있는 월요일마다의 반복 일정이 있다
    When 한 회차를 다른 장소로 바꾸고 다른 회차의 장소를 떼고 마지막 회차부터 장소를 바꾼다
    Then 회차마다 장소가 읽히되 바꾼 회차와 뗀 회차와 뒤의 날만 다르고 야외를 끈 회차에는 야외가 없다

  # canon: {"schema":1,"at":"2026-11-27T18:14:48Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-place.F1
  @schedule.place.08
  Scenario: 일정을 미루거나 반복으로 바꿔도 장소와 야외가 따라간다
    Given 장소와 야외가 있는 일정과 장소가 있는 다른 일정이 있다
    When 앞의 것을 미루고 뒤의 것을 반복으로 바꾼다
    Then 미룬 일정과 첫 회차에 장소와 야외가 그대로 있다

  # canon: {"schema":1,"at":"2026-11-27T18:14:49Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-place.F3
  @schedule.place.09
  Scenario: 바꿀 것이 없는 요청은 거절되고 이미 그런 장소와 야외 표시를 다시 적으면 아무것도 적히지 않는다
    Given 장소가 있는 일정이 있다
    When 바꿀 것이 없이 고치고 같은 장소와 이미 꺼진 야외를 다시 적는다
    Then 빈 요청은 400이고 나머지는 200이며 기록은 늘지 않는다

  # canon: {"schema":1,"at":"2026-11-27T18:14:50Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-place.F1
  @schedule.place.10
  Scenario: 내보내는 캘린더 파일에서 장소는 표준 속성이고 지역과 야외는 따로 적히며 장소 없는 일정에는 없다
    Given 장소와 지역과 야외가 있는 일정과 장소만 있는 일정과 장소 없는 일정과 장소가 있는 반복이 있다
    When 캘린더 파일로 내보낸다
    Then LOCATION에 글이 쉼표와 쌍반점을 감싸 적히고 지역과 야외는 X-NABOM 속성이며 장소 없는 일정에는 없고 반복의 구간과 한 회차의 구성요소에도 각자의 장소가 적힌다

  # canon: {"schema":1,"at":"2026-11-27T18:14:51Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-place.F4
  @schedule.place.11
  Scenario: 지역표는 시·군·구마다 다섯 자리 코드로 한 번씩 있고 장소는 표에 있는 코드만 지닌다
    Given 지역표가 있다
    When 표의 줄과 장소의 지역 값을 읽는다
    Then 이백 줄이 넘고 코드가 다섯 자리로 한 번씩이며 제주시와 종로구가 있고 표에 없는 값은 장소가 지니지 못한다
