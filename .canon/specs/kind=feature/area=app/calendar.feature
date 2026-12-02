Feature: app calendar
  # canon: {"schema":1,"at":"2026-11-28T12:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-28T12:01:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-month-only.F1
  @app.calendar.01
  Scenario: 달력은 머리와 탭 막대 사이 창 높이를 다 쓰는 스크롤이고 칸은 96px 아래로 줄지 않으며 페이지는 스크롤되지 않는다
    Given 폰 크기 창에 이번 달 달력이 열려 있다
    When 844px와 740px 높이에서 달력을 본다
    Then 달력은 탭 막대 위에서 끝나고 잘린 칸이 없으며 칸은 96px 이상이고 페이지는 스크롤되지 않는다

  # canon: {"schema":1,"at":"2026-11-28T12:02:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-month-only.F2
  @app.calendar.02
  Scenario: 840px 밑에서는 날짜 칸이 하루 탭을 열고 840px부터는 오른쪽 단의 날을 바꾸며 탭은 그대로다
    Given 이번 달 달력이 열려 있다
    When 폰 폭과 690px 폭과 900px 폭에서 26일 칸을 누른다
    Then 폰 폭과 690px에서는 달력이 한 단 전체이고 하루 탭에 26일이 열리며 900px에서는 오른쪽 단이 26일이 되며 칸에 고른 표시가 있고 캘린더 탭이 서 있다

  # canon: {"schema":1,"at":"2026-11-28T12:03:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-month-only.F3
  @app.calendar.03
  Scenario: 달 이름을 누르면 해와 달을 고르는 시트가 열리고 달을 고르면 달력이 그 달이 된다
    Given 이번 달 달력이 열려 있다
    When 달 이름을 눌러 3월을 고른다
    Then 시트가 열렸다 닫히고 달력의 주소가 3월이 되며 달력에는 월·주 전환도 성취 줄도 이 달의 한 장도 없다

  # canon: {"schema":1,"at":"2026-11-28T12:04:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-month-only.F4
  @app.calendar.04
  Scenario: 오늘부터 30일 안의 이벤트와 중요일정과 빨간 날이 날짜순으로 셋까지 D-n과 함께 보인다
    Given 이벤트와 중요일정과 빨간 날과 할 일이 30일 안팎에 있다
    When 다가오는 날을 만든다
    Then 30일 안의 이벤트·중요일정·빨간 날만 날짜순 셋까지이고 끝낸 것과 지난 것과 31일째는 없다

  # canon: {"schema":1,"at":"2026-11-28T12:05:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F1
  @app.calendar.05
  Scenario: 읽지 못한 달은 빈 달처럼 보이지 않고 격자 자리에 이유와 다시 불러오기가 보이며 머리는 쓸 수 있다
    Given 이번 달의 일정을 읽지 못한다
    When 달력을 연다
    Then 이유와 다시 불러오기가 보이고 달을 넘기는 단추는 눌린다

  # canon: {"schema":1,"at":"2026-11-28T12:06:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F2
  @app.calendar.06
  Scenario: 하루 보기에서 뒤로 가면 캘린더의 같은 달이 열린다
    Given 지난 달 달력에서 20일 칸으로 하루를 열었다
    When 뒤로 간다
    Then 캘린더의 지난 달이 열린다

  # canon: {"schema":1,"at":"2026-11-28T12:07:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F3
  @app.calendar.07
  Scenario: 한 달은 그 달의 주만큼의 높이이고 다섯 주인 달과 여섯 주인 달의 칸은 같으며 여섯 주인 달이 한 줄 높다
    Given 폰 크기 창에 다섯 주인 달과 여섯 주인 달이 있다
    When 두 달의 칸과 높이를 잰다
    Then 칸의 높이는 같고 여섯 주인 달은 한 줄과 틈만큼 높으며 한 달이 창에 꽉 차고 다음 달은 그 아래에서 시작한다

  # canon: {"schema":1,"at":"2026-11-28T12:08:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F4
  @app.calendar.08
  Scenario: 다가오는 날이 없으면 그 묶음이 이름까지 없다
    Given 30일 안에 이벤트도 중요일정도 빨간 날도 없다
    When 다가오는 날을 만든다
    Then 아무 줄도 없다

  # canon: {"schema":1,"at":"2026-11-29T02:01:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F1
  @app.calendar.09
  Scenario: 칸은 높이에 드는 만큼만 그리고 나머지는 +N개로 적어 자리와 개수가 겹치지 않는다
    Given 390×740, 690×740, 390×844의 이번 달 달력이다
    When 칸마다 안에 든 것의 높이를 잰다
    Then 어느 칸도 자기 높이보다 많이 담지 않고 자리와 +N개가 닿지 않으며 칸에 드는 자리 수는 두 개씩 한 줄이다

  # canon: {"schema":1,"at":"2026-11-29T05:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F1
  @app.calendar.10
  Scenario: 칸의 높이는 96px 밑으로 줄지 않고 창이 모자라면 달력이 스크롤된다
    Given 여섯 주인 달이 아주 낮은 폰 창에 열려 있다
    When 칸의 높이와 달력의 스크롤을 잰다
    Then 어느 칸도 96px보다 낮지 않고 잘리지 않으며 달력은 스크롤된다

  # canon: {"schema":1,"at":"2026-11-29T07:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:calendar-month-only.F1
  @app.calendar.11
  Scenario: 좁은 칸에서 감정 얼굴이 칸 밖으로 나가 잘리지 않는다
    Given 폭 900px의 달력을 연다
    When 칸 안의 표시들의 오른쪽 끝을 잰다
    Then 어느 칸도 표시가 칸의 오른쪽 밖으로 나가지 않는다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-one.F1
  @app.calendar.12
  Scenario: 달은 위아래로 한 줄로 이어 붙고 머리의 달 이름은 창에 가장 많이 보이는 달을 따른다
    Given 달력 탭을 연다
    When 아래로 쓸어 다음 달이 창에 더 많이 보인다
    Then 머리의 달 이름과 주소의 월이 그 달로 바뀌고 어느 달도 비어 있지 않다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-one.F1
  @app.calendar.24
  Scenario: 두 달 사이에 빈 줄이 없고 창 가까운 달만 그린다
    Given 달력 탭에 두 달이 이어 붙어 있다
    When 한 달의 끝과 다음 달의 처음을 잰다
    Then 사이는 달 이름 줄과 아래 여백뿐이고 창에서 먼 달은 그려지지 않는다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-one.F2
  @app.calendar.13
  Scenario: 좌우로 56px 넘게 쓸면 한 달씩 넘어간다
    Given 달력 탭을 연다
    When 손가락을 왼쪽으로 180px 쓴다
    Then 다음 달의 첫 주가 요일 줄 바로 아래에 선다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-one.F2
  @app.calendar.25
  Scenario: 세로가 가로보다 큰 움직임은 달을 넘기지 않는다
    Given 달력 탭을 연다
    When 손가락을 아래로 220px, 왼쪽으로 100px 쓴다
    Then 달은 그대로이다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:calendar-one.F3
  @app.calendar.14
  Scenario: 날짜를 고르는 쪽의 달력도 달력 탭과 같은 칸이고 자기 창이 있다
    Given 일정 적기 화면을 연다
    When 달력의 칸과 창을 잰다
    Then 칸은 72px에 모서리 12px이고 창은 412px이며 요일 줄이 하나다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-one.F3
  @app.calendar.15
  Scenario: 날을 누르면 그 날이 selected-mark가 되고 오늘의 숫자는 초록 면이다
    Given 일정 적기 화면의 달력을 연다
    When 오늘이 아닌 날을 누른다
    Then 누른 날이 selected-mark이고 오늘 칸에는 그 모양이 없으며 오늘의 숫자는 초록 면이다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-one.F3
  @app.calendar.16
  Scenario: 못 고르는 날은 흐리고 눌러도 고른 날이 되지 않는다
    Given 가장 이른 날이 오늘인 달력을 연다
    When 어제를 누른다
    Then 어제 칸은 눌리지 않고 고른 모양이 생기지 않는다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:calendar-one.F3
  @app.calendar.17
  Scenario: 고르는 달력의 칸에도 그날 적어 둔 일정이 보인다
    Given 내일에 일정이 있고 일정 적기 화면을 연다
    When 내일 칸의 이름을 읽는다
    Then 일정 1개가 있고 일정 없는 날은 날짜만 말한다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:calendar-one.F3
  @app.calendar.21
  Scenario: 달력에는 Tab 정지가 하나이고 방향키가 날을 옮기며 Enter가 고른다
    Given 일정 적기 화면의 달력에 들어간다
    When 오른쪽과 아래 방향키를 누르고 Enter를 누른다
    Then 포커스가 하루와 한 주 뒤로 가고 그 날이 고른 날이 되며 Tab 정지는 하나이다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-one.F4
  @app.calendar.18
  Scenario: 여러 날 고르기는 첫 누름이 시작이고 뒤의 날이 끝이며 사이의 날은 card 면이다
    Given 범위 모드의 달력을 연다
    When 오늘 뒤 2일과 5일을 차례로 누른다
    Then 값은 시작과 끝이고 둘은 selected-mark이며 사이의 날은 card 면이다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-one.F4
  @app.calendar.19
  Scenario: 시작보다 앞의 날은 새 시작이 되고 min 앞의 날은 눌리지 않는다
    Given 시작을 고른 범위 모드의 달력을 연다
    When 시작보다 앞의 날과 min 앞의 날을 누른다
    Then 앞의 날이 새 시작이고 끝은 비며 min 앞의 날은 아무 일이 없다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-one.F5
  @app.calendar.20
  Scenario: 루틴 폼의 달력은 눌리지 않고 요일을 고르면 그 요일의 날에 루틴 색의 고리가 생긴다
    Given 루틴 만들기 화면을 연다
    When 요일을 고른다
    Then 달력에 버튼이 없고 고리가 늘어난다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-one.F5
  @app.calendar.26
  Scenario: 루틴 폼 달력의 칸은 눌러도 아무 일이 없다
    Given 루틴 만들기 화면의 달력을 본다
    When 칸을 누른다
    Then 칸은 버튼이 아니고 고른 모양이 생기지 않는다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:calendar-one.F1
  @app.calendar.22
  Scenario: 다가오는 날은 머리의 글자 단추가 여는 시트이고 단추에 가장 가까운 것의 D-n이 붙는다
    Given 10일 뒤에 이벤트가 있고 달력 탭을 연다
    When 다가오는 날 단추를 누른다
    Then 단추에 D-10이 있고 시트에 그 이벤트가 있다

  # canon: {"schema":1,"at":"2026-11-29T09:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:calendar-one.F3
  @app.calendar.23
  Scenario: 날짜를 고르는 달력이 달력 탭의 달력 하나뿐이다
    Given 저장소를 본다
    When 따로 만든 달력의 파일과 의존을 찾는다
    Then 날짜 고르기, 날짜에 놓기의 달, 달 미리보기, 달 틀, 달력 라이브러리 의존이 모두 없다

  # canon: {"schema":1,"at":"2026-11-29T11:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-one.F3
  @app.calendar.27
  Scenario: 루틴 점은 칸 폭에 드는 만큼만 그리고 나머지는 +N이며 어느 점도 칸 밖으로 잘리지 않는다
    Given 루틴이 네 개에서 여섯 개 붙은 날이 있는 달력을 390, 360, 840px 폭으로 연다
    When 칸마다 점과 +N의 오른쪽 끝을 잰다
    Then 점과 +N은 모두 칸 안에 있고 다 못 그린 날에는 +N이 있다

  # canon: {"schema":1,"at":"2026-11-29T11:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:calendar-one.F1
  @app.calendar.28
  Scenario: 머리 단추의 거리는 시트 첫 줄의 거리와 같은 말이다
    Given 내일과 스무 날 뒤에 이벤트가 있다
    When 달력 탭을 열고 단추와 시트를 본다
    Then 단추에도 시트 첫 줄에도 내일이 있고 먼 날의 D-20은 단추에 없다

  # canon: {"schema":1,"at":"2026-11-29T13:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-one.F1
  @app.calendar.29
  Scenario: 이전 달과 다음 달과 오늘을 누르면 달력이 그 달로 옮겨 가 그 달의 첫 주가 요일 줄 아래에 선다
    Given 달력 탭이 열려 있다
    When 다음 달을 누르고 이전 달을 누르고 몇 달 먼 달에서 오늘을 누른다
    Then 머리의 이름과 주소만이 아니라 달력이 그 달로 옮겨 가 첫 주가 요일 줄 바로 아래에 선다

  # canon: {"schema":1,"at":"2026-11-29T13:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-one.F1
  @app.calendar.30
  Scenario: 새로 고쳐도 달력은 주소의 달에 서고 달이 물러나지 않는다
    Given 달력을 한 달 스크롤해 주소가 그 달이다
    When 페이지를 네 번 이어서 새로 고친다
    Then 머리의 달과 주소는 매번 그 달 그대로이다

  # canon: {"schema":1,"at":"2026-11-29T13:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:calendar-one.F3
  @app.calendar.31
  Scenario: 날짜를 고르는 달력에도 달력 탭과 같은 머리가 있다
    Given 일정 적기, 이벤트 적기, 루틴 만들기 화면의 달력이다
    When 머리를 본다
    Then 이전 달과 다음 달이 있고 이 달이 보일 때는 오늘이 없으며 다음 달을 누르면 그 달의 첫 주가 요일 줄 아래에 서고 오늘이 생겨 눌러 돌아온다

  # canon: {"schema":1,"at":"2026-11-29T13:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:calendar-one.F1
  @app.calendar.32
  Scenario: 다른 해의 달 이름은 한 줄이고 자리가 모자라면 다가오는 날의 글자를 접고 개수만 남긴다
    Given 다른 해의 달인 달력 탭을 390과 360px 폭으로 연다
    When 머리를 잰다
    Then 이름은 한 줄이고 단추는 모두 창 안에 있으며 다가오는 날은 개수만 보인다

  # canon: {"schema":1,"at":"2026-11-29T15:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-one.F1
  @app.calendar.33
  Scenario: 주소가 바뀌는 순간에도 달력은 스크롤해 간 달에 서 있다
    Given 넓은 창에서 달력을 다음 달로 스크롤했다
    When 같은 순간에 날을 눌러 주소가 바뀐다
    Then 라우터가 스크롤을 되돌려 놓으려 해도 달력은 그 달에 서 있고 머리의 이름도 그 달이다

  # canon: {"schema":1,"at":"2026-11-29T16:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:calendar-one.F1
  @app.calendar.34
  Scenario: 라우터는 캘린더 탭의 스크롤을 되돌려 놓지 않는다
    Given 달력 탭에서 다음 달로 스크롤했다
    When 주소가 바뀌거나 새로 고친다
    Then 라우터의 공식 옵션이 캘린더 탭만 빼고 달력은 주소의 달에 서며 달력에는 라우터 안쪽을 건드리는 코드가 없다

  # canon: {"schema":1,"at":"2026-12-02T00:18:37Z","actor":{"agent_id":"DesignP2","role":"implementer","session_id":"design-p2"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F1
  @app.calendar.35
  Scenario: 고르는 작은 달력의 칸은 높이에 드는 표시만 그리고 나머지는 칸의 이름에 두어 표시가 칸 밖으로 잘리거나 서로 겹치지 않는다
    Given 1280×800 할 일 탭 옆의 날짜에 놓기 달력과 390×844 날짜에 놓기 화면의 달력(칸 높이 72px)을 오늘 주 앞의 두 주가 보이게 스크롤했다
    When 보이는 칸마다 안의 표시를 잰다
    Then 어느 칸도 표시가 칸 아래로 나가지 않고 사진·루틴 점·미룸 표시·자리 줄이 서로 겹치지 않으며 그리지 못한 것은 칸의 이름이 말한다

  # canon: {"schema":1,"at":"2026-12-02T10:41:54Z","actor":{"agent_id":"Fix027","role":"implementer","session_id":"review-027"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F2
  @app.calendar.36
  Scenario: 840px부터는 앱이 열리는 동안에도 달력 옆 하루 단의 자리가 있어 응답이 와도 달의 폭과 자리가 그대로다
    Given 1440×900 창과 700×900 창에서 달력 탭을 한 번 연 기기다
    When 모든 응답이 1.5초 늦게 오는 채 앱을 다시 연다
    Then 1440에서는 처음 그린 틀부터 오른쪽에 하루 단의 자리가 있어 응답이 온 뒤에도 달의 왼쪽과 폭이 1px도 바뀌지 않고 700에서는 달이 처음부터 전체 폭이다

  # canon: {"schema":1,"at":"2026-12-02T10:42:08Z","actor":{"agent_id":"Fix027","role":"implementer","session_id":"review-027"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:calendar-month-only.F1
  @app.calendar.37
  Scenario: 좁은 칸에 감정 얼굴이 숫자 아래에 서고 그 주에 띠가 있어도 칸에 그린 것은 칸 아래로 나가지 않는다
    Given 384×854 날짜에 놓기 달력에서 칸이 좁아 감정 얼굴이 숫자 아래에 서고 이번 주에 이틀짜리 약속이 있어 그 주의 칸이 띠 줄 하나를 둔다
    When 오늘처럼 감정과 일정과 루틴 스티커가 있는 칸을 잰다
    Then 칸 높이 72px 안에서 숫자, 띠 줄, 일정 자리 한 줄, 그다음 드는 표시만 그려 어느 표시도 칸 아래로 나가지 않으며 그리지 못한 것은 칸의 이름이 말한다

  # canon: {"schema":1,"at":"2026-12-02T16:35:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r2"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:release-judge.F1
  @app.calendar.38
  Scenario: 칸의 이름은 해낸 일정이 있고 그날이 왔을 때만 해낸 수를 말한다
    Given 어제 일정 둘 중 하나를 해냈고 그제 일정 하나를 하지 않았고 모레 일정 하나가 있다
    When 달력 탭에서 세 칸의 이름을 읽는다
    Then 어제는 일정 2개와 해낸 일정 1개를 말하고 그제와 모레는 일정 1개만 말한다

  # canon: {"schema":1,"at":"2026-12-02T16:35:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r2"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:release-judge.F1
  @app.calendar.39
  Scenario: 넓은 칸은 높이에 드는 만큼 제목을 쓰고 나머지는 +N개다
    Given 1440×900 창의 달력 탭에서 한 날에 일정 셋, 다른 날에 일정 여덟이 있다
    When 두 칸을 본다
    Then 일정 셋인 칸은 제목 셋을 모두 쓰고 +N이 없으며 여덟인 칸은 드는 만큼 제목을 쓰고 나머지를 +N개로 말해 합이 여덟이다

  # canon: {"schema":1,"at":"2026-12-02T16:35:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r2"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:release-judge.F1
  @app.calendar.40
  Scenario: 좁은 칸은 일정 자리를 감정 얼굴과 루틴 점보다 먼저 그리고 띠 자리는 그 주에만 둔다
    Given 72px 칸에 감정 얼굴 줄, 띠 줄, 루틴 점, 일정이 모두 있고 그 달의 띠는 셋째 주에만 있다
    When 칸이 무엇을 그릴지 정한다
    Then 일정 자리 한 줄이 먼저 들고 남은 자리에 드는 것만 그리며 띠가 없는 주의 칸은 띠 자리를 두지 않는다

  # canon: {"schema":1,"at":"2026-12-02T16:35:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r2"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:release-judge.F1
  @app.calendar.41
  Scenario: 아직 오지 않은 날의 날짜 줄은 계획한 일의 수만 말한다
    Given 모레 일정이 둘 있다
    When 모레의 하루 화면을 연다
    Then 날짜 줄은 계획한 일 2개라고 말하고 해낸 수를 붙이지 않는다

  # canon: {"schema":1,"at":"2026-12-03T09:00:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r3"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:release-judge.F1
  @app.calendar.42
  Scenario: 다른 해의 달도 달 이름은 같은 크기이고 해는 작은 글자로 붙는다
    Given 360px과 390px 창의 달력, 성장, 사진첩 탭에서 다음 해의 달을 연다
    When 머리를 잰다
    Then 달 이름은 이 해의 달과 같은 크기이고 해는 더 작은 조용한 글자로 같은 줄에 있으며 단추는 모두 창 안에 있고 이름을 가리지 않는다
