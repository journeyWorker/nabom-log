Feature: schedule suggest
  # canon: {"schema":1,"at":"2026-11-25T15:19:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}

  # canon: {"schema":1,"at":"2026-11-25T15:19:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-suggest.F1
  @schedule.suggest.01
  Scenario: 추천 카드가 읽는 목록은 언젠가에서 오래 기다린 일 다섯 개까지와 나머지를 준다
    Given 언젠가에 일이 일곱 개 있다
    When limit 5로 읽고 cursor로 이어 읽는다
    Then 다섯 개와 nextCursor가 오고 이어서 나머지 둘이 온다

  # canon: {"schema":1,"at":"2026-11-25T15:19:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b315add516d25f44ce0d8676"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-suggest.F2
  @schedule.suggest.02
  Scenario: 고른 일 중 이미 지운 일은 거절되고 나머지는 올라간다
    Given 일 셋을 골랐는데 하나는 다른 기기에서 지웠다
    When 하나씩 같은 날로 올린다
    Then 지운 일만 404이고 나머지 둘은 그 날의 안함 일정이 된다

  # canon: {"schema":1,"at":"2026-11-26T00:50:39Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-suggest.F1
  @schedule.suggest.03
  Scenario: 새 주에 처음 열면 언젠가에서 기다리는 일이 카드로 뜨고 일마다 고를 수 있다
    Given 언젠가에 일이 넷 있고 이 기기가 이번 주를 처음 연다
    When 앱을 열고 카드를 펼쳐 일 하나를 고른다
    Then 언젠가에서 기다리는 일 4개 줄이 캘린더 위에 뜨고 펼치면 일마다 고르는 칸이 넷이며 고르기 전에는 날짜 고르기가 막혀 있고 고른 뒤에는 열리며 이번 주와 이번 달이 이 기기에 적힌다

  # canon: {"schema":1,"at":"2026-11-26T01:20:46Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-suggest.F1
  @flow:plan-suggest.F3
  @schedule.suggest.04
  Scenario: 카드를 보고 닫은 주에 앱을 다시 열면 카드가 뜨지 않고 기기에 남은 것이 없는 기기에서는 뜬다
    Given 카드를 보고 닫은 기기가 있다
    When 같은 주에 앱을 다시 열고 기기에 남은 것을 지운 채 한 번 더 연다
    Then 다시 연 캘린더에는 카드가 없고 기기에 남은 것이 없는 기기에는 카드가 뜬다

  # canon: {"schema":1,"at":"2026-11-26T01:20:47Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-suggest.F3
  @schedule.suggest.05
  Scenario: 카드의 닫기를 누르면 카드만 사라지고 기기에도 서버에도 바뀐 것이 없다
    Given 카드를 펼친 첫 열기가 있다
    When 닫기를 누른다
    Then 카드가 사라지고 이 기기에 올릴 기록이 없으며 서버는 아무것도 받지 않았고 언젠가의 일은 그대로 넷이다

  # canon: {"schema":1,"at":"2026-11-26T01:20:49Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-suggest.F3
  @schedule.suggest.06
  Scenario: 카드를 보기만 하고 앱을 닫으면 같은 주의 다음 열기에도 카드가 없고 아무것도 쓰이지 않는다
    Given 카드를 보기만 한 첫 열기가 있다
    When 앱을 닫고 같은 주에 다시 연다
    Then 이번 주가 이 기기에 적혀 있고 다시 연 캘린더에는 카드가 없으며 올릴 기록도 서버가 받은 것도 없다

  # canon: {"schema":1,"at":"2026-11-26T01:20:50Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-suggest.F4
  @schedule.suggest.07
  Scenario: 언젠가에 기다리는 일이 없으면 카드도 문장도 없고 그 기간을 쓴 것으로 치지도 않는다
    Given 언젠가에 기다리는 일이 하나도 없다
    When 앱을 연다
    Then 캘린더만 열리고 카드도 제목 문장도 없으며 이 기기에 보인 기간이 적히지 않는다

  # canon: {"schema":1,"at":"2026-11-26T01:20:51Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-suggest.F1
  @schedule.suggest.08
  Scenario: 하루에서 언젠가로 옮긴 일도 언젠가에 적은 일처럼 카드에 뜬다
    Given 언젠가의 일 중 셋을 빼고 하루에서 언젠가로 옮긴 일 하나만 남아 있다
    When 앱을 열고 카드를 펼친다
    Then 언젠가에서 기다리는 일 1개 줄이 뜨고 펼치면 옮긴 일의 제목이 있다

  # canon: {"schema":1,"at":"2026-11-26T01:20:52Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-suggest.F1
  @flow:plan-suggest.F4
  @schedule.suggest.09
  Scenario: 기다리는 일을 읽지 못하면 카드 없이 캘린더가 그대로 열리고 그 기간을 쓴 것으로 치지 않는다
    Given 서버가 언젠가에서 기다리는 일의 목록을 읽어 주지 못한다
    When 앱을 열고 서버가 다시 읽어 주는 뒤에 한 번 더 연다
    Then 처음 연 캘린더는 평소처럼 열려 오늘 칸이 있고 카드도 문장도 없으며 쓰인 것이 없고 이번 주도 적히지 않으며 다시 연 앱에는 카드가 뜬다
