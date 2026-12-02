Feature: app layout
  # canon: {"schema":1,"at":"2026-11-28T05:00:01Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-28T05:00:02Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:adaptive-layout.F1
  @app.layout.01
  Scenario: 폭 412px 창은 한 단이고 탭 막대가 아래에 있다
    Given 폭 412px 높이 915px의 창이다
    When 화면을 연다
    Then 창의 구간은 좁음이고 한 단이며 탭은 아래에 떠 있는 막대다

  # canon: {"schema":1,"at":"2026-11-28T05:00:03Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:adaptive-layout.F1
  @app.layout.02
  Scenario: 폰을 가로로 들어 높이가 480px 미만이면 폭이 넓어도 한 단이고 내비게이션이 옆에 있다
    Given 폭 915px 높이 412px의 창이다
    When 화면을 연다
    Then 한 단이고 탭은 옆 내비게이션에 서며 선 탭은 그대로다

  # canon: {"schema":1,"at":"2026-11-28T05:00:04Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:adaptive-layout.F2
  @app.layout.03
  Scenario: 폭 802px에서는 두 단이 반씩이고 창의 가장자리와 단 사이가 24px이며 글 줄은 560px에서 멈추고 탭 막대는 아래에 남는다
    Given 폭 802px 높이 1000px의 창에 두 단 틀을 놓는다
    When 틀을 본다
    Then 두 단이 반씩 차지하고 단마다 따로 스크롤되며 한 단 안의 줄은 560px를 넘지 않고 탭은 막대다

  # canon: {"schema":1,"at":"2026-11-28T05:00:05Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:adaptive-layout.F2
  @app.layout.04
  Scenario: 높이가 480px 미만인 창은 두 단으로 나누지 않는다
    Given 폭 700px 높이 400px의 창과 폭 1300px 높이 470px의 창이다
    When 창의 단을 읽는다
    Then 둘 다 한 단이고 탭은 옆 내비게이션이다

  # canon: {"schema":1,"at":"2026-11-28T05:00:06Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:adaptive-layout.F2
  @app.layout.05
  Scenario: 폭 840px부터 오른쪽 단은 360에서 400px이고 1200px부터 단이 셋이며 왼쪽 단은 320px다
    Given 폭 1100px의 창과 폭 1280px의 창이다
    When 창의 단을 읽고 세 단 틀을 놓는다
    Then 1100px는 두 단이고 1280px는 세 단이며 왼쪽 단은 1200px 미만에서 그려지지 않는다

  # canon: {"schema":1,"at":"2026-11-28T05:00:07Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:adaptive-layout.F3
  @app.layout.06
  Scenario: 폭 1,024px에서는 탭 막대 대신 왼쪽에 옆 내비게이션이 있고 내용은 그 오른쪽에서 시작한다
    Given 폭 1024px의 창이다
    When 성장 탭을 연다
    Then 옆 내비게이션 하나만 있고 탭 막대는 없으며 화면은 옆 내비게이션의 오른쪽에서 시작한다

  # canon: {"schema":1,"at":"2026-11-28T05:00:08Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:adaptive-layout.F3
  @app.layout.07
  Scenario: 1,024px에서 768px로 돌려도 선 탭이 바뀌지 않고 바뀌는 것은 200ms에 보인다
    Given 폭 1024px에서 할 일 탭을 연다
    When 창을 768px로 돌린다
    Then 탭 막대가 서고 켜진 탭과 주소는 그대로이며 바뀜은 200ms에 나타나고 움직임을 줄이면 바로 바뀐다

  # canon: {"schema":1,"at":"2026-11-28T05:00:09Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:adaptive-layout.F3
  @app.layout.08
  Scenario: 설정의 톱니는 옆 내비게이션 맨 아래에 있고 머리에 한 번 더 그리지 않는다
    Given 성장 탭을 폭 390px로 열고 1024px로 넓힌다
    When 톱니를 찾는다
    Then 좁은 창에서는 머리에 있고 넓은 창에서는 옆 내비게이션 안에 하나만 있다

  # canon: {"schema":1,"at":"2026-11-28T05:00:10Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:adaptive-layout.F4
  @app.layout.09
  Scenario: 넓은 화면에서 시트를 여는 것을 누르면 폭 360px의 작은 창이 뜨고 손잡이가 없다
    Given 폭 1280px의 창에서 일정 상세의 미루기를 누른다
    When 뜬 것을 본다
    Then 폭을 다 채운 시트가 아니라 360px의 작은 창이고 놓인 자리가 스타일에 전해진다

  # canon: {"schema":1,"at":"2026-11-28T05:00:11Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:adaptive-layout.F4
  @app.layout.10
  Scenario: 작은 창은 누른 것을 가리지 않는 쪽에 서고 창의 가장자리에서 24px 안으로 들어가지 않으며 누른 것이 없으면 가운데 아래에 선다
    Given 누른 것의 자리가 여러 곳에 있다
    When 작은 창의 자리를 구한다
    Then 오른쪽에 자리가 있으면 오른쪽, 없으면 왼쪽, 그래도 없으면 가운데이고 위쪽 절반이면 위에서 아래로 아래쪽 절반이면 아래에서 위로 서며 누른 것이 없으면 가운데 아래다

  # canon: {"schema":1,"at":"2026-11-28T05:00:12Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:adaptive-layout.F5
  @app.layout.11
  Scenario: 600px 이상의 창에서 성장 탭의 설정은 가운데 대화상자이고 폭 560px, 높이 창의 80%까지이며 뒤는 어두워지고 눌리지 않고 840px부터 옆 내비게이션은 눌린다
    Given 폭 1280px의 창에서 성장 탭의 톱니를 누른다
    When 뜬 것을 본다
    Then 가운데 대화상자가 있고 뒤의 화면은 눌리지 않으며 스크림은 옆 내비게이션 오른쪽에서 시작해 옆 내비게이션은 눌리고 초점은 대화상자의 이름에 있다

  # canon: {"schema":1,"at":"2026-11-28T05:00:13Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:adaptive-layout.F5
  @app.layout.12
  Scenario: Esc를 누르면 대화상자가 닫히고 초점이 톱니로 돌아간다
    Given 가운데 대화상자가 떠 있다
    When Esc를 누른다
    Then 성장 탭으로 돌아가고 초점은 톱니에 있으며 내비게이션이 다시 눌린다

  # canon: {"schema":1,"at":"2026-11-28T05:00:14Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:adaptive-layout.F5
  @app.layout.13
  Scenario: 좁은 창에서는 같은 화면이 한 화면이고 Esc가 닫지 않는다
    Given 폭 390px의 창에서 설정을 연다
    When Esc를 누른다
    Then 설정이 그대로 열려 있다

  # canon: {"schema":1,"at":"2026-11-28T05:00:15Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:adaptive-layout.F5
  @app.layout.14
  Scenario: 전체 화면으로 들어가던 양식은 600px부터 가운데 대화상자가 되고 같은 요소의 스타일만 다르다
    Given 폭 390px에서 루틴 추가를 연다
    When 페이지의 스타일을 읽는다
    Then 같은 페이지 요소가 600px부터 어두운 바탕 위의 가운데 창이다

  # canon: {"schema":1,"at":"2026-11-28T05:00:16Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:adaptive-layout.F6
  @app.layout.15
  Scenario: 펼치거나 접어도 적던 글과 커서가 그대로이고 입력칸은 같은 요소다
    Given 루틴 추가에서 이름을 적고 커서를 두었다
    When 창을 1280px로 펼치고 다시 접는다
    Then 입력칸은 같은 요소이고 글과 커서와 초점이 그대로다

  # canon: {"schema":1,"at":"2026-11-28T05:00:17Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:adaptive-layout.F6
  @app.layout.16
  Scenario: 곁단에 열어 둔 것은 접으면 한 단을 차지하고 열린 것이 없으면 곁단은 그려지지 않는다
    Given 곁단에 무언가 열린 틀과 아무것도 열리지 않은 틀이다
    When 좁은 창의 모습을 읽는다
    Then 열린 틀은 곁단이 한 화면이고 닫힌 틀은 가운데 단만 있다

  # canon: {"schema":1,"at":"2026-11-28T05:00:18Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:adaptive-layout.F6
  @app.layout.17
  Scenario: 접고 펼쳐도 고른 날과 선 탭이 그대로이고 하루 화면은 같은 요소다
    Given 하루 탭에서 다른 날을 연다
    When 창을 펼치고 접는다
    Then 같은 날의 화면이 같은 요소로 있고 주소와 탭이 그대로다

  # canon: {"schema":1,"at":"2026-11-28T05:00:19Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:adaptive-layout.F1
  @app.layout.18
  Scenario: 홈 화면 설치 안내는 첫 화면인 하루 탭에 있고 캘린더에는 없다
    Given 아이폰의 Safari 탭이다
    When 캘린더와 하루 탭을 차례로 연다
    Then 캘린더에는 안내가 없고 하루 탭에는 설치 방법 버튼이 있다

  # canon: {"schema":1,"at":"2026-12-02T10:42:16Z","actor":{"agent_id":"Fix027","role":"implementer","session_id":"review-027"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:adaptive-layout.F5
  @app.layout.19
  Scenario: 840px부터 감정 관리와 그 위 감정 양식이 떠 있어도 스크림은 옆 내비게이션 오른쪽에서 시작하고 옆 내비게이션의 탭이 한 번에 눌린다
    Given 1440×900 창에서 감정 관리가 가운데 대화상자로 떠 있고 그 위에 감정 하나의 양식을 연다
    When 아무것도 바꾸지 않고 옆 내비게이션의 성장 탭 자리를 누른다
    Then 스크림이 옆 내비게이션을 덮지 않아 누른 곳이 성장 탭이고 한 번에 성장 탭으로 가며 700px 창에서는 아래 탭 막대가 스크림 아래라 눌리지 않는다

  # canon: {"schema":1,"at":"2026-12-03T09:00:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r3"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:adaptive-layout.F5
  @app.layout.20
  Scenario: 감정 관리 위에 감정 고치기를 열어도 어두운 막은 한 장이다
    Given 1440×900 창에서 감정 관리가 가운데 대화상자로 떠 있다
    When 감정 하나의 고치기 양식을 연다
    Then 스크림은 하나이고 그 스크림이 아래의 감정 관리 대화상자를 덮는다

  # canon: {"schema":1,"at":"2026-12-03T14:10:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"review-followups"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:adaptive-layout.F5
  @app.layout.21
  Scenario: 어두운 테마에서 겹친 대화상자는 저마다 가장자리가 보인다
    Given 1440×900 어두운 테마 창에서 감정 관리 대화상자 위에 감정 고치기 양식이 열려 있다
    When 두 대화상자를 본다
    Then 막 아래의 감정 관리와 그 위의 양식 모두 틀에 테두리 역할 색의 1px 가장자리가 있다
