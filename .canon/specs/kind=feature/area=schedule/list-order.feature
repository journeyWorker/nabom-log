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
  Scenario: 첫 줄에는 위로, 끝 줄에는 아래로가 없고 빨간 날에는 단추가 없으며 그 위 줄의 아래로는 한 칸 옮겨 빨간 날이 자리를 내준다
    Given 이벤트 둘 사이에 빨간 날이 든 목록이 있다
    When 줄마다 Tab이 닿는 단추를 읽고 첫 이벤트의 아래로를 누르고, 위로를 누르고, 아래로를 두 번 누른다
    Then 첫 줄에 위로가 없고 끝 줄에 아래로가 없으며 빨간 날에는 손잡이도 단추도 없고, 아래로 한 번에 첫 이벤트가 빨간 날 아래로 한 칸 가고 위로를 누르면 처음 자리로 돌아오며, 아래로 두 번이면 끝으로 간다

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
  Scenario: 34줄인 하루에서 줄을 들고 아래 끝이나 위 끝에 손가락을 멈춰 두면 하루가 따라 스크롤되고 놓기 직전 보이던 자리에 그대로 화면 안에 선다
    Given 384px 하루 목록 보기에 줄이 34개 있고 맨 위가 보인다
    When 첫 줄을 손잡이로 들어 하루의 아래 끝에 손가락을 움직이지 않고 하루가 끝까지 스크롤될 때까지 두었다 놓고, 이어서 끝에서 둘째 줄을 들어 위 끝에 같은 식으로 두었다 놓고, 다시 첫 줄을 들어 아래 끝에 2초 두었다가 하루의 가운데로 옮겨 3초 가만히 두었다 놓는다
    Then 놓기 직전 다른 줄들이 비켜 준 자리가 마지막 자리이고 놓은 줄은 바로 그 자리, 보이던 높이에 화면 안에 서며, 위 끝에서는 그 자리가 첫 자리이고 놓은 줄도 첫 자리에 화면 안에 서고, 가운데로 돌아와 놓은 줄은 놓기 직전 보이던 자리와 같은 자리, 하루의 가운데에 선다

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

  # canon: {"schema":1,"at":"2026-12-01T11:30:32Z","actor":{"agent_id":"EdgeDrop","role":"implementer","session_id":"ses_374a36e68f46cc8a282aa6b0"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F4
  @schedule.list-order.30
  Scenario: 줄을 든 손가락이 멈춰 있는 동안 목록이 스크롤되면 비켜 준 자리가 따라가고 놓으면 보이던 그 자리에 선다
    Given 384px 하루 목록 보기에 줄이 34개 있고, 할 일 탭의 언젠가에 줄이 서른 개 넘게 있다
    When 하루의 셋째 줄을 손잡이로 든 손가락을 움직이지 않는 동안 하루를 휠처럼 240px 스크롤하고 놓으며, 할 일 탭에서는 첫 언젠가 줄을 든 손가락을 화면 아래 끝에 멈춰 페이지가 끝까지 스크롤될 때까지 두었다 놓는다
    Then 하루에서는 다른 줄들이 비켜 준 자리가 스크롤만큼 아래로 따라가 있고 놓은 줄은 바로 그 자리, 보이던 높이에 서며, 할 일 탭에서도 놓기 직전 비켜 준 자리와 놓은 자리가 같고 줄은 화면 안에 선다

  # canon: {"schema":1,"at":"2026-12-01T11:53:34Z","actor":{"agent_id":"EdgeDrop","role":"implementer","session_id":"ses_374a36e68f46cc8a282aa6b0"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F1
  @schedule.list-order.31
  Scenario: 하루를 처음 열 때와 주간 띠·스와이프로 다른 날을 열 때 읽기가 가져온 줄 때문에 일정 추가가 미끄러지지 않는다
    Given 384px 하루 목록 보기를 처음 연다
    When 하루가 그려진 뒤 주간 띠에서 내일을 누르고, 이어서 그다음 날을 누르고, 주간 띠를 밀어 다음 주로 간다
    Then 하루가 보이는 첫 프레임부터 일정 추가는 제자리에 있고, 다른 날이 열릴 때마다 줄 수가 달라도 일정 추가는 미끄러지는 움직임 없이 새 자리에 선다

  # canon: {"schema":1,"at":"2026-12-01T11:53:42Z","actor":{"agent_id":"EdgeDrop","role":"implementer","session_id":"ses_374a36e68f46cc8a282aa6b0"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-list-order.F2
  @schedule.list-order.32
  Scenario: 사람이 줄을 적거나 되돌리거나 옮기면 일정 추가와 줄이 이어서 움직여 자리를 내준다
    Given 384px 하루 목록 보기와 1440px 하루 목록 보기가 열려 있다
    When 384px에서 줄을 적고 Enter를 누르고 첫 줄의 아래로를 누르며, 1440px에서 언젠가 줄을 눌러 끝에 놓기로 놓은 뒤 토스트의 되돌리기를 누른다
    Then 적은 줄만큼 일정 추가가 200ms 안팎으로 내려가고 옮긴 줄은 제자리까지 미끄러지며, 되돌리면 일정 추가가 이어서 올라와 자리를 돌려받는다

  # canon: {"schema":1,"at":"2026-12-01T12:10:30Z","actor":{"agent_id":"EdgeDrop","role":"implementer","session_id":"ses_374a36e68f46cc8a282aa6b0"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F1
  @schedule.list-order.33
  Scenario: 순서 읽기가 늦을 때 하루를 열거나 주간 띠·스와이프로 다른 날을 열면 줄은 그날의 순서로 한 번만 서고 전날 줄이 남지 않는다
    Given 384px 하루 목록 보기에서 목록 순서 읽기가 1.5초 늦게 오고, 내일과 이틀 뒤와 다음 주의 같은 요일에 적은 순서와 다른 순서가 저장돼 있다
    When 주간 띠에서 내일을 누르고, 이어서 이틀 뒤를 누르고, 주간 띠를 밀어 다음 주로 간다
    Then 날마다 줄은 저장된 순서로 한 번만 서고 적은 순서로 먼저 섰다가 다시 서지 않으며, 전날 줄은 누른 뒤 100ms 안에 사라진다

  # canon: {"schema":1,"at":"2026-12-01T12:17:51Z","actor":{"agent_id":"EdgeDrop","role":"implementer","session_id":"ses_374a36e68f46cc8a282aa6b0"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F5
  @schedule.list-order.34
  Scenario: 접힌 다가오는 날 카드의 셋째 줄에도 아래로가 있고 누르면 넷째 줄과 자리를 바꿔 카드에 들어온 줄의 아래로에 포커스가 남는다
    Given 412px 할 일 탭의 다가오는 날 카드가 넷 이상인 목록의 앞 세 줄을 보인다
    When 셋째 줄의 아래로에서 Enter를 누른다
    Then 셋째 줄은 넷째 자리로 가고 넷째였던 줄이 카드의 셋째로 들어오며, 포커스는 그 줄의 아래로에 있고, 읽어 주는 말은 전체 수 중 4번째이며, 카드 아래 줄은 한 프레임도 밀리지 않는다

  # canon: {"schema":1,"at":"2026-12-01T12:47:42Z","actor":{"agent_id":"EdgeDrop","role":"implementer","session_id":"ses_374a36e68f46cc8a282aa6b0"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F6
  @schedule.list-order.35
  Scenario: 하루 목록의 끝에 놓기 자리는 높이를 200ms 동안 내주며 오가고, 접힌 띠에서는 N개 더 아래에 서서 놓으면 띠가 펼쳐지며, 든 할 일로는 눌러 놓을 수 있고, 화면보다 긴 목록에서도 보인다
    Given 넓은 화면의 하루 화면에서 언젠가 줄을 들거나 날짜에 놓기로 할 일을 들었다
    When 줄을 하루 목록이나 접힌 띠 위로 가져가거나, 든 채로 끝에 놓기를 누르거나 Enter를 누르거나, 화면보다 긴 목록에서 그렇게 한다
    Then 끝에 놓기 점선 자리가 커지며 서고 아래 줄은 한 번에 밀리지 않으며, 접힌 띠에서는 N개 더 아래에 서고 놓으면 띠가 펼쳐져 놓은 줄이 끝에 보이고, 든 할 일은 그 자리를 눌러 끝에 놓이며, 긴 목록에서도 그 자리가 화면 안에 있다

  # canon: {"schema":1,"at":"2026-12-01T12:48:01Z","actor":{"agent_id":"EdgeDrop","role":"implementer","session_id":"ses_374a36e68f46cc8a282aa6b0"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F6
  @schedule.list-order.36
  Scenario: 하루에 놓은 줄은 잠시 밝혀지고, 움직임 줄이기에서는 서서히 바래지 않고 바로 밝혀졌다가 바로 돌아간다
    Given 넓은 화면의 하루 화면에서 언젠가 줄을 하루에 놓는다
    When 움직임 줄이기가 꺼져 있거나 켜져 있다
    Then 꺼져 있으면 놓인 줄이 밝혀졌다가 서서히 돌아가고, 켜져 있으면 바래는 움직임 없이 바로 밝혀졌다가 정해진 시간 뒤 바로 돌아간다

  # canon: {"schema":1,"at":"2026-12-01T15:34:09Z","actor":{"agent_id":"SheetBack2","role":"implementer","session_id":"review-7"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F7
  @schedule.list-order.37
  Scenario: 기기 시계가 한 시간 뒤로 간 뒤 언젠가의 할 일을 오후 2시에 놓아도 놓은 줄이 그날에 남는다
    Given 390px에서 언젠가의 할 일을 놓기 화면에 들고 화면의 읽기가 끝났다
    When 기기 시계를 한 시간 뒤로 돌린 뒤 오후 2시 자리를 누른다
    Then 서버는 그날 오후 2시에 놓았고 놓은 줄이 그날에 한 번 서 있으며 사라지지 않는다

  # canon: {"schema":1,"at":"2026-12-01T15:34:17Z","actor":{"agent_id":"SheetBack2","role":"implementer","session_id":"review-7"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F2
  @schedule.list-order.38
  Scenario: 입력 칸에 포커스가 있을 때 창 높이는 그대로이고 보이는 영역만 낮아지는 iPhone의 키보드도 올라온 것으로 알고 내려가면 내려간 것으로 알며 안드로이드처럼 창이 낮아지는 키보드도 같고 확대는 키보드가 아니다
    Given 390×844 창에서 글을 적는 칸에 포커스가 있다
    When 보이는 영역만 300px 낮아졌다가 돌아오고, 두 배로 확대되고, 창 자체가 300px 낮아졌다가 돌아온다
    Then 보이는 영역이나 창이 낮아진 동안만 키보드가 올라온 것이고 확대는 키보드가 아니다

  # canon: {"schema":1,"at":"2026-12-01T15:34:22Z","actor":{"agent_id":"SheetBack2","role":"implementer","session_id":"review-7"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F6
  @schedule.list-order.39
  Scenario: 넓은 화면에서 언젠가 줄을 눌러 손에 든 뒤 Esc를 누르면 그만두기처럼 놓기를 그만둔다
    Given 1440px 하루 옆의 언젠가 줄을 눌러 손에 들었고 놓기 줄이 보인다
    When Esc를 누른다
    Then 줄은 손에서 놓이고 놓기 줄이 닫힌다

  # canon: {"schema":1,"at":"2026-12-01T17:51:01Z","actor":{"agent_id":"Fix021","role":"implementer","session_id":"review-021"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F7
  @schedule.list-order.40
  Scenario: 기기 시계가 한 시간 뒤로 간 동안 오후 2시에 놓은 할 일을 되돌리면 언젠가로 돌아간 그대로 보이고 읽기를 거듭하지 않는다
    Given 390px에서 언젠가의 할 일을 놓기 화면에 들고 화면의 읽기가 끝났다
    When 기기 시계를 한 시간 뒤로 돌린 뒤 오후 2시 자리를 누르고, 놓은 뒤 알림의 되돌리기를 누른다
    Then 서버와 화면 모두 그 할 일이 언젠가에 있고 그날의 시간에는 서 있지 않으며, 앱을 다시 보여도 무엇도 다시 읽지 않는다

  # canon: {"schema":1,"at":"2026-12-01T17:51:17Z","actor":{"agent_id":"Fix021","role":"implementer","session_id":"review-021"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F6
  @schedule.list-order.41
  Scenario: 화면보다 긴 하루에 저녁 질문이 떠 있을 때 할 일을 들면 목록 끝에 놓기 자리가 저녁 질문 위에 보이고 눌린다
    Given 1440px의 낮은 창에서 저녁 질문이 하루의 아래에 떠 있고 하루 목록이 보이는 곳보다 길며 맨 위가 보인다
    When 언젠가 줄을 눌러 든다
    Then 목록 끝에 놓기 자리가 보이는 곳의 아래에 서되 저녁 질문 위에 서고, 그 가운데를 누르면 그 자리가 눌린다

  # canon: {"schema":1,"at":"2026-12-01T21:18:47Z","actor":{"agent_id":"FixQAFinal","role":"implementer","session_id":"qa-final"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F7
  @schedule.list-order.42
  Scenario: 기기 시계가 한 시간 늦은 동안 언젠가의 할 일을 버린 뒤 앱을 다시 열면 언젠가에 없고 연결 없이 열어도 같다
    Given 390px에서 언젠가의 할 일을 보았고 기기에 그 읽기가 남은 뒤 앱을 다시 열었다
    When 기기 시계를 한 시간 뒤로 돌린 뒤 그 할 일을 버리고, 앱을 연결된 채 다시 열고, 연결 없이 한 번 더 연다
    Then 서버에 그 할 일이 없고 두 번 모두 언젠가에 그 할 일이 보이지 않는다

  # canon: {"schema":1,"at":"2026-12-01T21:18:54Z","actor":{"agent_id":"FixQAFinal","role":"implementer","session_id":"qa-final"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F7
  @schedule.list-order.43
  Scenario: 기기 시계가 늦은 채 다시 연 앱은 기기에 남은 읽기를 서버에 다시 물어 그사이 서버에서 바뀐 것이 보인다
    Given 390px에서 언젠가의 할 일을 보았고 기기에 그 읽기가 남은 뒤 앱을 다시 열었다
    When 기기 시계를 한 시간 뒤로 돌리고, 그사이 다른 기기에서 그 할 일이 버려진 뒤 앱을 다시 연다
    Then 앱은 기기에 남은 읽기를 서버에 다시 물어 언젠가에 그 할 일이 보이지 않는다

  # canon: {"schema":1,"at":"2026-12-01T21:29:53Z","actor":{"agent_id":"FixQAFinal","role":"implementer","session_id":"qa-final"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F2
  @schedule.list-order.45
  Scenario: 낮은 폰(411×683)에서 키보드가 올라오면 주 머리와 주 띠가 200ms에 접혀 적는 줄이 목록 안에 다 보이고 키보드가 내려가면 돌아온다
    Given 411×683에서 하루 목록 끝의 일정 추가 줄을 눌러 키보드가 올라와 창이 340px이다
    When 키보드가 올라온 채 잠시 지난다
    Then 목록 영역은 적는 줄 높이의 두 배 이상이고 적는 줄은 목록 안에 다 보인다

  # canon: {"schema":1,"at":"2026-12-01T21:30:42Z","actor":{"agent_id":"FixQAFinal","role":"implementer","session_id":"qa-final"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F2
  @schedule.list-order.46
  Scenario: 키보드가 내려가 저녁 질문이 목록 위로 돌아와도 포커스가 있는 적는 줄은 목록 안에 보인다
    Given 411×866에서 저녁 질문이 목록 위에 서 있고 적는 줄에 포커스가 있어 키보드가 올라와 있다
    When 키보드가 내려간다
    Then 저녁 질문이 목록 위로 돌아오고 포커스가 있는 적는 줄은 목록 영역 안에 다 보인다

  # canon: {"schema":1,"at":"2026-12-01T21:31:17Z","actor":{"agent_id":"FixQAFinal","role":"implementer","session_id":"qa-final"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-list-order.F2
  @schedule.list-order.47
  Scenario: 긴 하루 끝에 줄을 더하면 적는 줄을 보이게 하는 스크롤이 한 번에 뛰지 않고 부드럽게 이어진다
    Given 859×898에서 화면보다 긴 하루의 끝 적는 줄에 제목을 쳤다
    When Enter로 줄을 더한다
    Then 목록은 한 번에 한 줄 높이로 뛰지 않고 여러 걸음으로 스크롤하며 적는 줄은 목록 안에 보인다

  # canon: {"schema":1,"at":"2026-12-01T21:31:40Z","actor":{"agent_id":"FixQAFinal","role":"implementer","session_id":"qa-final"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F6
  @schedule.list-order.48
  Scenario: 좁은 열(347px)에서 할 일을 든 안내 줄은 제목이 줄어들고 놓는 법과 그만두기는 다 보인다
    Given 859×898 폴드 폭의 347px 하루 열에서 언젠가 줄을 들었다
    When 안내 줄이 선다
    Then 놓을 날짜나 자리를 눌러 주세요는 잘리지 않고 그만두기 앞에 서며 제목만 줄임표로 줄어든다

  # canon: {"schema":1,"at":"2026-12-01T21:31:59Z","actor":{"agent_id":"FixQAFinal","role":"implementer","session_id":"qa-final"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F6
  @schedule.list-order.49
  Scenario: 1280×744 태블릿의 목록 보기에서 할 일을 들어도 화면은 창 높이를 넘지 않고 안내 줄이 창 안에 있다
    Given 1280×744 하루 탭 목록 보기에 줄이 창보다 많고 저녁 질문이 떠 있다
    When 언젠가 줄을 든다
    Then 문서 높이는 창 높이를 넘지 않고 안내 줄은 창 안에 있다

  # canon: {"schema":1,"at":"2026-12-01T21:32:42Z","actor":{"agent_id":"FixQAFinal","role":"implementer","session_id":"qa-final"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F1
  @schedule.list-order.50
  Scenario: 읽기가 늦게 닿는 날짜를 열면 보이는 첫 프레임부터 일정 추가 줄이 마지막 자리에 서 있다
    Given 날짜의 읽기가 1.5초 늦게 닿는다
    When 그 날짜를 연다
    Then 하루가 보이는 첫 프레임부터 일정 추가 줄은 마지막 자리에서 1px 안에 있다

  # canon: {"schema":1,"at":"2026-12-01T21:47:22Z","actor":{"agent_id":"FixQAFinal","role":"implementer","session_id":"qa-final"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F1
  @schedule.list-order.44
  Scenario: 이 기기에 저장된 읽기가 없이 하루를 처음 열 때 순서 읽기가 계획 읽기보다 늦게 와도 줄은 저장된 순서의 자리에서 처음 보이고 그 뒤로 미끄러지지 않는다
    Given 384px 하루 목록 보기를 이 기기에 저장된 읽기가 하나도 없이 열고, 그날 줄의 저장된 순서가 적은 순서와 다르며 순서 읽기가 계획 읽기보다 1.5초 늦게 온다
    When 계획 읽기가 먼저 오고 이어서 순서 읽기가 와서 하루가 처음 보인다
    Then 하루가 처음 보이는 프레임에 줄은 저장된 순서의 자리에 서 있고, 그 프레임부터 어느 줄도 적은 순서의 자리에서 저장된 자리로 미끄러지지 않는다

  # canon: {"schema":1,"at":"2026-12-02T00:18:05Z","actor":{"agent_id":"DesignP2","role":"implementer","session_id":"design-p2"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F6
  @schedule.list-order.51
  Scenario: 놓기 모드에 든 동안 떠 있던 토스트는 안내 줄 위에 서서 안내와 그만두기를 가리지 않는다
    Given 1440px 하루 목록에서 언젠가 줄 하나를 주간 띠의 목요일에 놓아 '12/3 목에 놓았어요' 토스트가 떠 있다
    When 토스트가 떠 있는 동안 다음 언젠가 줄을 눌러 든다
    Then 토스트는 아래 안내 줄의 위 가장자리 위에 서고 그만두기의 가운데에는 그만두기가 있다

  # canon: {"schema":1,"at":"2026-12-02T00:18:11Z","actor":{"agent_id":"DesignP2","role":"implementer","session_id":"design-p2"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F6
  @schedule.list-order.52
  Scenario: 넓은 화면 할 일 탭의 날짜에 놓기 칸은 Esc로 닫혀 그 칸의 ×와 같고 포커스는 그 줄의 날짜에 놓기로 돌아온다
    Given 1440px 할 일 탭에서 언젠가 줄의 날짜에 놓기를 눌러 오른쪽에 날짜에 놓기 칸이 열렸다
    When Esc를 누른다
    Then 칸이 ×를 누른 것처럼 닫혀 주소가 /someday로 돌아가고 포커스는 그 줄의 날짜에 놓기에 있다

  # canon: {"schema":1,"at":"2026-12-02T00:18:16Z","actor":{"agent_id":"DesignP2","role":"implementer","session_id":"design-p2"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F6
  @schedule.list-order.53
  Scenario: 마우스로 끄는 중 Esc를 누르면 끌기가 끝나 줄이 제자리로 가고 손을 떼도 아무것도 놓이지 않는다
    Given 1280px 할 일 탭에서 언젠가 줄을 손잡이로 마우스로 끌어 오른쪽 시간 칸 위에 놓을 자리 윤곽이 섰다
    When Esc를 누른 뒤 그 자리에서 손을 뗀다
    Then 윤곽과 손에 든 줄이 사라지고 줄은 목록의 제자리에 있으며 손을 떼도 놓았다는 말이 없고 언젠가의 순서와 주소가 그대로다

  # canon: {"schema":1,"at":"2026-12-02T00:18:22Z","actor":{"agent_id":"DesignP2","role":"implementer","session_id":"design-p2"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F6
  @schedule.list-order.54
  Scenario: 하루 옆 언젠가 줄은 할 일 탭의 줄처럼 끝의 날짜에 놓기 알약으로 들고 제목은 그 할 일을 연다
    Given 1440px 하루 오른쪽 언젠가 단에 '옷장 정리'가 있다
    When 그 줄 끝의 날짜에 놓기 알약을 누르고 Esc로 그만둔 뒤 제목을 누른다
    Then 알약의 글자는 할 일 탭의 줄처럼 '날짜에 놓기'이고 누르면 그 줄을 들며, 제목은 그 할 일의 페이지(/someday/할 일)를 연다

  # canon: {"schema":1,"at":"2026-12-02T00:18:27Z","actor":{"agent_id":"DesignP2","role":"implementer","session_id":"design-p2"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F1
  @schedule.list-order.55
  Scenario: 저녁 물음이 선 동안 돌아보기는 물음의 것 하나이고 ×로 닫으면 머리의 돌아보기가 다시 선다
    Given 오늘 저녁 7시에 감정을 남기지 않아 저녁 물음이 날짜 줄 아래에 섰다
    When 하루를 보고 물음의 ×를 누른다
    Then 물음이 선 동안 돌아보기 단추는 물음의 것 하나이고 머리의 돌아보기는 자리만 두며, ×로 닫은 뒤에는 머리의 돌아보기가 그 자리에 다시 선다

  # canon: {"schema":1,"at":"2026-12-02T00:18:32Z","actor":{"agent_id":"DesignP2","role":"implementer","session_id":"design-p2"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F6
  @schedule.list-order.56
  Scenario: 목록 끝이 보이는 곳 가까이 있을 때 들면 끝에 놓기가 마지막 줄 다음에 서고 둘 다 보인다
    Given 1440×640 하루 목록을 마지막 줄의 아래 끝이 보이는 곳의 아래 끝보다 80px 위에 오도록 스크롤했다
    When 오른쪽 언젠가 줄의 날짜에 놓기를 눌러 든다
    Then 끝에 놓기는 마지막 줄의 아래 끝 다음에 서서 그 줄을 덮지 않고 마지막 줄과 끝에 놓기가 모두 보이는 곳 안에 있다

  # canon: {"schema":1,"at":"2026-12-02T02:12:18Z","actor":{"agent_id":"EscFix","role":"implementer","session_id":"review-024"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F6
  @flow:sheet-back.F3
  @schedule.list-order.57
  Scenario: 손에 든 할 일이 있는 채로 줄을 끌다가 Esc를 누르면 한 번에 하나씩만 거둔다: 끌던 줄이 먼저 돌아가고, 든 할 일을 놓고, 옆 페이지가 닫힌다
    Given 1440px 하루에서 일정의 페이지가 오른쪽에 열려 있고 그 페이지의 할 일 하나를 날짜에 놓기로 손에 들었다
    When 같은 페이지의 다른 할 일 줄을 손잡이로 끌어 든 채로 Esc를 세 번 누른다
    Then 첫 Esc는 끌던 줄만 제자리로 돌려 보내고(아무것도 쓰지 않고 든 할 일은 그대로), 둘째 Esc는 든 할 일을 놓고, 셋째 Esc가 일정 페이지를 닫는다

  # canon: {"schema":1,"at":"2026-12-02T02:12:24Z","actor":{"agent_id":"EscFix","role":"implementer","session_id":"review-024"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F6
  @flow:sheet-back.F3
  @schedule.list-order.58
  Scenario: 시트가 열려 있으면 포커스가 시트 밖(본문)에 있어도 Esc는 시트의 것이고 손에 든 할 일은 그대로다
    Given 1440px 하루에서 언젠가 줄 하나를 눌러 손에 들었고 일정 하나의 페이지를 열어 시간 맞추기 시트를 열었다
    When 포커스가 시트 밖(본문)에 있는 채로 Esc를 누른다
    Then 시트만 닫히고 손에 든 할 일과 일정 페이지는 그대로이며, 시트가 닫힌 뒤의 Esc는 손에 든 할 일을 놓는다

  # canon: {"schema":1,"at":"2026-12-02T02:20:29Z","actor":{"agent_id":"Fix024","role":"implementer","session_id":"review-024"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F7
  @schedule.list-order.61
  Scenario: 읽기만 하는 두 창 중 한 창이 다른 기기의 쓰기 뒤에 다시 읽어 남긴 날은 그 전에 읽은 창이 나중에 저장해도 덮이지 않고 연결 없이 연 앱에 그 쓰기가 보인다
    Given 같은 기기에서 연결된 채 오늘을 보고 기기에 남긴 뒤, 아무것도 쓰지 않은 창 하나가 그 복사본을 가지고 열려 있다
    When 다른 기기가 '방 정리'를 함으로 바꾸고, 앱을 다시 열어 오늘을 읽어 남긴 뒤 열려 있던 창이 자기 읽기를 저장하고, 앱을 연결 없이 연다
    Then 연결 없이 연 오늘에서 '방 정리'는 함이다

  # canon: {"schema":1,"at":"2026-12-02T02:20:35Z","actor":{"agent_id":"Fix024","role":"implementer","session_id":"review-024"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F7
  @schedule.list-order.62
  Scenario: 쓰기를 한 창이 남긴 날보다 다른 기기의 쓰기 뒤에 다른 창이 다시 읽은 날이 기기에 남아 연결 없이 연 앱에 두 쓰기가 모두 보인다
    Given 같은 기기에서 연결된 채 오늘을 보고 기기에 남긴 뒤, 창 하나가 그 복사본을 가지고 열려 있다
    When 앱에서 '방 정리'를 함으로 바꿔 기기에 남기고, 다른 기기가 오늘에 '택배 찾기'를 더한 뒤 열려 있던 창이 오늘의 일정을 다시 읽어 저장하고, 앱을 연결 없이 연다
    Then 연결 없이 연 오늘에 '택배 찾기'가 있고 '방 정리'는 함이다

  # canon: {"schema":1,"at":"2026-12-02T02:20:41Z","actor":{"agent_id":"Fix024","role":"implementer","session_id":"review-024"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-list-order.F7
  @schedule.list-order.63
  Scenario: 연결 없이 연 앱은 연결이 돌아오면 그사이 다른 기기의 쓰기로 뒤처진 일정 읽기만 다시 묻고 공휴일과 프로필은 다시 묻지 않는다
    Given 연결된 채 오늘을 보고 기기에 남겼고, 그 뒤 다른 기기가 '방 정리'를 함으로 바꿨다
    When 앱을 연결 없이 열고 오늘의 '방 정리'가 아직 안 함인 것을 본 뒤 연결이 돌아온다
    Then 오늘의 '방 정리'가 함이 되고, 그사이 누가 로그인했는지는 물었지만 공휴일과 프로필은 다시 묻지 않았다

  # canon: {"schema":1,"at":"2026-12-02T02:20:46Z","actor":{"agent_id":"Fix024","role":"implementer","session_id":"review-024"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F7
  @schedule.list-order.64
  Scenario: 방금 본 앱을 다시 열면 그사이 저널이 그대로일 때 남은 읽기를 다시 묻지 않고 누가 로그인했는지만 묻고, 다른 기기가 쓴 뒤에 열면 일정 읽기만 다시 묻는다
    Given 연결된 채 오늘을 보고 기기에 남겼다
    When 바로 앱을 다시 열고, 그 뒤 다른 기기가 오늘에 '택배 찾기'를 더한 다음 앱을 한 번 더 연다
    Then 첫 번째로 다시 열 때는 누가 로그인했는지만 묻고 일정·공휴일·프로필은 묻지 않으며, 두 번째에는 일정을 다시 물어 '택배 찾기'가 보이고 공휴일과 프로필은 묻지 않는다

  # canon: {"schema":1,"at":"2026-12-02T02:20:51Z","actor":{"agent_id":"Fix024","role":"implementer","session_id":"review-024"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-list-order.F7
  @schedule.list-order.65
  Scenario: 그 사람의 읽기 답에는 읽기를 만들 때의 journal head가 실리고 그 head까지의 쓰기를 모두 담으며 누구의 것도 아닌 읽기에는 head가 없다
    Given 로그인한 사람이 있고 그 사람의 journal이 있다
    When 그 사람이 일정을 읽고, 다른 기기에서 일정 하나를 쓴 뒤 다시 읽고, 누가 로그인했는지 묻고, 로그인 없이 상태를 묻는다
    Then 각 읽기의 meta.head는 그때 그 사람의 journal 끝이고 쓴 뒤의 읽기는 그 쓰기를 담으며, 다른 사람의 읽기는 그 사람의 head를, 로그인 없는 상태에는 head가 없다
