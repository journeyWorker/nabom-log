Feature: app logout
  # canon: {"schema":1,"at":"2026-11-26T15:39:42Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-26T15:39:42Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:offline-cache.F8
  @flow:cloud-sync.F2
  @app.logout.01
  Scenario: 연결이 있으면 로그아웃은 올리지 못한 기록을 먼저 올리고, 모두 올라가면 묻지 않고 기기의 모든 것을 지운다
    Given 연결이 있는 기기에 아직 올리지 못한 일정이 있고 사진 파일과 그 사람의 보관 키가 기기에 남아 있다
    When 로그아웃을 누른다
    Then 버튼이 기다리는 동안 일정이 서버에 올라가고 확인 없이 로그인 화면이 열리며 기기에는 저장소와 읽기와 사진 파일과 그 사람의 보관 키가 하나도 남지 않고 화면이 기억하던 올라간 쓰기와 대기 줄도 첫 단계에서 비워진다

  # canon: {"schema":1,"at":"2026-11-26T15:39:52Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:offline-cache.F8
  @flow:cloud-sync.F2
  @flow:rejected-records.F6
  @app.logout.02
  Scenario: 올리지 못한 기록이 남으면 한 번 묻고, 지우고 로그아웃하면 기기에 아무것도 남지 않으며 그 뒤 어디에도 알리지 않는다
    Given 연결 없이 적은 일정 1개와 서버가 거절한 기록 1개가 있는 기기에서 로그아웃을 누른다
    When 올리지 못한 기록 2개가 있고 로그아웃하면 이 기기에서 지워진다는 확인에서 지우고 로그아웃을 누른다
    Then 기기에는 저장소와 읽기와 사진 파일이 남지 않고 서버 로그아웃은 연결이 돌아오면 첫 요청이며 로그인 화면과 다음에 로그인한 사람의 화면에는 앞 사람의 기록을 알리는 글도 개수 슬롯도 없고 앞 사람이 다시 로그인해도 그 기록은 돌아오지 않는다

  # canon: {"schema":1,"at":"2026-11-26T15:39:53Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F8
  @app.logout.03
  Scenario: 확인에서 취소하면 로그인한 채 기기의 아무것도 지워지지 않는다
    Given 연결 없이 적은 일정이 남은 기기에서 로그아웃을 눌러 확인이 떴다
    When 취소를 누른다
    Then 확인이 닫히고 메뉴에 그대로 있으며 쓴 일정과 읽기와 로그인 표시가 기기에 그대로 있고 서버의 로그인도 그대로다

  # canon: {"schema":1,"at":"2026-11-26T15:39:54Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F8
  @flow:cloud-sync.F2
  @app.logout.04
  Scenario: 연결이 있어도 서버가 거절하거나 받지 못하거나 오래 답하지 않아 남은 기록은 같은 확인을 거친다
    Given 연결이 있는 기기에 올리지 못한 일정이 있고 서버가 그것을 거절하거나 쓰기를 받지 못하거나 오래 답하지 않는다
    When 로그아웃을 누른다
    Then 올리려 해 본 뒤에도 남은 기록의 수로 같은 확인이 뜨고 확인하기 전에는 아무것도 지워지지 않으며 로그인 상태가 그대로다

  # canon: {"schema":1,"at":"2026-11-26T15:39:55Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F7
  @app.logout.05
  Scenario: 초대가 취소되면 묻지 않고 대기 쓰기와 거절된 기록까지 기기에서 모두 지운다
    Given 서버가 초대를 취소했다고 답하는 기기에 올리지 못한 일정이 남아 있고 사진 파일과 그 사람의 보관 키가 있다
    When 앱을 연다
    Then 초대가 취소됐다는 로그인 화면이 열리고 확인은 없으며 기기에는 저장소와 읽기와 사진 파일과 그 사람의 보관 키가 남지 않고 기록을 알리는 글도 없다

  # canon: {"schema":1,"at":"2026-11-26T15:39:56Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:offline-cache.F6
  @app.logout.06
  Scenario: 옛 단일 저장소가 있는 기기는 처음 열 때 기록을 쓴 사람별 저장소로 옮기고 옛 저장소를 지운다
    Given 두 사람의 대기 쓰기와 거절된 기록과 초안과 사진과 읽기가 한 저장소에 섞여 있는 기기가 있다
    When 연결 없이 앱을 처음 연다
    Then 각 사람의 행은 그 사람의 저장소로만 가고 옛 저장소는 기기에서 사라지며 다시 열어도 같은 행이 겹쳐 쌓이지 않고 그 사람이 로그인하면 옮겨진 쓰기가 올라간다

  # canon: {"schema":1,"at":"2026-11-26T15:39:57Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:offline-cache.F6
  @app.logout.07
  Scenario: 쓴 사람의 id가 어떤 글자를 담아도 저장소 이름은 사람마다 하나이고 서로 겹치지 않는다
    Given 서버가 주는 사람의 id는 정해진 모양이 없는 글이다
    When 영문자와 숫자로 된 id와 usr_로 시작하는 id와 구분하는 글자나 한글을 담은 id로 저장소 이름을 만든다
    Then 보통의 id는 그대로 이름에 들어가고 어떤 id도 다른 id와 같은 이름이 되지 않으며 비어 있는 id는 이름을 받지 못한다

  # canon: {"schema":1,"at":"2026-11-27T04:10:02Z","actor":{"agent_id":"WebUI.PersonaSw","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F6
  @app.logout.08
  Scenario: 이전 빌드의 탭이 옛 저장소를 붙잡고 있어도 앱은 기다리지 않고 화면을 그리고 옛 기록은 다음 열기에 옮겨진다
    Given 옛 단일 저장소가 있고 이전 빌드의 탭이 그것을 열어 둔 채 닫히지 않는다
    When 연결 없이 앱을 열고 그 탭을 닫은 뒤 다시 연다
    Then 처음 열 때는 로그인 화면이 그려지고 다른 탭이 막고 있다는 이유와 할 일이 한 줄 보이며 옛 저장소의 행은 하나도 옮겨지거나 지워지지 않고 다시 열면 그 행이 각자의 저장소로 옮겨진다

  # canon: {"schema":1,"at":"2026-11-27T04:10:03Z","actor":{"agent_id":"WebUI.PersonaSw","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F6
  @app.logout.09
  Scenario: 기기의 저장소를 여는 일이 정해진 시간 안에 끝나지 않으면 첫 화면은 기다리지 않고 그려지고 저장소가 거부해도 기다리지 않는다
    Given 기기의 저장소를 여는 일이 끝나지 않거나 거부되거나 옛 저장소가 남아 있다고 답한다
    When 첫 화면 전에 기기를 시작한다
    Then 끝나지 않으면 정해진 시간 뒤에 막혔다고 답하고 거부하면 곧바로 저장소 없는 기기로 열며 옛 저장소가 남았다고 답하면 막혔다고 알린다

  # canon: {"schema":1,"at":"2026-11-27T05:30:00Z","actor":{"agent_id":"WebUI.OfflineWrites","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F6
  @app.logout.10
  Scenario: 옛 저장소의 이동이 길어지면 앱은 기다리지 않고 마지막 사람의 저장소를 열고 그만둔 이동은 아무것도 옮기지 않으며 다음 이동은 그 사이 쓴 기록을 덮지 않는다
    Given 옛 단일 저장소의 이동이 답하지 않거나 늦게 끝나고 앱이 그 사이 연 저장소에 사람이 쓴 기록과 초안이 있다
    When 앱이 기기를 열고 그만둔 이동이 어느 단계에 있든 끝나고 그 뒤 이동을 다시 한다
    Then 정해진 시간 뒤에 막혔다고 답하며 마지막 사람의 저장소가 열리고 그만둔 이동은 옮기지도 지우지도 않으며 다음 이동은 옛 기록을 그 사이 쓴 기록보다 먼저 가는 자리에 두고 쓴 기록과 초안과 읽기 복사본을 덮지 않으며 같은 이동을 다시 해도 겹치지 않는다

  # canon: {"schema":1,"at":"2026-11-27T00:10:05Z","actor":{"agent_id":"WebUI.MultiWindow","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F6
  @app.logout.11
  Scenario: 다른 창이 저장소를 놓지 않거나 브라우저가 얼려도 로그아웃은 정해진 시간 안에 끝나고 그 사람의 기록은 기기에서 읽을 수 없게 지워지며 깨어난 창은 그 저장소를 다시 만들지 않는다
    Given 실제 브라우저에서 같은 기기의 창 셋이 사람의 저장소를 열었고 그 사람이 올리지 못한 기록이 있으며 한 창은 저장소의 삭제에 답하지 않거나 브라우저가 얼렸다
    When 다른 창에서 로그아웃하고 얼었던 창이 깨어나 앞으로 나와 저장소를 읽으려 한다
    Then 로그아웃은 정해진 시간 안에 끝나고 쥐고 있는 창의 연결로 읽어도 저장소의 표는 모두 비어 있으며 그 창이 놓으면 저장소는 지워지고 얼었던 창이 있어도 삭제는 그 창을 기다리지 않고 끝나며 깨어난 창은 지워진 저장소를 다시 만들지 않고 읽지 못한 채 끝난다

  # canon: {"schema":1,"at":"2026-11-27T00:10:06Z","actor":{"agent_id":"WebUI.MultiWindow","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:offline-cache.F6
  @app.logout.12
  Scenario: 다른 창이 저장소를 지운 뒤 이 창에서 쓰면 사람이 떠났다고 알아 기기가 가득 찼다는 말을 하지 않고 서버에 누가 로그인했는지 다시 묻는다
    Given 일정 추가 화면에 제목을 적었고 다른 창이 그 사람의 저장소를 지우고 누가 로그인했는지의 표시를 가져갔다
    When 추가를 누른다
    Then 기기가 가득 찼다는 말도 저장소가 답하지 않는다는 말도 없고 화면과 글은 그대로이며 서버에 누가 로그인했는지 다시 묻고 이 창은 저장소를 쥐고 있지 않다

  # canon: {"schema":1,"at":"2026-11-27T00:10:07Z","actor":{"agent_id":"WebUI.MultiWindow","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:offline-cache.F6
  @app.logout.13
  Scenario: 다른 창이 사람을 로그아웃하면 그 사람을 그리던 창은 누르지 않아도 그 사람을 놓고 로그인 화면을 연다
    Given 같은 기기의 두 창이 한 사람의 달력을 그리고 있고 한 창이 로그아웃해 누가 로그인했는지의 표시를 가져갔다
    When 다른 창이 그 소식을 브라우저의 저장소 알림으로 듣거나 얼려 있다가 깨어난다
    Then 그 창은 그 사람의 화면을 닫고 로그인 화면을 열며 서버에는 아무 요청도 보내지 않는다

  # canon: {"schema":1,"at":"2026-11-27T01:52:02Z","actor":{"agent_id":"WebUI.Round4B","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:offline-cache.F6
  @app.logout.14
  Scenario: 다른 창이 사람을 로그인시키면 로그인 화면에 있던 창은 누르지 않아도 서버에 누가 로그인했는지 묻고 가려던 곳이나 달력을 연다
    Given 같은 기기의 두 창이 로그인 화면에 있고 한 창이 로그인해 누가 로그인했는지의 표시를 남겼다
    When 다른 창이 그 소식을 브라우저의 저장소 알림으로 듣거나 얼려 있다가 깨어난다
    Then 그 창은 서버에 누가 로그인했는지 묻고 가려던 화면이나 달력을 열며 로그인 거절·초대 취소 화면에 있던 창은 그대로 있다
