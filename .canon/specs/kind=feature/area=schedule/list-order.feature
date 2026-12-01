Feature: schedule list-order
  # canon: {"schema":1,"at":"2026-12-01T07:56:30Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-12-01T07:56:30Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-list-order.F4
  @schedule.list-order.01
  Scenario: 그날의 순서를 보내면 한 건으로 남아 다시 읽어도 같고 다음 날의 순서는 그대로다
    Given 그날 일 셋과 다음 날 일 둘이 있고 다음 날의 순서를 거꾸로 정했다
    When 그날의 셋째 줄을 첫째로 한 순서를 보낸다
    Then 순서가 한 건 schedule/ListReordered로 남아 그날의 순서를 읽으면 그 차례이고 다음 날의 순서는 그대로이며 같은 순서를 다시 보내면 아무것도 더 남지 않는다

  # canon: {"schema":1,"at":"2026-12-01T07:56:36Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F7
  @schedule.list-order.02
  Scenario: 줄을 빼거나 없는 줄을 적은 순서도 받고 빠진 줄과 나중에 적은 줄은 끝에 선다
    Given 언젠가에 할 일 둘이 있다
    When 하나만 적고 없는 줄 이름을 더한 순서를 보낸 뒤 우유 사기를 적는다
    Then 순서는 받아지고 목록을 세우면 적은 줄이 먼저, 빠진 줄과 우유 사기가 그 뒤에 적은 순서로 선다

  # canon: {"schema":1,"at":"2026-12-01T07:56:41Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F7
  @schedule.list-order.03
  Scenario: 같은 줄을 두 번 적거나 500줄이 넘는 순서는 거절되고 아무것도 남지 않는다
    Given 그날 일 하나가 있다
    When 같은 줄을 두 번 적은 순서와 501줄 순서와 목록이 아닌 이름의 순서를 보낸다
    Then 모두 400 INPUT_INVALID이고 error.field는 /order이며 순서는 하나도 남지 않는다

  # canon: {"schema":1,"at":"2026-12-01T07:56:47Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F7
  @schedule.list-order.04
  Scenario: 두 기기가 같은 목록의 순서를 바꾸면 나중에 올라간 순서가 남고 다른 목록의 순서는 그대로다
    Given 그날 일 셋과 일정에 묶인 할 일 둘이 있다
    When 두 기기가 그날의 순서를 차례로 보내고 한 기기가 앞서 보낸 언젠가 순서를 다시 보낸다
    Then 나중에 올라간 순서가 남고 묶인 할 일의 순서는 그대로이며 다시 보낸 쓰기는 처음 답을 받는다

  # canon: {"schema":1,"at":"2026-12-01T07:56:52Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-list-order.F8
  @schedule.list-order.05
  Scenario: 루틴 셋 가운데 둘만 적은 순서와 감정 하나만 적은 순서를 받고 빠진 것은 끝에 선다
    Given 루틴 셋과 감정 아홉이 있다
    When 루틴 둘과 없는 루틴을 적은 순서와 감정 하나만 적은 순서를 보낸다
    Then 둘 다 받아지고 빠진 루틴과 감정은 그 뒤에 있던 차례로 서며 같은 루틴을 두 번 적은 순서는 거절된다

  # canon: {"schema":1,"at":"2026-12-01T07:56:57Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F8
  @schedule.list-order.06
  Scenario: 읽기만 되는 열쇠로 순서를 바꾸면 거절되고 읽기는 된다
    Given 읽기만 되는 열쇠가 있다
    When 그 열쇠로 그날의 순서를 보낸다
    Then 403이고 순서는 남지 않으며 같은 열쇠로 순서 읽기는 된다

  # canon: {"schema":1,"at":"2026-12-01T07:57:02Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-list-order.F8
  @schedule.list-order.07
  Scenario: 내보내기에 목록의 순서가 들고 가져오면 같은 순서가 돌아온다
    Given 그날의 순서를 정한 계정이 있다
    When 내보내고 다른 계정으로 가져온다
    Then 내보낸 파일의 상태에 순서가 있고 가져온 계정의 그날 순서가 같다

  # canon: {"schema":1,"at":"2026-12-01T07:57:07Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-list-order.F4
  @schedule.list-order.08
  Scenario: 순서에 든 줄이 그 차례로 먼저 서고 나머지는 적은 순서로 뒤에 서며 없는 이름은 지나간다
    Given 적은 순서로 a b c d 줄이 있다
    When c와 없는 이름과 a를 적은 순서로 세운다
    Then c a b d로 서고 나중에 적은 줄은 끝에 서며 같은 이름 두 번은 order-repeats, 501줄은 order-too-long이다

  # canon: {"schema":1,"at":"2026-12-01T07:57:12Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F4
  @schedule.list-order.09
  Scenario: 일부만 보이는 곳에서 옮기면 보이지 않는 줄의 차례와 자리는 그대로다
    Given 시간표의 띠에는 시간 없는 일만 보이고 다가오는 날은 앞 셋만 보인다
    When 보이는 줄끼리 순서를 바꾼다
    Then 보이지 않는 시간 정한 일과 넷째 이후의 줄은 있던 자리와 차례에 남는다

  # canon: {"schema":1,"at":"2026-12-01T07:57:18Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-list-order.F4
  @schedule.list-order.10
  Scenario: 하루 목록의 셋째 줄을 손잡이로 첫째 자리에 놓으면 다시 열어도 첫째다
    Given 실제 Chrome 412px 화면에 하루가 목록으로 열려 있다
    When 셋째 줄의 손잡이를 손가락으로 끌어 첫째 줄 위에 놓고 앱을 다시 연다
    Then 그 줄이 첫째이고 다시 열어도 첫째다

  # canon: {"schema":1,"at":"2026-12-01T07:57:23Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-list-order.F5
  @schedule.list-order.11
  Scenario: Tab으로 첫 줄의 아래로에 가서 Enter를 누르면 한 칸 내려가고 포커스가 남는다
    Given 실제 Chrome 412px 화면에 하루가 목록으로 열려 있다
    When 첫 줄에서 Tab으로 아래로에 가서 Enter를 누른다
    Then 포커스가 첫 줄 제목을 붙인 아래로에 닿고 그 줄이 둘째가 된다

  # canon: {"schema":1,"at":"2026-12-01T07:57:28Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F4
  @schedule.list-order.12
  Scenario: 다가오는 날의 빨간 날에는 손잡이도 위로 아래로도 없고 이벤트와 일정에는 있다
    Given 빨간 날이 든 다가오는 날 묶음이 할 일 탭에 있다
    When 묶음의 줄을 읽는다
    Then 빨간 날에는 손잡이도 위로 아래로도 없고 이벤트와 일정 줄에는 모두 손잡이가 있다

  # canon: {"schema":1,"at":"2026-12-01T07:57:33Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-list-order.F6
  @schedule.list-order.13
  Scenario: 1280px 할 일 탭에서 언젠가 줄을 둘째 줄 위에 놓으면 순서만 바뀌고 시간 위에 놓으면 그날에 놓인다
    Given 실제 Chrome 1280px 할 일 탭에 언젠가 줄과 시간 단이 있다
    When 첫 줄을 둘째 줄 위에 놓고, 다시 첫 줄을 목록 밖 시간 위로 끌어 놓는다
    Then 처음엔 순서만 바뀌고, 목록 밖에서는 손가락 아래 뜬 줄이 보이며 놓으면 그 줄이 언젠가를 떠난다

  # canon: {"schema":1,"at":"2026-12-01T07:57:37Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F6
  @schedule.list-order.14
  Scenario: 놓을 수 없는 곳에 놓은 줄은 돌아가고 순서도 날짜도 바뀌지 않는다
    Given 실제 Chrome 1280px 할 일 탭이 열려 있다
    When 언젠가 첫 줄을 앱 머리 위로 끌어 놓는다
    Then 줄은 돌아가고 순서와 날짜가 그대로이며 뜬 줄이 남지 않는다

  # canon: {"schema":1,"at":"2026-12-01T07:57:42Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F6
  @schedule.list-order.15
  Scenario: 384px 할 일 탭의 언젠가 줄에도 손잡이가 있고 끌면 순서가 바뀐다
    Given 실제 Chrome 384px 할 일 탭이 열려 있다
    When 언젠가 첫 줄의 손잡이를 끌어 둘째 줄 위에 놓는다
    Then 손잡이가 있고 순서가 바뀐다

  # canon: {"schema":1,"at":"2026-12-01T07:57:47Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F7
  @schedule.list-order.16
  Scenario: 연결 없이 바꾼 순서는 바로 보이고 서버가 거절하면 서버의 순서로 돌아간다
    Given 기기에 올리지 못한 순서 쓰기가 있다
    When 목록을 그리고 기기가 쓰기를 지키지 못했다고 답한다
    Then 마지막에 기다리는 그날의 순서가 그려지고 같은 이름 두 번인 순서는 그려지지 않으며 지키지 못한 쓰기는 줄을 원래 순서로 돌린다

  # canon: {"schema":1,"at":"2026-12-01T07:57:52Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-list-order.F8
  @schedule.list-order.17
  Scenario: CLI와 MCP에 목록 순서를 읽고 바꾸는 명령이 있다
    Given 쓰기 열쇠로 MCP에 이어져 있다
    When schedule 도구로 그날의 순서를 바꾸고 읽은 뒤 같은 이름 두 번을 보낸다
    Then 바꾼 순서가 읽히고 같은 이름 두 번은 INPUT_INVALID이며 CLI 명세에 list-order list와 list-order reorder가 있다

  # canon: {"schema":1,"at":"2026-12-01T08:14:50Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F5
  @schedule.list-order.18
  Scenario: 첫 줄에는 위로, 끝 줄에는 아래로가 없고 빨간 날에는 단추가 없으며 그 위 줄의 아래로는 빨간 날 너머 줄과 자리를 바꾼다
    Given 이벤트 둘 사이에 빨간 날이 든 목록이 있다
    When 줄마다 Tab이 닿는 단추를 읽고 첫 이벤트의 아래로를 누른다
    Then 첫 줄에 위로가 없고 끝 줄에 아래로가 없으며 빨간 날에는 손잡이도 단추도 없고 첫 이벤트와 둘째 이벤트가 자리를 바꾸고 빨간 날은 제자리다

  # canon: {"schema":1,"at":"2026-12-01T08:34:08Z","actor":{"agent_id":"ListOrder2","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F6
  @schedule.list-order.19
  Scenario: 줄을 끄는 동안 읽기가 들어와도 목록 밖이나 제자리에 놓으면 순서 쓰기가 나가지 않고 목록 안에서 옮기면 한 번 나간다
    Given 줄을 목록 밖에 놓을 수 있는 목록이 실제 Chrome에 열려 있다
    When 줄을 끄는 동안 읽기가 들어와 목록에 줄이 하나 더해지고, 줄을 목록 밖에 놓거나 제자리에 놓거나 다음 줄 아래에 놓는다
    Then 밖에 놓으면 그 놓기만 일어나고 순서 쓰기는 없으며 제자리에 놓아도 없고 다음 줄 아래에 놓으면 읽기로 더해진 줄까지 든 순서가 한 번 나간다

  # canon: {"schema":1,"at":"2026-12-01T10:09:28Z","actor":{"agent_id":"ListOrder2","role":"implementer","session_id":"order-review"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F5
  @schedule.list-order.20
  Scenario: 다가오는 날에 이벤트 하나와 빨간 날 하나만 있어도 이벤트에 아래로가 있고 누르면 빨간 날 뒤로 간다
    Given 다가오는 날 목록에 끌 수 있는 이벤트 하나와 빨간 날 하나만 이벤트, 빨간 날 순서로 있다
    When 이벤트의 아래로를 누르고 이어서 위로를 누른다
    Then 처음에는 이벤트에 아래로만 있고 빨간 날에는 단추가 없으며 아래로를 누르면 빨간 날이 첫째가 되고 위로를 누르면 처음 순서로 돌아온다

  # canon: {"schema":1,"at":"2026-12-01T10:09:37Z","actor":{"agent_id":"ListOrder2","role":"implementer","session_id":"order-review"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-list-order.F5
  @schedule.list-order.21
  Scenario: 위로·아래로로 옮기면 그 줄의 새 자리를 몇 개 중 몇 번째로 읽어 주고 그 줄이 화면 안에 선다
    Given 줄 넷이 있는 목록이 열려 있고 읽어 주는 자리는 비어 있다
    When 둘째 줄의 아래로를 누른다
    Then 읽어 주는 자리가 그 줄 이름과 4개 중 3번째를 말하고 그 줄이 화면 안으로 스크롤된다

  # canon: {"schema":1,"at":"2026-12-01T10:09:42Z","actor":{"agent_id":"ListOrder2","role":"implementer","session_id":"order-review"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F6
  @schedule.list-order.22
  Scenario: 넓은 화면에서 언젠가 줄을 하루 목록 위로 들면 끝에 놓기 점선 자리가, 작은 달력의 날 위로 들면 그 칸에 점선 윤곽이 서고 들린 카드는 그 자리를 가리지 않는다
    Given 1440px 하루 목록 보기와 1280px 할 일 탭이 실제 Chrome에 열려 있다
    When 언젠가 줄을 손잡이로 들어 하루 목록 위에 머물고, 할 일 탭에서는 작은 달력의 날 위에 머문다
    Then 하루 목록 끝에 끝에 놓기 점선 자리가 서고 들린 카드는 손가락 위에 있으며, 달력에서는 그 날 칸에 점선 윤곽이 서고 들린 카드는 그 칸 위쪽 바깥에 선다

  # canon: {"schema":1,"at":"2026-12-01T10:09:49Z","actor":{"agent_id":"ListOrder2","role":"implementer","session_id":"order-review"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F6
  @schedule.list-order.23
  Scenario: 하루 목록에 놓은 언젠가 줄은 목록 끝에 서고 그 줄까지 스크롤되어 표시되며 토스트가 가리지 않는다
    Given 1440px 하루 목록 보기가 실제 Chrome에 열려 있다
    When 언젠가 줄을 손잡이로 들어 하루 목록 위에서 놓는다
    Then 그 줄이 목록 끝에 서고 하루가 그 줄까지 스크롤되어 줄이 표시되며 토스트는 그 줄을 덮지 않고 끝에 놓기 자리는 사라진다

  # canon: {"schema":1,"at":"2026-12-01T10:09:55Z","actor":{"agent_id":"ListOrder2","role":"implementer","session_id":"order-review"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F4
  @schedule.list-order.24
  Scenario: 마우스로 언젠가 줄의 손잡이를 잡아 하루 위로 끄는 동안과 놓은 뒤에 페이지 글자가 선택되지 않는다
    Given 1440px 하루 목록 보기와 오른쪽 언젠가 단이 실제 Chrome에 열려 있다
    When 언젠가 줄의 손잡이를 마우스로 잡아 하루 위를 지나 끌다가 앱 머리 위에서 놓는다
    Then 끄는 동안과 놓은 뒤 모두 선택된 글자가 없고 페이지의 글자 선택 막음은 풀린다

  # canon: {"schema":1,"at":"2026-12-01T10:10:01Z","actor":{"agent_id":"ListOrder2","role":"implementer","session_id":"order-review"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F4
  @schedule.list-order.25
  Scenario: 시간표 위에 붙는 접힌 줄은 남은 일을 그날의 순서로 잇는다
    Given 390px 하루 시간표 보기에 아직 하지 않은 시간 없는 일 둘이 적은 순서로 있다
    When 뒤의 일을 위로로 앞의 일 위에 올리고 시간표를 스크롤해 접힌 줄을 띄운다
    Then 접힌 줄이 두 일을 바꾼 순서로 잇는다

  # canon: {"schema":1,"at":"2026-12-01T10:10:07Z","actor":{"agent_id":"ListOrder2","role":"implementer","session_id":"order-review"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F4
  @schedule.list-order.26
  Scenario: 390px에서 저녁 물음 카드가 떠 있으면 목록 끝 줄과 적는 줄을 카드 위로 스크롤해 꺼낼 수 있다
    Given 오늘 저녁 일곱 시 반이고 감정을 남기지 않은 오늘의 하루 목록이 390px로 열려 저녁 물음 카드가 떠 있다
    When 하루를 끝까지 스크롤한다
    Then 일정 추가 줄의 아래 끝이 물음 카드의 위 끝보다 위에 있다

  # canon: {"schema":1,"at":"2026-12-01T10:10:13Z","actor":{"agent_id":"ListOrder2","role":"implementer","session_id":"order-review"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F6
  @schedule.list-order.27
  Scenario: 날짜에 놓기의 작은 달력 아래 끝에 날 없이 다음 달 이름만 걸리지 않는다
    Given 1280px 할 일 탭의 날짜에 놓기 단에 작은 달력이 열려 있다
    When 달력 창을 본다
    Then 창 안에 보이는 다음 달 이름 아래에는 그 달 첫 주가 절반 넘게 보이거나 이름이 창 밖에 있다

  # canon: {"schema":1,"at":"2026-12-01T10:40:29Z","actor":{"agent_id":"ListOrder2","role":"implementer","session_id":"order-review"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F4
  @schedule.list-order.28
  Scenario: 28줄인 하루에서 줄을 들고 아래 끝이나 위 끝에 머물면 하루가 따라 스크롤되고 놓은 줄은 그 끝 자리에 화면 안에 선다
    Given 384px 하루 목록 보기에 줄이 28개 넘게 있고 맨 위가 보인다
    When 첫 줄을 손잡이로 들어 하루의 아래 끝에 떨며 머물다 놓고, 이어서 끝 줄을 들어 위 끝에 머물다 놓는다
    Then 하루가 끝까지 스크롤되고 놓은 줄은 끝에서 세 번째 안에 화면 안에 서며, 위 끝에서는 하루가 맨 위까지 스크롤되고 놓은 줄은 처음 세 줄 안에 선다

  # canon: {"schema":1,"at":"2026-12-01T10:40:35Z","actor":{"agent_id":"ListOrder2","role":"implementer","session_id":"order-review"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F4
  @schedule.list-order.29
  Scenario: 줄이 하나뿐인 목록에는 손잡이도 위로·아래로도 없고 목록 밖으로 나를 수 있는 줄에는 손잡이가 있다
    Given 줄이 하나뿐인 목록과, 줄이 하나뿐이지만 목록 밖으로 나를 수 있는 목록이 있다
    When 두 목록을 본다
    Then 앞 목록의 줄에는 손잡이도 위로·아래로도 없고 뒤 목록의 줄에는 손잡이가 있다
