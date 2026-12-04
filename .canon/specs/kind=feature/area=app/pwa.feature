Feature: app pwa
  # canon: {"schema":1,"at":"2026-11-25T22:02:03Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-25T22:03:24Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:pwa-install.F1
  @app.pwa.01
  Scenario: 설치 정보는 이름 나봄로그와 단독 창과 초록 테마색과 PNG 아이콘 192와 512와 maskable이다
    Given 앱을 빌드했고 빌드한 설치 정보 파일과 아이콘 파일이 있다
    When 빌드한 설치 정보를 읽는다
    Then 이름은 나봄로그이고 단독 창이며 테마색은 초록이고 PNG 아이콘 192와 512와 maskable이 파일로 있고 파일의 크기가 적힌 크기와 같다

  # canon: {"schema":1,"at":"2026-11-25T22:03:25Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:pwa-install.F1
  @app.pwa.02
  Scenario: 브라우저가 설치할 수 있다고 알리지 않았거나 이미 설치한 앱에는 앱 설치가 없다
    Given 브라우저가 설치할 수 있다고 알리지 않았거나 이미 설치한 앱이다
    When 달력의 설치 안내가 어떻게 보일지 정한다
    Then 앱 설치가 보이지 않는다

  # canon: {"schema":1,"at":"2026-11-25T22:03:26Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:pwa-install.F2
  @app.pwa.03
  Scenario: iOS Safari에는 설치 순서가 보이고 안내를 닫은 것은 그 기기에 남는다
    Given iPhone의 Safari 탭이다
    When 설치 안내가 어떻게 보일지 정하고 안내를 닫는다
    Then 설치 순서의 안내가 보이고 닫은 것은 그 기기에 남으며 홈 화면 아이콘은 PNG 180이다

  # canon: {"schema":1,"at":"2026-11-25T22:03:27Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:pwa-install.F2
  @flow:pwa-install.F3
  @app.pwa.04
  Scenario: 설치한 iOS 앱 안에서는 설치 안내가 보이지 않는다
    Given iPhone의 Safari이고 같은 기기를 브라우저 탭과 홈 화면에 추가해 연 앱으로 번갈아 연다
    When 캘린더를 연다
    Then 브라우저 탭에서는 설치 방법이 보이고 홈 화면에서 연 앱에서는 설치 안내가 보이지 않으며 다시 브라우저 탭에서 열면 설치 방법이 다시 보인다

  # canon: {"schema":1,"at":"2026-11-25T22:03:28Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:pwa-install.F3
  @app.pwa.05
  Scenario: 설치한 앱은 단독 창으로 열리고 확대를 막지 않는다
    Given 앱을 빌드했고 빌드한 앱 화면과 설치 정보 파일이 있다
    When 앱 화면이 가리키는 설치 정보와 화면의 viewport 설정을 읽는다
    Then 앱 화면이 설치 정보를 가리키고 단독 창으로 열리도록 적혀 있으며 확대를 막는 설정이 없다

  # canon: {"schema":1,"at":"2026-11-25T22:03:30Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:pwa-install.F4
  @app.pwa.07
  Scenario: 서비스 워커는 앱 틀의 정적 파일만 담고 서버 경로는 담지 않는다
    Given 앱을 빌드했고 빌드한 서비스 워커가 브라우저에 설치되어 켜졌다
    When 앱 틀의 파일과 앱 화면을 열고 서버 경로를 요청하며 연결을 끊고 다시 요청한다
    Then 앱 틀의 정적 파일만 담기고 앱 틀의 파일과 앱 화면은 담은 것으로 답하며 서버 경로는 담기지 않고 네트워크로 가서 연결이 없으면 앱 틀로 대신 답하지 않고 막힌다

  # canon: {"schema":1,"at":"2026-11-25T22:03:31Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:pwa-install.F4
  @app.pwa.08
  Scenario: 읽지 못한 달은 이유와 다시 시도가 보이고 다른 사람의 지난 응답은 쓰지 않는다
    Given 연결이 없어 이번 달의 일정을 읽지 못한다
    When 달력을 연다
    Then 이유와 다시 시도가 보이고 이 기기에 남은 다른 사람의 읽기 기록은 쓰지 않는다

  # canon: {"schema":1,"at":"2026-11-27T04:10:00Z","actor":{"agent_id":"WebUI.PersonaSw","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:pwa-install.F4
  @app.pwa.09
  Scenario: 앱 화면의 스크립트가 빌드한 서비스 워커를 브라우저에 등록하고 스스로 새 빌드를 찾으며 새 서비스 워커는 페이지가 알릴 때만 켜진다
    Given 앱을 빌드했고 빌드한 앱 화면과 서비스 워커 파일이 있다
    When 앱 화면이 불러오는 스크립트와 서비스 워커 파일을 읽는다
    Then 스크립트가 브라우저의 서비스 워커 등록을 서비스 워커 파일 주소와 앱 범위로 부르고 새 빌드를 찾아 기다리는 워커에게 켜라고 알리며 서비스 워커는 메시지가 와야만 기다림을 건너뛰고 열려 있는 화면을 가로채지 않는다

  # canon: {"schema":1,"at":"2026-11-27T04:10:01Z","actor":{"agent_id":"WebUI.PersonaSw","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:pwa-install.F4
  @app.pwa.10
  Scenario: 실제 브라우저가 빌드한 앱을 설치하고 연결이 없는 새 탭에서도 앱 틀을 연다
    Given 빌드한 앱을 정적 서버로 서비스해 실제 브라우저로 두 번 열었다
    When 서버를 끄고 새 탭으로 앱 주소와 캘린더 주소를 연다
    Then 서비스 워커가 등록되어 켜졌고 두 번째 열기부터 화면을 맡으며 연결이 없어도 새 탭에 앱 틀이 그려진다

  # canon: {"schema":1,"at":"2026-11-27T12:30:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:pwa-install.F4
  @app.pwa.11
  Scenario: 로그아웃의 응답이 서비스 워커와 앱 파일을 지워도 앱이 곧바로 서비스 워커를 다시 등록해 파일을 다시 채운다
    Given 빌드한 앱을 실제 브라우저로 열어 서비스 워커가 켜졌고 앱 틀이 보관되어 있으며 서버의 로그아웃이 브라우저에 저장소를 지우라고 응답한다
    When 앱이 로그아웃을 서버에 알린다
    Then 서비스 워커가 다시 등록되어 켜지고 앱 틀이 다시 보관되어 다음 사람이 로그인하는 동안에 앱 틀이 채워진다

  # canon: {"schema":1,"at":"2026-11-29T11:22:16Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:pwa-install.F4
  @app.pwa.12
  Scenario: 서버에 더 새로운 빌드가 있으면 앱이 다시 보일 때 스스로 찾아 새 빌드로 다시 그려진다
    Given 앱이 켜져 있고 서버에 더 새로운 빌드가 있다
    When 앱이 다시 보인다
    Then 앱이 새 빌드를 찾아 켜고 화면이 다시 그려지며 더 새로운 것이 없으면 다시 그려지지 않는다

  # canon: {"schema":1,"at":"2026-11-29T11:22:20Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:pwa-install.F4
  @app.pwa.13
  Scenario: 입력칸에 쓰는 동안에는 새 빌드가 기다리고 입력칸을 떠나면 새 빌드로 바뀐다
    Given 앱이 켜져 있고 입력칸에 포커스가 있으며 서버에 더 새로운 빌드가 있다
    When 앱이 다시 보인다
    Then 새 빌드는 찾아져 기다리고 화면은 다시 그려지지 않으며 입력칸을 떠나면 새 빌드로 바뀐다

  # canon: {"schema":1,"at":"2026-11-29T11:22:23Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:pwa-install.F4
  @app.pwa.14
  Scenario: 서버가 옛 빌드를 거절하면 기다리지 않고 새 빌드를 받아 다시 그리고 되풀이해서 다시 그리지는 않는다
    Given 앱이 켜져 있고 입력칸에 포커스가 있으며 서버에 더 새로운 빌드가 있다
    When 서버가 옛 빌드를 거절한다
    Then 기다리지 않고 새 빌드로 화면이 다시 그려지고 바로 뒤에 또 거절해도 되풀이해서 다시 그리지 않는다

  # canon: {"schema":1,"at":"2026-11-29T11:42:13Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:pwa-install.F4
  @app.pwa.15
  Scenario: 빌드한 앱의 서비스 워커는 더 새로운 워커로 앱이 다시 보일 때 스스로 바뀌고 첫 설치는 화면을 다시 그리지 않는다
    Given 빌드한 앱을 실제 Chrome으로 열어 서비스 워커가 켜졌고 서버에는 바이트가 다른 새 워커 파일이 있다
    When 앱이 다시 보인다
    Then 앱이 새 워커를 찾아 켜고 화면이 다시 그려지며 기다리는 워커가 남지 않는다

  # canon: {"schema":1,"at":"2026-11-29T13:03:52Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:pwa-install.F4
  @app.pwa.16
  Scenario: 빌드의 파일이 사라진 옛 화면은 곧바로 새 빌드로 다시 그려지고 반복하지 않는다
    Given 앱이 켜져 있고 입력칸에 포커스가 있으며 서버에 더 새로운 빌드가 있다
    When 이 화면이 불러오려던 빌드의 파일이 이미 사라졌다
    Then 기다리지 않고 새 빌드로 화면이 다시 그려지고 바로 뒤에 또 그래도 되풀이해서 다시 그리지 않는다

  # canon: {"schema":1,"at":"2026-11-29T13:03:58Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:pwa-install.F4
  @app.pwa.17
  Scenario: 로그아웃으로 서비스 워커가 지워진 뒤에 새로 받은 워커도 계속 최신으로 바뀐다
    Given 앱이 켜져 있고 로그아웃으로 브라우저가 서비스 워커를 지운 뒤 앱이 서비스 워커를 새로 받았다
    When 서버에 더 새로운 빌드가 생기고 앱이 다시 보인다
    Then 앱이 새 빌드를 찾아 켜고 화면이 새 빌드로 다시 그려진다

  # canon: {"schema":1,"at":"2026-11-29T13:04:02Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:pwa-install.F4
  @app.pwa.18
  Scenario: 다른 창이 새 빌드를 켜서 이 화면의 워커가 바뀌면 입력칸을 벗어난 뒤 새 빌드로 다시 그려진다
    Given 앱이 켜져 있고 입력칸에 포커스가 있으며 다른 창이 서버의 더 새로운 빌드를 이미 켰다
    When 이 화면의 서비스 워커가 바뀐 것을 화면이 알게 된다
    Then 입력하는 동안은 화면이 다시 그려지지 않고 입력칸을 떠나면 새 빌드로 다시 그려진다

  # canon: {"schema":1,"at":"2026-12-03T14:00:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"review-followups"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:pwa-install.F4
  @app.pwa.19
  Scenario: 배포 뒤 옛 빌드의 화면을 열어 첫 스크립트가 없으면 한 번만 다시 읽고 그래도 안 되면 말한다
    Given 서버는 새 빌드로 바뀌었고 화면은 이제 없는 파일을 부르는 옛 빌드의 것이다
    When 그 화면을 연다
    Then 화면을 한 번 다시 읽어 새 빌드가 열리고
    And 다시 읽어도 옛 화면이면 "나봄로그를 열지 못했어요."와 "다시 시도"를 보이며 스스로 다시 읽지 않는다

  # canon: {"schema":1,"at":"2026-12-03T14:01:27Z","actor":{"agent_id":"QA9Fix","role":"implementer","session_id":"qa9-fix"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:pwa-install.F4
  @app.pwa.20
  Scenario: 서버는 빌드에 없는 파일에 404를 주고 앱 화면은 화면 주소를 연 탐색에만 준다
    Given 배포한 Worker의 정적 자산에는 지금 빌드의 파일만 있다
    When 빌드에 없는 스크립트와 화면이 아닌 파일을 화면이나 서비스 워커가 묻고, 화면 주소와 서버 경로를 탐색으로 연다
    Then 없는 파일은 404이고 앱 화면(HTML)이 오지 않으며
    And 화면 주소를 연 탐색에만 앱 화면이 오고 서버 경로는 탐색이어도 서버가 답하며
    And 빌드에 없는 파일을 담으려던 서비스 워커는 설치되지 않아 스크립트 자리에 HTML을 담지 않는다

  # canon: {"schema":1,"at":"2026-12-03T14:01:35Z","actor":{"agent_id":"QA9Fix","role":"implementer","session_id":"qa9-fix"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:pwa-install.F4
  @app.pwa.21
  Scenario: 사전 캐시에 스크립트 자리로 HTML이 든 기기는 다시 시도로 서비스 워커와 앱 캐시를 비우고 새로 열리며 기기에 적어 둔 것은 남는다
    Given 빌드한 앱을 실제 Chrome으로 열어 서비스 워커가 사전 캐시를 채웠고 기기 저장소에 아직 올리지 못한 기록이 있다
    And 사전 캐시에서 첫 화면이 부르는 스크립트 하나가 HTML(text/html)로 바뀌었다
    When 앱을 다시 열어 한 번 다시 읽은 뒤에도 열리지 않아 연결 탓이 아닌 말과 "다시 시도"가 보이고 "다시 시도"를 누른다
    Then 서비스 워커 등록과 앱의 캐시 저장소가 비워지고 앱이 새로 열리며 다시 받은 사전 캐시에 HTML이 든 스크립트가 없고
    And 기기 저장소(IndexedDB)의 기록은 그대로이고 화면은 스스로 거듭 다시 읽지 않는다

  # canon: {"schema":1,"at":"2026-12-03T14:20:27Z","actor":{"agent_id":"QA9Fix","role":"implementer","session_id":"qa9-fix"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:pwa-install.F4
  @app.pwa.22
  Scenario: 화면이 스스로 다시 그려져도 적는 줄에 남겨 둔 글은 그대로 있다
    Given 하루의 일정 추가 줄에 글을 적고 올리지 않았다
    When 줄을 떠나자마자 앱이 화면을 다시 그린다(새 빌드가 기다리고 있을 때, 서버가 옛 빌드를 거절했을 때처럼 기기에 남기는 중인 것이 끝나기만 기다리고)
    Then 다시 그려진 하루의 일정 추가 줄에 그 글이 그대로 있다

  # canon: {"schema":1,"at":"2026-12-03T14:20:33Z","actor":{"agent_id":"QA9Fix","role":"implementer","session_id":"qa9-fix"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:pwa-install.F4
  @app.pwa.23
  Scenario: 서버가 받은 기록은 화면이 다시 그려진 첫 프레임부터 보이고 늦게 온 읽기로 사라졌다 돌아오지 않는다
    Given 하루에 일정을 적어 서버가 받았지만 그 뒤의 읽기는 서버가 답하지 않아 기기의 읽기 사본에는 그 일정이 없다
    When 앱이 화면을 다시 그리고 새 읽기가 늦게 온다
    Then 하루의 줄이 그려진 첫 프레임부터 그 일정이 있고 새 읽기가 올 때까지 한 프레임도 빠지지 않는다

  # canon: {"schema":1,"at":"2026-12-03T19:00:19Z","actor":{"agent_id":"QA9Fix","role":"implementer","session_id":"qa9-fix"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:pwa-install.F4
  @app.pwa.24
  Scenario: 적는 줄의 글은 그 목록의 것이라 다른 날로 옮겨도 그 날 줄에 따라가지 않고 돌아오면 그 날 글이 있다
    Given 하루 화면의 오늘 일정 추가 줄은 비어 있다
    When 주 띠에서 다음 날을 눌러 그 날 줄에 글을 적고, 오늘로 돌아와 오늘 줄에 다른 글을 적고, 다시 다음 날과 오늘을 차례로 누른다
    Then 오늘로 돌아왔을 때 오늘 줄은 비어 있어 다음 날의 글이 따라오지 않고
    And 다음 날 줄에는 다음 날의 글이, 오늘 줄에는 오늘의 글이 있다

  # canon: {"schema":1,"at":"2026-12-03T19:00:28Z","actor":{"agent_id":"QA9Fix","role":"implementer","session_id":"qa9-fix"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:pwa-install.F4
  @app.pwa.25
  Scenario: 기기에 남기는 서버가 받은 기록은 그 기록이 남거나 놓일 때만 바뀌고 읽기가 올 때마다 다시 쓰지 않는다
    Given 기기가 서버가 받은 기록을 읽기 사본 옆에 남긴다
    When 서버가 기록 하나를 받고, 읽기가 오고, 기록이 놓인다
    Then 기기에는 남은 기록과 놓인 기록만 그때마다 알려지고
    And 읽기가 오는 것은 알려지지 않아 기기의 기록 줄을 다시 쓰지 않으며 남긴 것이 없는 다른 창이 다른 창의 기록 줄을 지우지 않는다

  # canon: {"schema":1,"at":"2026-12-03T19:00:35Z","actor":{"agent_id":"QA9Fix","role":"implementer","session_id":"qa9-fix"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:pwa-install.F4
  @app.pwa.26
  Scenario: 탐색이라고 말하지 않는 브라우저도 HTML을 받는 화면 주소에는 앱 화면을 받고 파일과 스크립트 요청은 여전히 404다
    Given 배포한 Worker의 정적 자산에는 지금 빌드의 파일만 있다
    When `Sec-Fetch-Mode`를 보내지 않고 HTML을 받겠다는 브라우저가 화면 주소를 열고, 화면 주소를 HEAD로 묻고, 파일과 스크립트 요청을 보낸다
    Then 화면 주소에는 앱 화면(HTML)이 오고 HEAD에도 앱 화면의 머리가 오며
    And 확장자 있는 파일, HTML을 받지 않는 요청, 스크립트나 fetch라고 말한 요청은 여전히 404다

  # canon: {"schema":1,"at":"2026-12-03T22:44:56Z","actor":{"agent_id":"QA10Fix","role":"implementer","session_id":"qa10-fix"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:pwa-install.F4
  @app.pwa.27
  Scenario: 연결이 없을 때 누른 다시 시도는 서비스 워커와 앱 파일을 두고 카드에 머물며 기다린다고 말하고 연결이 돌아오면 새로 연다
    Given 서비스 워커가 첫 스크립트 자리에 앱 화면(HTML)을 들고 있어 `나봄로그를 열지 못했어요` 카드가 떠 있고 연결이 없다
    When `다시 시도`를 누른다
    Then 카드가 그대로이고 단추는 눌린 채 옅어지며 둘째 줄이 `연결이 돌아오면 새로 열어 볼게요.`가 되고 서비스 워커와 앱 파일은 남으며
    And 연결이 돌아오면 서비스 워커와 앱 파일을 비우고 앱이 새로 열린다

  # canon: {"schema":1,"at":"2026-12-03T22:45:04Z","actor":{"agent_id":"QA10Fix","role":"implementer","session_id":"qa10-fix"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:pwa-install.F4
  @app.pwa.28
  Scenario: 다른 창이나 읽기가 쓰기를 놓아도 기기에 저장된 그 쓰기의 읽기가 그 저널 위치 전의 것이면 기기의 받은 기록 줄은 남는다
    Given 기기에 하루 일정 읽기가 저널 위치 5로 저장되어 있다
    When 서버가 저널 위치 7에서 일정 하나를 받고, 이 창의 읽기가 그 일정을 가져와 쓰기를 놓거나, 그 읽기를 갖지 않은 다른 창이 쓰기를 놓는다
    Then 기기의 받은 기록 줄은 저장된 하루 읽기가 위치 7부터 물은 것으로 바뀔 때까지 남고
    And 그 쓰기가 닿는 읽기가 기기에 없거나 그 뒤의 것이면 줄은 바로 지워진다

  # canon: {"schema":1,"at":"2026-12-03T22:45:11Z","actor":{"agent_id":"QA10Fix","role":"implementer","session_id":"qa10-fix"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:pwa-install.F4
  @app.pwa.29
  Scenario: 다시 그린 하루의 적는 줄은 그려지는 첫 프레임부터 남긴 글이 있다
    Given 하루의 일정 추가 줄에 올리지 않은 글이 있고 서버가 읽기에 답하지 않는다
    When 줄을 떠나며 앱이 스스로 다시 그려지고 새 읽기가 늦게 온다
    Then 적는 줄이 그려지는 모든 프레임에 그 글이 있고 빈 줄인 프레임이 없다

  # canon: {"schema":1,"at":"2026-12-04T00:17:48Z","actor":{"agent_id":"QA10Fix","role":"implementer","session_id":"r043-fix"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:pwa-install.F4
  @app.pwa.30
  Scenario: 앞서 읽은 적는 줄 글은 연 사람의 것이라 로그아웃이나 다른 계정 뒤에 남지 않고, 앞서 읽지 못한 줄은 다른 창이 적은 글을 받으며, 읽지 못해도 앱은 그대로 열린다
    Given 또뚱이의 기기에 하루 적는 줄의 글이 남아 있고 첫 화면 전에 앞서 읽었다
    When 로그아웃하고 다시 로그인하거나, 다른 계정으로 바꿔 그 줄에 적고 돌아오거나, 이 창이 연 뒤 다른 창이 다른 날 줄에 글을 적고 그 날을 열거나, 기기의 초안을 읽지 못한다
    Then 지운 글과 다른 계정의 글은 줄에 오지 않고
    And 다른 창이 적은 글은 그 날 줄에 오며 초안을 읽지 못해도 앱은 읽기 사본을 기다려 그대로 열린다

  # canon: {"schema":1,"at":"2026-12-04T00:17:55Z","actor":{"agent_id":"QA10Fix","role":"implementer","session_id":"r043-fix"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:pwa-install.F4
  @app.pwa.31
  Scenario: 브라우저는 연결됐다는데 서버에 닿지 않으면 다시 시도는 서비스 워커와 앱 파일을 두고 기다리다 서버가 답하면 새로 연다
    Given 서비스 워커가 첫 스크립트 자리에 앱 화면을 들고 있어 `나봄로그를 열지 못했어요` 카드가 떠 있고, 브라우저는 연결됐다고 하지만 Wi-Fi 로그인 화면이 모든 주소에 답한다
    When `다시 시도`를 누른다
    Then 카드가 그대로이고 둘째 줄이 `연결이 돌아오면 새로 열어 볼게요.`가 되며 서비스 워커와 앱 파일은 남고
    And 서버가 상태에 JSON으로 답하게 되면 스스로 지우고 앱이 새로 열린다

  # canon: {"schema":1,"at":"2026-12-04T00:18:01Z","actor":{"agent_id":"QA10Fix","role":"implementer","session_id":"r043-fix"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:pwa-install.F4
  @app.pwa.32
  Scenario: 기기의 받은 기록 줄은 그 쓰기가 닿지 않는 읽기를 저장할 때 다시 훑지 않고 읽기 보관 기한이 지나면 연 때 지워진다
    Given 기기에 하루 읽기가 쓰기 전 저널 위치로 저장되어 있어 놓은 쓰기의 받은 기록 줄이 기기에 남아 있다
    When 그 쓰기가 닿지 않는 읽기(누가 로그인했는지)를 저장하고, 따로 30일 넘게 둔 받은 기록 줄이 있는 기기에서 앱을 연다
    Then 닿지 않는 읽기의 저장은 기기의 읽기 행을 다시 훑지 않고 받은 기록 줄은 그대로이며
    And 30일 넘은 줄은 열 때 지워지고 그 쓰기는 화면에 그려지지 않는다
