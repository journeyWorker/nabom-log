Feature: 열린 층과 뒤로가기
  # canon: {"schema":1,"at":"2026-12-01T11:37:57Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}

  # canon: {"schema":1,"at":"2026-12-01T11:38:15Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:sheet-back.F1
  @app.back.01
  Scenario: 할 일 탭의 다가오는 날 모두 보기 시트에서 뒤로가기를 누르면 시트만 닫히고 할 일 탭과 기록 위치가 그대로이며 포커스는 연 줄로 돌아온다
    Given 하루에서 할 일 탭을 눌러 할 일 탭에 있다
    When 다가오는 날 모두 보기를 눌러 시트를 열고 브라우저의 뒤로를 누른다
    Then 시트만 닫히고 주소는 /someday이며 기록의 위치는 시트를 열기 전과 같고 포커스는 다가오는 날 모두 보기에 있다

  # canon: {"schema":1,"at":"2026-12-01T11:38:23Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:sheet-back.F1
  @app.back.02
  Scenario: 하루 줄을 밀어 연 미루기 시트에서 뒤로가기를 누르면 시트만 닫히고 앱이 닫히지 않는다
    Given 하루 화면이 탭의 첫 화면이다
    When 하루 줄을 왼쪽으로 밀어 미루기 시트를 열고 뒤로를 누른다
    Then 시트가 닫히고 주소는 하루이며 기록의 위치는 그대로이고 앞의 빈 페이지로 가지 않는다

  # canon: {"schema":1,"at":"2026-12-01T11:38:31Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:sheet-back.F1
  @app.back.03
  Scenario: 할 일의 버리기 확인 창에서 뒤로가기는 취소와 같아서 일이 버려지지 않고 그 일의 화면이 남는다
    Given 할 일 탭에서 언젠가의 옷장 정리를 눌러 그 일의 화면에 있다
    When 버리기를 눌러 확인 창을 열고 뒤로를 누른다
    Then 확인 창이 닫히고 그 일의 화면과 버리기 단추가 그대로이며 기록의 위치가 같다

  # canon: {"schema":1,"at":"2026-12-01T11:38:37Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:sheet-back.F1
  @app.back.04
  Scenario: 층이 없는 화면의 뒤로가기는 지금처럼 앞 화면으로 간다
    Given 하루에서 할 일 탭으로 왔고 층이 없다
    When 뒤로를 누른다
    Then 하루 화면으로 간다

  # canon: {"schema":1,"at":"2026-12-01T11:38:45Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:sheet-back.F1
  @app.back.05
  Scenario: 화면을 덮는 층, 해냄 장면, 고르는 시트는 뒤로가기에 Esc처럼 닫히고 고르던 값은 버려지며 토스트의 되돌리기는 시트를 닫지 않는다
    Given /layers 화면에 있다
    When 사진 크게 보기, 해냄 장면, 시각 시트를 차례로 열고 각각 뒤로를 누르며, 시트에서 토스트를 띄워 되돌리기를 누른 뒤 뒤로를 누른다
    Then 층마다 그 층만 닫히고 화면이 남으며 시각은 09:00 그대로이고 되돌리기는 시트를 닫지 않고 마지막 뒤로가 시트를 닫아 기록 위치가 처음과 같다

  # canon: {"schema":1,"at":"2026-12-01T11:38:50Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:sheet-back.F2
  @app.back.06
  Scenario: Esc나 바깥 누르기로 시트를 닫은 뒤 뒤로가기 한 번이 앞 화면으로 가고 앞으로가기는 시트를 열지 않는다
    Given 할 일 탭에서 다가오는 날 모두 보기 시트를 열 수 있다
    When 시트를 Esc로 닫고 다시 열어 바깥을 눌러 닫은 뒤 뒤로를 누르고 앞으로를 누른다
    Then 닫을 때마다 기록 위치가 처음과 같고 뒤로 한 번에 하루로 가며 앞으로는 시트 없는 할 일 탭이다

  # canon: {"schema":1,"at":"2026-12-01T11:38:55Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:sheet-back.F2
  @app.back.07
  Scenario: 시트를 여닫아도 주소와 스크롤이 그대로이고 서버 읽기가 늘지 않으며 닫힌 층의 항목에 앞으로가기로 닿으면 아무것도 열리지 않는다
    Given 할 일 탭의 스크롤과 서버 읽기 수를 적어 둔다
    When 시트를 열고 뒤로로 닫은 뒤 앞으로를 누른다
    Then 주소, 스크롤, 서버 읽기 수가 그대로이고 앞으로가 닿은 닫힌 층의 항목에서 아무것도 열리지 않고 기록 위치가 처음으로 돌아온다

  # canon: {"schema":1,"at":"2026-12-01T11:39:00Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:sheet-back.F3
  @app.back.08
  Scenario: 시트 위의 확인 창은 뒤로가기마다 맨 위 층부터 하나씩 닫히고 세 번째 뒤로가기가 앞 화면이다
    Given /layers 화면에서 시트를 열고 그 위에 확인 창을 열었다
    When 뒤로를 세 번 누른다
    Then 첫 번은 확인 창만, 둘째는 시트를, 셋째는 앞 화면으로 가고 열 때 기록이 두 칸 올라 있었다

  # canon: {"schema":1,"at":"2026-12-01T11:39:05Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:sheet-back.F3
  @app.back.09
  Scenario: 시트에서 고른 직후 다른 층이 열리면 뒤로가기 한 번이 그 층만 닫고 한 번 더가 앞 화면이며 헛도는 뒤로가기가 없다
    Given /layers 화면에서 시트를 열었다
    When 고르기를 눌러 시트가 닫히며 확인 창이 열린 뒤 뒤로를 두 번 누른다
    Then 확인 창이 시트의 항목을 이어받아 기록은 한 칸이고 첫 뒤로가 확인 창을, 둘째 뒤로가 앞 화면을 보인다

  # canon: {"schema":1,"at":"2026-12-01T11:39:10Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:sheet-back.F4
  @app.back.10
  Scenario: 다가오는 날 시트에서 날을 누르면 그 날의 하루가 열리고 뒤로가기 한 번이 시트 없는 캘린더로 간다
    Given 하루에서 캘린더 탭으로 왔다
    When 다가오는 날 시트를 열어 날을 누르고 그 날의 하루에서 뒤로를 누른다
    Then 하루는 캘린더 바로 다음 항목이고 뒤로 한 번에 시트 없는 캘린더다

  # canon: {"schema":1,"at":"2026-12-01T11:39:15Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:sheet-back.F4
  @app.back.11
  Scenario: 시트 안의 단추가 시트를 닫으며 페이지를 떠나면 한 번의 이동으로 앞 화면에 가고 시트의 항목이 남지 않는다
    Given /layers에서 페이지를 열고 매월 반복 시트를 열었다
    When 만들기를 누른다
    Then 시트가 닫히며 페이지를 떠나 /layers에 가고 기록 위치가 페이지를 열기 전과 같으며 뒤로 한 번이 앞 화면이다

  # canon: {"schema":1,"at":"2026-12-01T11:39:20Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:sheet-back.F5
  @app.back.12
  Scenario: 시트를 연 채 새로 고치면 시트가 없고 뒤로가기 한 번이 앞 화면으로 간다
    Given 하루에서 할 일 탭으로 와 다가오는 날 시트를 열었다
    When 새로 고치고 뒤로를 누른다
    Then 새로 고친 화면에 시트가 없고 뒤로 한 번에 하루로 간다

  # canon: {"schema":1,"at":"2026-12-01T11:39:26Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:sheet-back.F5
  @app.back.13
  Scenario: 시트 위 확인 창이 열린 채 새로 고쳐도 두 항목을 한 번에 지나 뒤로가기 한 번이 앞 화면으로 간다
    Given /layers에서 시트와 그 위의 확인 창을 열었다
    When 새로 고치고 뒤로를 누른다
    Then 층 없이 그려지고 기록 위치가 층을 열기 전과 같으며 뒤로 한 번이 앞 화면이다

  # canon: {"schema":1,"at":"2026-12-01T11:39:32Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:sheet-back.F6
  @app.back.14
  Scenario: 적던 일정 쓰기 화면의 뒤로가기는 나가기 확인 창을 열고 기록 위치와 주소가 그대로이며 한 번 더 누르면 창만 닫히고 글이 남는다
    Given 할 일 탭을 열어 이벤트 줄에 산책을 적어 이벤트 적기 화면을 열고 제목에 길을 더 적었다
    When 뒤로를 누르고 확인 창이 뜬 뒤 뒤로를 한 번 더 누른다
    Then 첫 뒤로 뒤 주소, 탭의 기록 위치, 라우터의 기록 번호가 그대로이고 둘째 뒤로가 창만 닫으며 제목은 산책길이다

  # canon: {"schema":1,"at":"2026-12-01T11:39:37Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:sheet-back.F6
  @app.back.15
  Scenario: 앱 첫 화면 바로 다음의 쓰던 화면에서 뒤로가기를 두 번 눌러도 앱이 닫히지 않는다
    Given 할 일 탭이 탭의 첫 화면이고 그 다음에 적던 이벤트 적기 화면이 있다
    When 뒤로를 두 번 누른다
    Then 앱은 이벤트 적기 화면에 남고 기록 위치가 그대로다

  # canon: {"schema":1,"at":"2026-12-01T11:39:42Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:sheet-back.F6
  @app.back.16
  Scenario: 뒤로가기 다음 나가기와 머리의 뒤로 다음 나가기는 앞 화면에 한 번에 간다
    Given 적던 이벤트 적기 화면에 있다
    When 뒤로 다음 나가기를 누르고, 다시 적어 머리의 뒤로 다음 나가기를 누른다
    Then 두 번 모두 할 일 탭에 한 번에 도착하고 기록 위치는 할 일 탭의 항목이다

  # canon: {"schema":1,"at":"2026-12-01T11:39:48Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:sheet-back.F6
  @app.back.17
  Scenario: 쓰던 화면에서 다른 탭이나 다른 줄을 눌러 확인 창이 열린 뒤 나가기를 누르면 그 탭이나 줄의 화면에 도착한다
    Given 1024px에서 적던 이벤트 적기 화면 옆에 내비게이션이 있다
    When 캘린더 탭을 눌러 확인 창이 뜨면 나가기를 누른다
    Then 확인 창이 뜨는 동안 주소는 그대로이고 나가기 뒤 캘린더에 도착하며 캘린더는 쓰기 화면 바로 다음의 마지막 항목이다

  # canon: {"schema":1,"at":"2026-12-01T11:39:52Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-impl"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:sheet-back.F7
  @app.back.18
  Scenario: 600px 이상에서 작은 창으로 선 시트도 브라우저의 뒤로가 시트만 닫는다
    Given 1024px에서 할 일 탭에 있다
    When 다가오는 날 모두 보기를 눌러 작은 창의 시트를 열고 뒤로를 누른다
    Then 시트만 닫히고 할 일 탭과 기록 위치가 그대로다

  # canon: {"schema":1,"at":"2026-12-01T12:29:06Z","actor":{"agent_id":"SheetBack","role":"implementer","session_id":"sheet-back-tab"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:sheet-back.F6
  @app.back.19
  Scenario: 쓰기 주소로 바로 연 넓은 화면에서 탭을 눌러 연 나가기 확인 창은 뒤로가기에 창만 닫히고 앱이 닫히지 않으며 다시 탭과 나가기는 그 탭에 한 항목으로 도착한다
    Given 1024px에서 이벤트 적기 화면을 주소로 바로 열어 제목에 길을 더 적었고 그 앞은 탭의 빈 페이지뿐이다
    When 캘린더 탭을 눌러 확인 창이 뜨면 뒤로를 누르고, 다시 캘린더 탭을 눌러 나가기를 누른다
    Then 확인 창은 항목 하나를 올리고 뒤로는 창만 닫아 쓰기 화면과 글이 남으며 나가기 뒤 캘린더는 쓰기 화면 바로 다음의 마지막 항목이다
