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
  Scenario: 앱 화면의 스크립트가 빌드한 서비스 워커를 브라우저에 등록하고 새 버전은 다음에 열 때 적용된다
    Given 앱을 빌드했고 빌드한 앱 화면과 서비스 워커 파일이 있다
    When 앱 화면이 불러오는 스크립트와 서비스 워커 파일을 읽는다
    Then 스크립트가 브라우저의 서비스 워커 등록을 서비스 워커 파일 주소와 앱 범위로 부르고 서비스 워커는 메시지가 와야만 기다림을 건너뛰며 열려 있는 화면을 가로채지 않는다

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
