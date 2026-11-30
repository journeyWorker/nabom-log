Feature: app daystart
  # canon: {"schema":1,"at":"2026-11-29T07:30:46Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-29T07:30:46Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:day-start
  @case:happy
  @flow:day-start.F1
  @app.daystart.01
  Scenario: 하루 시작 시각을 오전 5시로 고르면 설정 줄이 오전 5시가 되고 하루 보기의 축이 오전 5시에서 시작한다
    Given 설정이 열려 있고 하루 시작 시각이 오전 6시이다
    When 하루 시작 시각의 시간 칸에서 오전 5시를 고르고 저장을 누른다
    Then 설정의 줄이 오전 5시가 되고 하루 보기의 시각 이름이 오전 5시부터 시작한다

  # canon: {"schema":1,"at":"2026-11-29T07:31:04Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:day-start
  @case:failure
  @flow:day-start.F1
  @app.daystart.02
  Scenario: 하루 시작 시각을 정하지 못하면 앞의 값이 남고 안내가 있으며 정하는 동안 시간 칸과 저장은 눌리지 않는다
    Given 설정의 하루 시작 시각이 열려 있고 서버가 쓰기를 받지 못한다
    When 시간 칸에서 오전 5시를 고르고 저장을 누른다
    Then 안내가 나오고 선택은 앞의 오전 6시에 돌아오며 쓰는 동안 시간 칸은 비활성이고 저장은 기다린다

  # canon: {"schema":1,"at":"2026-11-29T07:31:25Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:day-start
  @case:happy
  @flow:day-start.F2
  @app.daystart.03
  Scenario: 시작 시각 전의 새벽에는 오늘이 어제의 날짜이고 오전 6시 정각에 오늘이 바뀐다
    Given 시작이 오전 6시이다
    When 새벽 1시 30분에 하루 보기를 열고 오전 6시 정각에도 연다
    Then 새벽에는 어제 날짜의 하루가 열리고 오전 6시 정각에는 오늘 날짜의 하루가 열린다

  # canon: {"schema":1,"at":"2026-11-29T07:31:40Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:day-start
  @case:failure
  @flow:day-start.F2
  @app.daystart.04
  Scenario: 새벽에 한 루틴 체크는 어제의 하루에 붙고 달력의 오늘 날짜에는 붙지 않는다
    Given 시작이 오전 6시이고 지금은 새벽 1시 30분이며 오늘의 루틴이 있다
    When 하루 보기의 루틴 동그라미를 누른다
    Then 스티커는 어제의 날짜에 붙고 달력의 오늘 날짜에는 붙지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:31:51Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:day-start
  @case:happy
  @flow:day-start.F3
  @app.daystart.05
  Scenario: 하루 보기의 축은 시작 시각에서 다음 시작 시각까지이고 끝에 다음 시작 시각의 이름과 줄이 서며 시작 전의 이름은 없다
    Given 하루 시작 시각이 오전 6시이다
    When 하루 보기를 연다
    Then 시각 이름은 오전 6시부터 오전 5시까지 24개이고 끝에 오전 6시의 이름과 줄이 서며 오전 6시 전의 이름은 두 번 나오지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:31:59Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:day-start
  @case:failure
  @flow:day-start.F3
  @app.daystart.06
  Scenario: 시작이 정오에 가까워도 축은 24시간이고 이름은 하나도 가려지지 않는다
    Given 하루 시작 시각이 오전 11시이다
    When 하루 보기를 연다
    Then 시각 이름은 오전 11시부터 오전 10시까지 24개이고 어느 이름도 가려지지 않으며 끝에 오전 11시가 있다

  # canon: {"schema":1,"at":"2026-11-29T07:32:09Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:day-start
  @case:happy
  @flow:day-start.F4
  @app.daystart.07
  Scenario: 축 끝에서 더 내려도 다른 날이 이어 붙지 않고 다른 날은 주간 띠로 가서 그 날의 축이 열린다
    Given 오늘의 하루 보기가 열려 있다
    When 축 끝까지 내려 본다
    Then 시간 축은 하나뿐이고 끝의 줄 밑에 다른 날의 이름이나 일정이 없다

  # canon: {"schema":1,"at":"2026-11-29T07:32:25Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:day-start
  @case:failure
  @flow:day-start.F4
  @app.daystart.08
  Scenario: 주간 띠로 다른 날에 가도 그 날의 축은 그 날의 시작 시각에서 열리고 앞날의 일정이 이어 붙지 않는다
    Given 오늘의 하루 보기가 열려 있고 시작이 오전 6시이다
    When 주간 띠에서 다른 날을 누른다
    Then 그 날의 축도 오전 6시에서 시작하고 오늘의 일정은 이어 붙어 있지 않다

  # canon: {"schema":1,"at":"2026-11-29T07:32:38Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:day-start
  @case:happy
  @flow:day-start.F5
  @app.daystart.09
  Scenario: 하루 보기의 첫 위치는 오늘이면 지금의 한 시간 전이고 다른 날이면 첫 일정의 한 시간 전이며 축 안이다
    Given 시작이 오전 6시이고 오늘이거나 오전 9시의 일정이 있는 다른 날이다
    When 첫 위치를 정한다
    Then 오늘은 지금의 한 시간 전이고 다른 날은 첫 일정의 한 시간 전이며 새벽 1시여도 시작 시각보다 앞서지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:33:02Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:day-start
  @case:failure
  @flow:day-start.F5
  @app.daystart.10
  Scenario: 일정이 없는 날의 첫 위치는 오전 8시이고 시작이 오전 8시 이후면 시작 시각이다
    Given 일정이 없는 날이고 시작이 오전 6시이거나 오전 10시이다
    When 첫 위치를 정한다
    Then 오전 6시 시작에서는 오전 8시이고 오전 10시 시작에서는 오전 10시이며 축 밖으로 나가지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:33:12Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:day-start
  @case:happy
  @flow:day-start.F6
  @app.daystart.11
  Scenario: 새벽 1시에는 어제 저녁의 한 줄이 이어서 보이고 오후 6시 전에는 보이지 않는다
    Given 시작이 오전 6시이고 어제의 감정을 남기지 않았다
    When 새벽 1시에 하루 보기를 열고 오후 5시에도 연다
    Then 새벽 1시에는 어제 날짜의 하루에 저녁의 한 줄이 있고 오후 5시에는 없다

  # canon: {"schema":1,"at":"2026-11-29T07:33:25Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:day-start
  @case:failure
  @flow:day-start.F6
  @app.daystart.12
  Scenario: 어제의 감정을 이미 남겼으면 새벽에도 저녁의 한 줄이 보이지 않는다
    Given 어제의 감정을 남겼고 지금은 새벽 1시다
    When 하루 보기를 연다
    Then 저녁의 한 줄이 보이지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:33:35Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:day-start
  @case:happy
  @flow:day-start.F7
  @app.daystart.13
  Scenario: 시작이 오전 6시인 하루의 새벽 일정은 축 아래쪽에 서고 새로 적은 새벽 일정은 그 하루의 날짜로 남는다
    Given 시작이 오전 6시인 하루에 오전 4시의 일정이 있다
    When 그 하루를 열고 오전 1시의 자리에 새 일정을 적는다
    Then 오전 4시의 일정은 오후 11시 아래 축 끝 쪽에 서고 새 일정은 그 하루의 날짜와 오전 1시로 남는다

  # canon: {"schema":1,"at":"2026-11-29T07:33:51Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:day-start
  @case:failure
  @flow:day-start.F7
  @app.daystart.14
  Scenario: 자정을 사이에 둔 시간은 끌어도 적어도 이어지지 않고 자정의 이쪽이나 저쪽에 머문다
    Given 시작이 오전 6시인 하루이고 오전 12시를 사이에 둔 자리가 있다
    When 자정 전에 시작한 블록을 자정 너머로 끌거나 새 일정을 자정 직전에 넣는다
    Then 끝은 오후 11시 55분을 넘지 않고 자정 뒤의 블록은 자정 앞으로 넘어오지 않는다
