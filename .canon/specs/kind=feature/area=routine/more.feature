Feature: routine more
  # canon: {"schema":1,"at":"2026-11-25T15:42:11Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T15:42:11Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:extra-sticker.F2
  @routine.more.01
  Scenario: 회차 없는 날에 붙이면 더 해냄이고 분모는 그대로다
    Given 화·목 루틴이 있고 수요일이다
    When 수요일에 붙이고 후보를 본다
    Then kind가 more이고 회차 수와 성취는 그대로다

  # canon: {"schema":1,"at":"2026-11-25T15:42:12Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:extra-sticker.F2
  @routine.more.02
  Scenario: 앞날에는 붙지 않고 이미 붙인 루틴은 후보에 없다
    Given 더 해냄 후보 루틴이 있다
    When 내일에 붙이고 붙인 루틴을 후보에서 본다
    Then 앞날은 400이고 붙인 루틴은 후보에 없으며 모두 회차인 날에는 후보가 없다

  # canon: {"schema":1,"at":"2026-11-25T15:42:12Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:extra-sticker.F1
  @routine.more.03
  Scenario: 일정 12개 중 1개를 일찍 해내면 계획한 일은 11이고 보너스는 1이다
    Given 일정 12개 중 하나를 앞날에 미리 함으로 했다
    When 센다
    Then 계획한 일 수는 11이고 보너스는 1이다

  # canon: {"schema":1,"at":"2026-11-25T15:42:12Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:extra-sticker.F1
  @routine.more.04
  Scenario: 계획한 날이나 지난 날에 한 일은 보너스가 아니다
    Given 일정을 당일과 지난 날에 함으로 했다
    When 센다
    Then 보너스는 0이다

  # canon: {"schema":1,"at":"2026-11-25T15:42:13Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:extra-sticker.F3
  @routine.more.05
  Scenario: 도토리를 떼거나 일찍 해낸 일을 되돌리면 사라진다
    Given 더 해냄 스티커와 일찍 해낸 일정이 있다
    When 스티커를 떼고 일정을 안함으로 되돌린다
    Then 보너스가 0이 되고 일정은 분모로 돌아온다

  # canon: {"schema":1,"at":"2026-11-25T15:42:13Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:edge
  @flow:extra-sticker.F5
  @routine.more.06
  Scenario: 보너스는 해낸 날이나 붙인 날이 속한 달에 센다
    Given 11월에 해낸 일찍 해냄과 12월에 붙인 더 해냄이 있다
    When 달마다 센다
    Then 11월 1, 12월 1이다

  # canon: {"schema":1,"at":"2026-11-25T15:42:13Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:edge
  @flow:extra-sticker.F2
  @routine.more.07
  Scenario: 스티커의 종류는 붙이는 순간 정해지고 나중에 요일을 바꿔도 변하지 않는다
    Given 수요일에 붙인 planned 스티커가 있다
    When 요일을 바꾼다
    Then 그 스티커의 종류는 그대로다

  # canon: {"schema":1,"at":"2026-11-25T22:03:18Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:extra-sticker.F3
  @routine.more.08
  Scenario: 이미 뗀 도토리의 뗌은 사라진 상태로 끝난다
    Given 이미 뗀 도토리가 있다
    When 같은 도토리의 뗌을 다시 한다
    Then 오류 없이 도토리가 없는 상태로 끝난다

  # canon: {"schema":1,"at":"2026-11-25T22:03:19Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:extra-sticker.F5
  @routine.more.09
  Scenario: 일찍 해낸 일은 분모에 들지 않고 보너스에만 세어진다
    Given 일정 12개 중 하나가 계획한 날보다 앞서 해낸 날이 있다
    When 계획한 날의 달 숫자를 센다
    Then 계획한 일은 11이고 보너스는 1이며 같은 일이 둘 다에 세어지지 않는다

  # canon: {"schema":1,"at":"2026-11-26T01:20:53Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:extra-sticker.F4
  @routine.more.10
  Scenario: 더 해냄 스티커나 일찍 해낸 일의 도토리가 붙는 순간 똥구리가 도토리 곁에서 손을 흔들다 간다
    Given 오늘 하루 페이지가 열려 있고 이미 일찍 해낸 도토리가 하나 있다
    When 더 해냄 붙이기에서 루틴을 고르고 따로 내일 일정이 열린 하루 페이지에서 그 일정을 함으로 바꾼다
    Then 붙이는 순간 도토리 곁에 똥구리가 손을 흔드는 그림이 하나 나오고 잠시 뒤 사라지며 열 때 있던 도토리에는 나오지 않았다

  # canon: {"schema":1,"at":"2026-11-26T01:20:55Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:extra-sticker.F4
  @routine.more.11
  Scenario: 루틴 스티커나 그날 할 일의 함이나 미룸에는 똥구리가 나오지 않고 하루 페이지를 열 때 이미 있던 도토리에도 나오지 않는다
    Given 오늘 하루 페이지가 열려 있고 이미 일찍 해낸 도토리가 하나 있다
    When 루틴 스티커를 붙이고 오늘 할 일을 함으로 바꾸고 다른 일정을 내일로 미룬다
    Then 어느 때에도 똥구리 그림이 나오지 않는다

  # canon: {"schema":1,"at":"2026-11-26T01:20:56Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:edge
  @flow:extra-sticker.F4
  @routine.more.12
  Scenario: 움직임 줄이기를 켠 기기에서는 똥구리가 손을 흔들지 않고 그림만 나왔다 간다
    Given 이 기기가 움직임 줄이기로 정해져 있고 하루 페이지가 열려 있다
    When 더 해냄 붙이기에서 루틴을 고른다
    Then 똥구리 그림이 흔들림이나 나타나는 움직임 없이 나왔다가 잠시 뒤 사라진다
