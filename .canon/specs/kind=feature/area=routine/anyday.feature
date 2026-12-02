Feature: 요일 없는 루틴
  # canon: {"schema":1,"at":"2026-11-29T07:47:05Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-29T07:47:37Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-anyday.F1
  @routine.anyday.01
  Scenario: 요일 없이 만든 루틴이 지난 날과 만들기 전 날에도 붙는다
    Given 요일 없이 만든 루틴이 있고 오늘은 수요일이다
    When 오늘, 어제, 루틴을 만든 날보다 앞선 날에 붙인다
    Then 네 번 모두 붙고 스티커는 id와 루틴과 날만 갖는다

  # canon: {"schema":1,"at":"2026-11-29T07:48:06Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-anyday.F1
  @routine.anyday.04
  Scenario: 요일 없는 루틴이 든 쉬기는 거절된다
    Given 요일 없는 루틴과 요일 있는 루틴이 있다
    When 요일 없는 루틴만, 또 둘을 함께 넣어 쉬기를 만든다
    Then 400 INPUT_INVALID(/routines)이고 쉬는 기간은 만들어지지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:48:27Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:edge
  @flow:routine-anyday.F1
  @routine.anyday.05
  Scenario: 요일을 없음으로 고쳤다가 되돌려도 지난 날은 그대로다
    Given 월·수·금 루틴에 지난 금요일 스티커가 있다
    When 요일을 없음으로 고치고 다시 화·목으로 고친다
    Then 없음은 오늘부터이고 옛 화요일은 거절되며 오늘 스티커가 있으면 되돌림은 내일부터다

  # canon: {"schema":1,"at":"2026-11-29T07:48:44Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-anyday.F1
  @routine.anyday.15
  Scenario: 요일 칩과 요일 없이 칩이 서로를 풀고 요일 없는 루틴이 만들어진다
    Given 새 루틴 페이지가 열려 있다
    When 월요일 칩과 요일 없이 칩을 번갈아 누르고 저장한다
    Then 한쪽을 고르면 다른 쪽이 풀리고 요일 빈 루틴이 만들어진다

  # canon: {"schema":1,"at":"2026-11-29T07:48:57Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-anyday.F1
  @routine.anyday.25
  Scenario: 요일도 요일 없이도 고르지 않으면 저장하지 않고 이유를 말한다
    Given 새 루틴 페이지에서 이름만 적었다
    When 요일도 요일 없이도 고르지 않고 저장을 시도한다
    Then 저장되지 않고 요일을 고르라는 이유가 보인다

  # canon: {"schema":1,"at":"2026-11-29T07:49:06Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-anyday.F2
  @routine.anyday.07
  Scenario: 요일 없는 날은 그날 효력이 있는 요일 규칙으로 가려지고 보관한 날부터는 없다
    Given 요일 규칙이 여럿인 루틴이 있다
    When 날마다 요일 없는 날인지 묻는다
    Then 그날 효력이 있는 규칙으로 가려지고 만들기 전 날은 첫 규칙을 따르며 보관한 날부터는 아니다

  # canon: {"schema":1,"at":"2026-11-29T07:49:14Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-anyday.F2
  @routine.anyday.13
  Scenario: 지난 날과 만들기 전 날의 하루 보기에도 요일 없는 루틴의 줄이 있다
    Given 요일 없는 루틴이 있다
    When 지난 날과 만든 날보다 앞선 날의 하루 보기를 연다
    Then 루틴 줄의 동그라미가 있고 눌러 붙일 수 있다

  # canon: {"schema":1,"at":"2026-11-29T07:49:23Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-anyday.F2
  @routine.anyday.03
  Scenario: 요일 있는 루틴은 회차가 아닌 날과 만들기 전 날에 붙지 않는다
    Given 화·목 루틴이 있다
    When 수요일과 루틴을 만들기 전 목요일에 붙인다
    Then 둘 다 400 INPUT_INVALID(/on)이고 스티커는 붙지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:49:32Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:edge
  @flow:routine-anyday.F2
  @routine.anyday.06
  Scenario: 보관한 루틴은 보관한 날부터 붙지 않고 그 전 날은 남는다
    Given 요일 없는 루틴에 지난 스티커가 있다
    When 오늘 보관하고 오늘과 그 전 날에 붙인다
    Then 오늘은 409 ROUTINE_CONFLICT이고 그 전 날은 붙는다

  # canon: {"schema":1,"at":"2026-11-29T07:49:44Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:edge
  @flow:routine-anyday.F2
  @routine.anyday.21
  Scenario: 한 줄에 다 안 들어가는 루틴은 줄 크기 그대로 옆으로 스크롤하고 가려진 끝이 흐려진다
    Given 루틴 줄이 한 줄에 다 안 들어간다
    When 옆으로 스크롤한다
    Then 가려진 끝이 흐려지고 다 들어가면 흐림이 없으며 줄의 크기는 그대로다

  # canon: {"schema":1,"at":"2026-11-29T07:49:56Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-anyday.F3
  @routine.anyday.11
  Scenario: 요일 없는 루틴의 동그라미를 누르면 그날 한 것이 되고 다시 누르면 떨어진다
    Given 오늘 하루 보기에 요일 없는 루틴의 점선 동그라미가 있다
    When 동그라미를 누르고 다시 누른다
    Then 그날 한 것으로 붙고 다시 누르면 점선으로 돌아온다

  # canon: {"schema":1,"at":"2026-11-29T07:50:06Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-anyday.F3
  @routine.anyday.02
  Scenario: 앞날은 거절되고 하루에 하나이며 뗀 스티커는 사라진다
    Given 요일 없는 루틴이 있다
    When 내일에 붙이고 오늘에 두 번 붙이고 붙은 것을 뗀다
    Then 내일은 400(/on)이고 같은 날 둘째는 409 STICKER_CONFLICT이며 뗀 스티커는 없다

  # canon: {"schema":1,"at":"2026-11-29T07:50:15Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-anyday.F3
  @routine.anyday.10
  Scenario: 규칙이 회차가 아닌 날은 거절하고 요일 없는 루틴의 지난 날은 받는다
    Given 요일 있는 루틴과 요일 없는 루틴이 규칙 앞에 있다
    When 회차가 아닌 날, 만들기 전 날, 앞날, 지난 날에 붙이는 명령을 낸다
    Then not-planned, before-created, future-day로 거절되고 요일 없는 루틴의 지난 날은 받는다

  # canon: {"schema":1,"at":"2026-11-29T07:50:26Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-anyday.F3
  @routine.anyday.12
  Scenario: 오늘 이후의 날은 동그라미가 흐리고 눌러도 아무것도 하지 않는다
    Given 내일의 하루 보기가 열려 있다
    When 요일 없는 루틴의 동그라미를 누른다
    Then 동그라미는 흐리고 눌러도 스티커가 붙지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:50:41Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:edge
  @flow:routine-anyday.F3
  @routine.anyday.17
  Scenario: 새벽에 기기가 보낸 어제의 날짜가 오늘이라 앞날이 그 기준으로 가려진다
    Given 하루 시작이 6시인 사람의 새벽 1시 30분이다
    When 기기가 어제 날짜를 오늘로 보내 오늘 달력 날짜에 붙인다
    Then 앞날이라 거절되고 어제 날짜에는 붙으며 며칠 전의 오늘은 그날 기준으로 받아들이고 하루 넘게 앞선 오늘은 거절된다

  # canon: {"schema":1,"at":"2026-11-29T07:51:02Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-anyday.F4
  @routine.anyday.18
  Scenario: 달력 칸이 읽는 자료는 그날 한 루틴의 색을 루틴 순서로 준다
    Given 월요일에 운동과 스트레칭을, 수요일에 스트레칭을 한 달이 있다
    When 달력 칸의 자료를 읽는다
    Then 월요일은 파랑과 초록, 수요일은 초록이고 한 것이 없는 날은 없다

  # canon: {"schema":1,"at":"2026-11-29T07:51:27Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-anyday.F4
  @routine.anyday.19
  Scenario: 옛 더 해냄 스티커도 도토리 자리가 아니라 루틴 색 점이다
    Given 요일 있는 루틴을 회차가 아닌 날에 붙인 옛 스티커가 있다
    When 달력 칸의 자료와 자리를 읽는다
    Then 루틴 색 점으로 읽히고 도토리 자리는 생기지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:51:48Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-anyday.F5
  @routine.anyday.08
  Scenario: 요일 없는 루틴은 분모가 없고 한 날 수만 센다
    Given 요일 없는 루틴에 세 날의 스티커가 있다
    When 그달의 숫자를 센다
    Then 회차 0, 한 날 3이고 앞날은 세지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:52:01Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-anyday.F5
  @routine.anyday.16
  Scenario: 성장 탭 루틴 카드가 요일 없는 루틴의 한 날 수를 보인다
    Given 요일 없는 루틴을 이번 달 오늘 한 번 한 계정이다
    When 성장 탭을 연다
    Then 그 루틴의 카드에 한 날 수가 있다

  # canon: {"schema":1,"at":"2026-11-29T07:52:15Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-anyday.F5
  @routine.anyday.26
  Scenario: 한 날도 회차도 없는 루틴은 카드에 없고 앞날은 세지 않는다
    Given 한 날도 회차도 없는 루틴과 앞날 스티커만 있는 루틴이 있다
    When 그달의 숫자를 센다
    Then 어느 쪽도 카드에 없고 앞날은 세지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:52:52Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:edge
  @flow:routine-anyday.F5
  @routine.anyday.22
  Scenario: 루틴을 한 날은 계획한 일 수와 도토리 수에 들지 않는다
    Given 일정 12개 중 1개를 일찍 해냈고 요일 없는 루틴을 세 날 했다
    When 그달의 숫자를 센다
    Then 계획한 일 수 11, 도토리 1이고 루틴을 한 날은 어디에도 들지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:53:25Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-anyday.F6
  @routine.anyday.09
  Scenario: 옛 더 해냄 사건은 읽히고 그 루틴의 한 날이 되며 도토리가 아니다
    Given 스티커에 종류가 있던 때의 사건이 있다
    When 사건을 읽어 스티커와 숫자를 만든다
    Then 읽기가 실패하지 않고 한 날로 읽히며 회차의 분자와 도토리 수에는 들지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:53:47Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-anyday.F6
  @routine.anyday.20
  Scenario: 어느 화면에도 루틴 더 해냄이 없다
    Given 오늘 하루 보기와 루틴 관리가 열려 있다
    When 화면의 글자를 본다
    Then 루틴 더 해냄이라는 글자가 어느 쪽에도 없다

  # canon: {"schema":1,"at":"2026-11-29T07:54:05Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-anyday.F6
  @routine.anyday.14
  Scenario: 옛 더 해냄 스티커는 지울지 묻고 확인해야 지워진다
    Given 요일 있는 루틴을 회차가 아닌 날에 붙인 옛 스티커가 하루 보기에 있다
    When 그 동그라미를 누르고 취소한 뒤 다시 눌러 지우기를 고른다
    Then 누르면 이 날 기록을 지울까요를 묻고 취소하면 그대로이며 지우기를 해야 지워진다

  # canon: {"schema":1,"at":"2026-11-29T07:54:19Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-anyday.F6
  @routine.anyday.27
  Scenario: 일찍 해낸 일정의 도토리는 그대로 남는다
    Given 계획한 날보다 앞서 해낸 일정이 있다
    When 그달의 도토리를 센다
    Then 도토리 1이다

  # canon: {"schema":1,"at":"2026-11-29T07:57:21Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-anyday.F7
  @routine.anyday.23
  Scenario: 고치는 루틴은 요일이 있든 없든 옆에 이번 달이 있다
    Given 요일 있는 루틴과 요일 없는 루틴이 있다
    When 각각 고치는 페이지를 연다
    Then 둘 다 요일 옆에 이번 달이 있다

  # canon: {"schema":1,"at":"2026-11-29T07:57:39Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-anyday.F7
  @routine.anyday.24
  Scenario: 아직 만들지 않은 루틴은 요일 없이를 고르면 달이 접히고 요일을 고르면 돌아온다
    Given 새 루틴 페이지가 열려 있다
    When 요일 없이를 고르고 다시 요일을 고른다
    Then 요일 없이면 이번 달이 접히고 요일을 고르면 돌아온다
