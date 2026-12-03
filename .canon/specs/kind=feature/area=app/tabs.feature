Feature: app tabs
  # canon: {"schema":1,"at":"2026-11-28T03:00:01Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-28T03:00:02Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:tabs-five.F1
  @app.tabs.01
  Scenario: 앱을 열면 하루 탭의 오늘이 열리고 탭 다섯이 캘린더, 하루, 할 일, 성장, 사진첩 차례로 있으며 하루가 켜져 있다
    Given 탭이 없는 첫 주소로 앱을 연다
    When 화면을 본다
    Then 오늘의 하루 보기가 있고 주소는 /day이고 다섯 탭이 그 차례로 있으며 켜진 탭은 하루 하나다

  # canon: {"schema":1,"at":"2026-11-28T03:00:03Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:tabs-five.F1
  @app.tabs.02
  Scenario: 탭의 이름은 잘리지 않고 글자를 키운 기기에서는 막대가 높아진다
    Given 글자를 키운 기기다
    When 탭 막대를 본다
    Then 막대는 높이를 고정하지 않고 최소 높이만 가지며 이름은 말줄임이나 감춤 없이 칸에서 줄을 바꾼다

  # canon: {"schema":1,"at":"2026-11-28T03:00:04Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:tabs-five.F1
  @app.tabs.03
  Scenario: 막대는 좌우와 아래에서 12px 떠 있는 흰 알약이고 그림자가 있으며 탭의 누르는 영역은 44px 이상이고 모든 화면에 걸친 추가 버튼은 없다
    Given 다섯 탭의 첫 화면을 차례로 연다
    When 막대와 화면 위에 떠 있는 것을 본다
    Then 막대는 알약 모양의 흰 면이고 그림자가 있고 폭은 400px에서 멈추며 탭마다 높이 44px 이상이고 막대 말고 화면 위에 떠 있는 것은 알림뿐이다

  # canon: {"schema":1,"at":"2026-11-28T03:00:05Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:tabs-five.F1
  @app.tabs.04
  Scenario: 일정 화면, 양식, 제안 화면에서는 탭 막대가 90px 내려가며 사라져 닿지 않고 여백도 없으며 양식이 닫히면 100ms 늦게 돌아온다
    Given 일정 추가, 일정 상세, 루틴 추가, 제안 보내기를 주소로 연다
    When 화면을 본다
    Then 탭 막대는 아래로 내려가 있고 눌리지 않으며 막대가 알린 여백 값이 없다

  # canon: {"schema":1,"at":"2026-11-28T03:00:06Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:tabs-five.F2
  @app.tabs.05
  Scenario: 탭은 보던 화면을 기억하고 하루 탭에서 다른 날을 보다 성장 탭에 다녀오면 그날이 그대로 열려 있다
    Given 하루 탭에서 다른 날을 열었다
    When 성장 탭에 갔다가 하루 탭을 누른다
    Then 그 다른 날이 열려 있고 주소도 그날이다

  # canon: {"schema":1,"at":"2026-11-28T03:00:07Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:tabs-five.F2
  @app.tabs.06
  Scenario: 앱을 닫았다 열면 탭이 기억한 것은 없고 하루 탭의 오늘이 열린다
    Given 하루 탭에서 다른 날을 보다 성장 탭에 다녀왔다
    When 앱을 닫았다 다시 연다
    Then 하루 탭의 오늘이 열린다

  # canon: {"schema":1,"at":"2026-11-28T03:00:08Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:tabs-five.F2
  @app.tabs.07
  Scenario: 탭은 스크롤 위치도 기억하고 돌아오면 그 자리로 간다
    Given 하루 탭을 아래로 밀어 두고 성장 탭에 갔다
    When 하루 탭을 누른다
    Then 화면이 밀어 둔 자리로 스크롤된다

  # canon: {"schema":1,"at":"2026-11-28T03:00:09Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:tabs-five.F3
  @app.tabs.08
  Scenario: 다른 달을 보던 캘린더 탭을 다시 누르면 이번 달이 열린다
    Given 캘린더가 지난 달을 보이고 있다
    When 켜진 캘린더 탭을 누른다
    Then 머리가 이번 달이고 주소에 달이 없다

  # canon: {"schema":1,"at":"2026-11-28T03:00:10Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:tabs-five.F3
  @app.tabs.09
  Scenario: 이미 처음에 선 탭을 누르면 아무것도 움직이지 않는다
    Given 캘린더가 이번 달에 서 있다
    When 캘린더 탭을 누른다
    Then 주소도 기록의 칸 수도 그대로다

  # canon: {"schema":1,"at":"2026-11-28T03:00:11Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:tabs-five.F3
  @app.tabs.10
  Scenario: 하루 탭을 다른 날에서 누르면 오늘로 돌아가고 밀린 화면은 맨 위로 간다
    Given 하루 탭이 다른 날에 서 있다
    When 하루 탭을 누르고 밀어 둔 채 한 번 더 누른다
    Then 오늘이 열리고 밀린 화면은 부드럽게 맨 위로 간다

  # canon: {"schema":1,"at":"2026-11-28T03:00:12Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:tabs-five.F4
  @app.tabs.11
  Scenario: 성장 탭에는 사진이 없고 사진첩 탭에는 성취 숫자가 없다
    Given 성장 탭을 열고 사진첩 탭을 누른다
    When 두 화면을 본다
    Then 성장에는 이번 달 숫자가 있고 사진첩 제목이 없으며 사진첩에는 사진첩이 있고 성취 숫자가 없다

  # canon: {"schema":1,"at":"2026-11-28T03:00:13Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:tabs-five.F4
  @app.tabs.12
  Scenario: 기록이 없는 달의 사진첩에는 한 줄만 있다
    Given 기록이 없는 달의 사진첩 주소를 연다
    When 화면을 본다
    Then 남긴 것이 없다는 한 줄만 있고 카드도 성장의 숫자도 없다

  # canon: {"schema":1,"at":"2026-11-28T03:00:14Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:tabs-five.F5
  @app.tabs.13
  Scenario: 들어간 화면의 왼쪽 위에는 화살표가 있고 꺾쇠가 없으며 탭의 첫 화면에는 뒤로가 없다
    Given 메뉴, 설정, 루틴, 보낸 제안, 반영하지 못한 기록을 연다
    When 머리의 뒤로를 본다
    Then 뒤로는 화살표 모양이고 꺾쇠 모양이 아니며 성장 탭의 첫 화면에는 뒤로가 없다

  # canon: {"schema":1,"at":"2026-11-28T03:00:15Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:tabs-five.F5
  @app.tabs.14
  Scenario: 주소로 바로 연 화면의 뒤로는 그 화면의 윗자리로 간다
    Given 일정 상세를 주소로 바로 열었고 앞서 있던 화면이 없다
    When 뒤로를 누른다
    Then 그날의 하루 화면이 열린다

  # canon: {"schema":1,"at":"2026-11-28T03:00:16Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:tabs-five.F5
  @app.tabs.15
  Scenario: 뒤로 키는 앞서 있던 탭으로 한 단계씩 물러난다
    Given 캘린더에서 성장으로 사진첩으로 탭을 옮겼다
    When 뒤로를 두 번 누른다
    Then 성장 탭으로 갔다가 캘린더 탭으로 가고 켜진 탭이 바뀐다

  # canon: {"schema":1,"at":"2026-11-28T03:00:17Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:tabs-five.F6
  @app.tabs.16
  Scenario: 내용의 맨 아래 여백은 막대의 높이와 뜬 거리와 16px를 더한 값이다
    Given 하루 탭을 연다
    When 화면 아래의 여백을 본다
    Then 여백이 막대가 잰 92px이고 화면의 바닥 틀이 그 여백을 쓴다

  # canon: {"schema":1,"at":"2026-11-28T03:00:18Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:tabs-five.F6
  @app.tabs.17
  Scenario: 아래 안전 영역이 있는 기기에서도 마지막 줄은 막대에 가려지지 않는다
    Given 아래 안전 영역이 있는 기기다
    When 여백과 막대가 선 자리를 읽는다
    Then 여백도 막대도 안전 영역을 더해 서고 포커스가 닿는 자리의 아래 여백도 그렇다

  # canon: {"schema":1,"at":"2026-11-28T03:00:19Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:tabs-five.F1
  @app.tabs.18
  Scenario: 폭 840px 이상에서는 막대 대신 왼쪽에 옆 내비게이션이 있고 같은 다섯 목적지가 있다
    Given 폭이 840px 이상인 화면으로 할 일 탭을 연다
    When 탭을 본다
    Then 옆 내비게이션이 있고 탭 막대는 없고 다섯 탭의 차례가 같으며 할 일이 켜져 있다

  # canon: {"schema":1,"at":"2026-11-28T03:00:20Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:tabs-five.F1
  @app.tabs.19
  Scenario: 접고 펼칠 때 선 탭이 바뀌지 않는다
    Given 할 일 탭에 서서 화면을 펼치고 다시 접는다
    When 탭을 본다
    Then 막대와 옆 내비게이션이 바뀌어도 켜진 탭은 할 일이고 주소도 그대로다

  # canon: {"schema":1,"at":"2026-11-28T07:00:01Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:tabs-five.F2
  @app.tabs.20
  Scenario: 루틴 관리와 감정 관리처럼 탭에서 들어간 화면은 들어온 탭이 선 것으로 있고 다른 탭에 다녀오면 보던 그 화면으로 돌아온다
    Given 하루 탭에서 루틴 관리를 열었다
    When 사진첩 탭에 갔다가 하루 탭을 누른다
    Then 루틴 관리가 열려 있고 하루 탭이 켜져 있다

  # canon: {"schema":1,"at":"2026-11-28T07:00:02Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:tabs-five.F4
  @app.tabs.21
  Scenario: 톱니는 설정을 열고 설정은 메뉴에 있던 줄을 한 화면에 모은다
    Given 성장 탭이다
    When 톱니를 누른다
    Then 설정 화면에 루틴 관리, 감정 관리, 제안, 보낸 제안, 내보내기, 가져오기, 접근 키와 로그아웃이 있고 성장 탭이 켜져 있다

  # canon: {"schema":1,"at":"2026-11-28T07:00:03Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:tabs-five.F1
  @app.tabs.22
  Scenario: 폭 840px 이상에서 톱니는 옆 내비게이션 맨 아래에 있고 머리에는 없으며 옆 내비게이션 위 여백이 16px이고 Tab 순서에서 맨 앞이다
    Given 폭 1024px로 성장 탭을 연다
    When 화면을 본다
    Then 톱니는 옆 내비게이션 안에 하나만 있고 첫 칸 위에 16px가 있으며 옆 내비게이션이 내용보다 앞에 있다

  # canon: {"schema":1,"at":"2026-11-28T07:00:04Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:tabs-five.F1
  @app.tabs.23
  Scenario: 폭 840px 이상에서 양식에 들어가도 옆 내비게이션과 단의 자리가 그대로이고 아래 막대만 사라진다
    Given 폭 1024px로 일정 추가를 연다
    When 화면을 본다
    Then 옆 내비게이션이 그대로 있고 양식은 그 오른쪽에서 시작한다

  # canon: {"schema":1,"at":"2026-11-28T07:00:05Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:tabs-five.F5
  @app.tabs.24
  Scenario: 순서를 바꾸는 단추는 위아래 화살표이고 줄 끝에 꺾쇠를 붙이지 않는다
    Given 순서를 바꿀 수 있는 줄이다
    When 단추를 본다
    Then 위 화살표와 아래 화살표이고 회전한 꺾쇠가 아니다

  # canon: {"schema":1,"at":"2026-11-28T07:00:06Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:tabs-five.F4
  @app.tabs.25
  Scenario: 사진첩의 달은 머리에 한 번만 적고 이어서 나오는 다른 달만 이름이 붙는다
    Given 이번 달이 머리에 있다
    When 카드를 본다
    Then 이번 달의 이름표는 없고 더 보기로 나온 지난 달에는 있다

  # canon: {"schema":1,"at":"2026-11-28T07:00:07Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:tabs-five.F1
  @app.tabs.26
  Scenario: 성장의 카드는 타일 면이고 고른 칸은 카드 면에 2px 잉크색 선이며 하루 탭의 아이콘은 해다
    Given 성장 카드와 두 칸 선택과 탭을 그린다
    When 면과 모양을 본다
    Then 카드는 타일이고 고른 칸은 초록 면이 아닌 선이며 하루 아이콘은 해 모양이다

  # canon: {"schema":1,"at":"2026-11-28T07:00:08Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:tabs-five.F1
  @app.tabs.27
  Scenario: 어두운 화면에서는 보이지 않는 그림자 대신 막대와 옆 내비게이션의 위쪽에 밝은 선이 있다
    Given 어두운 화면의 토큰이다
    When 떠 있는 그림자를 읽는다
    Then 어두운 쪽에는 위쪽 1px 안쪽 선이 있고 밝은 쪽에는 두 겹 그림자가 있다

  # canon: {"schema":1,"at":"2026-11-28T09:00:01Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:tabs-five.F3
  @app.tabs.28
  Scenario: 하루에서 루틴 관리를 열고 다른 탭에 다녀와 하루를 누르면 하루가 서고, 하루를 다시 누르면 오늘이고, 뒤로는 하루로 간다
    Given 하루에서 루틴 관리를 연 채 사진첩에 다녀왔다
    When 하루 탭을 눌러 루틴 관리로 돌아오고, 하루를 다시 누르고, 다시 같은 길로 돌아와 뒤로를 누른다
    Then 돌아온 화면에서 선 탭은 하루이고, 다시 누르면 오늘의 하루이며, 뒤로는 사진첩이 아니라 하루로 간다

  # canon: {"schema":1,"at":"2026-11-28T09:00:02Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:tabs-five.F3
  @app.tabs.29
  Scenario: 성장에서 설정과 루틴 관리를 거쳐 다른 탭에 다녀온 뒤에도 성장이 서고 뒤로는 성장의 첫 화면이다
    Given 성장에서 톱니, 루틴 관리를 열고 캘린더에 다녀왔다
    When 성장 탭을 눌러 돌아오고, 성장을 다시 누르고, 다시 돌아와 뒤로를 누른다
    Then 성장이 서고, 다시 누르면 /growth이며, 뒤로는 /growth로 간다

  # canon: {"schema":1,"at":"2026-11-28T09:00:03Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:tabs-five.F3
  @app.tabs.30
  Scenario: 주소로 연 루틴 관리의 뒤로는 서 있는 탭의 첫 화면이고 840px 이상에서 톱니가 하나만 서며 뒤로는 들어온 탭으로 간다
    Given 루틴 관리를 주소로 열었고, 840px 이상에서 하루의 톱니로 설정을 열었다
    When 뒤로를 누른다
    Then 루틴 관리의 뒤로는 하루이고 설정에서는 톱니만 서고 탭은 서지 않으며 뒤로는 하루이다

  # canon: {"schema":1,"at":"2026-11-28T09:00:04Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:tabs-five.F5
  @app.tabs.31
  Scenario: 840px 이상에서 양식 옆의 내비게이션은 눌리고 바꾼 것이 있는 양식은 먼저 묻는다
    Given 840px 이상에서 일정 추가 양식과 이름을 고친 감정 양식이 열려 있다
    When 옆 내비게이션의 탭을 누른다
    Then 일정 추가 양식에서는 바로 그 탭으로 가고 감정 양식은 저장하지 않고 나갈까요를 먼저 묻고 나가기로 그 탭에 간다

  # canon: {"schema":1,"at":"2026-11-28T09:00:05Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:tabs-five.F1
  @app.tabs.32
  Scenario: 탭 막대는 양식 앞에서 내려가며 옅어지고 글자 크기를 따르며 열린 묶음을 닫는 말은 접기이다
    Given 양식을 열고 첫 화면의 머리를 읽는다
    When 막대의 전환과 머리의 메타와 묶음을 닫는 말을 본다
    Then 막대는 translate를 전환하고 text-scale 메타가 있으며 열린 묶음을 닫는 말은 접기이고 펼침의 표시는 접히는 묶음의 도는 꺾쇠다

  # canon: {"schema":1,"at":"2026-11-28T09:00:06Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:tabs-five.F1
  @app.tabs.33
  Scenario: 폭 205px에서 화면의 이름은 줄을 바꾸며 잘리지 않고 창을 넘지 않는다
    Given 폭 205px의 창에서 화면의 머리를 그린다
    When 이름과 창의 폭을 잰다
    Then 이름은 둘 이상의 줄로 머리 안에 있고 가로로 넘치지 않는다

  # canon: {"schema":1,"at":"2026-12-02T15:47:42Z","actor":{"agent_id":"TabBarGone","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:tabs-five.F1
  @app.tabs.34
  Scenario: 적는 줄에 포커스가 있는 채 창이 키보드가 아닌 일로 낮아졌다가 적는 줄이 포커스를 놓으면 탭 막대가 돌아오고 캘린더 탭으로 간다
    Given 411×659 하루 목록 끝의 적는 줄을 눌러 포커스가 있고 키보드는 내려가 있다
    When 창이 같은 폭에서 30px 낮아지고(통화 팝업, 분할 화면) 하루의 이름을 눌러 적는 줄이 포커스를 놓는다
    Then 탭 막대가 올라와 눌리고 캘린더 탭을 누르면 캘린더 아래에 탭 막대와 그 여백이 있다

  # canon: {"schema":1,"at":"2026-12-03T22:45:17Z","actor":{"agent_id":"QA10Fix","role":"implementer","session_id":"qa10-fix"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:tabs-five.F1
  @app.tabs.35
  Scenario: 키보드가 올라온 채 주 띠의 날이나 돌아보기를 처음 누르면 손가락 아래의 그 단추가 눌려 그곳으로 간다
    Given 411×655 하루 목록 끝의 적는 줄을 눌러 키보드가 올라와 창이 283px이다
    When 주 띠의 다음 날이나 돌아보기를 한 번 누르고 키보드가 창을 떠나기 전에 손가락을 뗀다
    Then 누른 단추는 손가락 아래에서 움직이지 않고 그 날이나 돌아보기로 간다
