Feature: app offline
  # canon: {"schema":1,"at":"2026-11-26T00:53:44Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-26T00:53:44Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:offline-cache.F1
  @app.offline.01
  Scenario: 연결 없이 연 앱은 마지막으로 본 달력과 연결이 없다는 상태 슬롯을 보여 주고 그 달의 하루도 열린다
    Given 연결이 있을 때 본 달력이 기기에 남아 있다
    When 연결 없이 앱을 연다
    Then 마지막으로 본 달력이 앱 바의 연결 없음 슬롯과 함께 보이고 슬롯의 시트에 마지막으로 본 모습이라는 줄이 있고 그 달의 하루를 열면 보던 일정이 보인다

  # canon: {"schema":1,"at":"2026-11-26T00:53:45Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:offline-cache.F2
  @flow:cloud-sync.F2
  @app.offline.02
  Scenario: 연결 없이 적은 일정과 함으로 바꾼 일정은 줄에 바로 보이고 아직 올리지 못한 기록 수가 늘며 앱을 닫았다 열어도 그대로다
    Given 연결 없이 연 앱에서 오늘을 연다
    When 일정 2개를 적고 하나를 함으로 바꾼 뒤 앱을 닫았다 연다
    Then 줄이 바로 바뀌어 보이고 아직 올리지 못한 기록 3개가 보이며 닫았다 열어도 같은 줄과 수가 보인다

  # canon: {"schema":1,"at":"2026-11-26T00:53:46Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:offline-cache.F3
  @app.offline.03
  Scenario: 연결 없이 본 적 없는 달로 가면 이유와 다시 시도가 보이고 연결이 돌아온 뒤 다시 시도하면 그 달이 열린다
    Given 연결 없이 연 앱에서 본 적 없는 달이 있다
    When 그 달로 가고 연결이 돌아온 뒤 다시 시도를 누른다
    Then 빈 달이 아니라 이유와 다시 시도가 보이고 누른 뒤에는 그 달의 일정이 보인다

  # canon: {"schema":1,"at":"2026-11-26T00:53:48Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:offline-cache.F4
  @flow:cloud-sync.F2
  @app.offline.04
  Scenario: 연결이 돌아오면 연결 없이 적은 기록이 적은 순서로 올라가고 수가 사라지며 다른 기기에서 열면 보인다
    Given 연결 없이 일정 2개를 적고 하나를 함으로 바꿨다
    When 연결이 돌아온다
    Then 슬롯의 상태와 수가 사라지고 서버에 적은 순서대로 올라가 있으며 기기에 남은 것 없이 연 다른 기기에도 보인다

  # canon: {"schema":1,"at":"2026-11-26T00:53:49Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:offline-cache.F5
  @app.offline.05
  Scenario: 31일 넘게 열지 않은 기기의 앱을 열면 기기에 남은 달력이 비워지고 서버에서 다시 읽은 달력이 보인다
    Given 31일 전에 마지막으로 연 기기에 달력이 남아 있고 올리지 못한 기록은 없다
    When 연결 없이 앱을 열고 연결이 돌아온 뒤 다시 읽는다
    Then 남아 있던 달력은 보이지 않고 서버의 달력이 다시 보인다

  # canon: {"schema":1,"at":"2026-11-26T00:53:50Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:offline-cache.F6
  @app.offline.06
  Scenario: 한 계정이 로그아웃하고 다른 계정이 로그인하면 앞 계정의 달력과 일정이 연결 없이도 보이지 않는다
    Given 한 계정이 달력을 본 기기에서 로그아웃하고 다른 계정이 로그인했다
    When 연결이 있을 때와 없을 때 앱을 연다
    Then 앞 계정의 저장소는 로그아웃 때 기기에서 지워졌고 앞 계정의 일정과 숫자는 어디에도 보이지 않는다

  # canon: {"schema":1,"at":"2026-11-26T00:53:51Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:offline-cache.F7
  @app.offline.07
  Scenario: 서버가 로그인 만료나 초대 취소를 답한 뒤 연결 없이 앱을 열면 로그인 화면이 열리고 앞 사람의 달력은 보이지 않으며 쓴 기록은 로그인 만료면 그 사람의 저장소에만 남고 초대 취소면 모두 지워진다
    Given 서버가 로그인이 끝났다고 답했고 기기에는 올리지 못한 기록이 있다
    When 연결 없이 앱을 연다
    Then 로그인 화면이 열리고 앞 사람의 달력은 보이지 않으며 로그인 만료면 올리지 못한 기록은 그 사람의 저장소에만 남고 로그인 화면에는 그 기록을 알리는 글이 없으며 초대 취소면 기기에 아무것도 남지 않는다

  # canon: {"schema":1,"at":"2026-11-26T00:53:53Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:offline-cache.F8
  @app.offline.08
  Scenario: 연결 없이 로그아웃하면 달력이 비고 로그인 화면이 열리며 연결이 돌아오면 서버 로그아웃이 다른 요청보다 먼저 나간다
    Given 올리지 못한 기록이 없는 기기가 달력을 본 뒤 연결 없이 로그아웃한다
    When 로그인 화면이 열린 채 연결이 돌아온다
    Then 달력이 비고 기기에 저장소가 남지 않으며 연결이 없는 동안 요청이 나가지 않고 돌아오면 첫 요청이 서버 로그아웃이고 서버의 로그인이 끝난다

  # canon: {"schema":1,"at":"2026-11-26T01:10:40Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F1
  @app.offline.09
  Scenario: 연결 없이 본 적 없는 달로 가면 빈 달이 아니라 이유와 다시 시도가 보인다
    Given 연결 없이 연 앱에서 기기에 없는 달이 있다
    When 그 달로 간다
    Then 이유와 다시 시도가 보이고 일정이 없는 달처럼 보이지 않는다

  # canon: {"schema":1,"at":"2026-11-26T01:10:42Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F3
  @app.offline.10
  Scenario: 연결이 아직 닿지 않을 때 다시 시도를 누르면 같은 이유가 그대로 남는다
    Given 연결 없이 본 적 없는 달의 이유가 보인다
    When 연결이 아직 없는 채 다시 시도를 누른다
    Then 같은 이유와 다시 시도가 그대로 남는다

  # canon: {"schema":1,"at":"2026-11-26T01:10:43Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.11
  Scenario: 기기에 쓰지 못하면 일정 입력이 남고 저장하지 못했다는 이유가 보인다
    Given 이 기기에 쓸 수 없는 저장소가 있다
    When 일정 하나를 적는다
    Then 이 기기에 저장하지 못했다는 이유가 보이고 입력한 제목이 그대로 남으며 올릴 기록은 생기지 않는다

  # canon: {"schema":1,"at":"2026-11-26T01:10:45Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F4
  @app.offline.12
  Scenario: 서버가 이미 지운 일정을 함으로 바꾼 기록은 연결이 돌아오면 서버의 모습으로 돌아오고 반영하지 못한 기록으로 남는다
    Given 연결 없이 함으로 바꾼 일정을 서버가 그 사이 지웠다
    When 연결이 돌아온다
    Then 그 일정은 서버의 모습대로 하루에서 사라지고 반영하지 못한 기록 1개가 보인다

  # canon: {"schema":1,"at":"2026-11-26T01:10:46Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F5
  @app.offline.13
  Scenario: 올리지 못한 기록이 있으면 31일 넘게 열지 않아도 기기에 남은 달력이 비워지지 않는다
    Given 31일 전에 마지막으로 연 기기에 올리지 못한 기록이 있다
    When 연결 없이 앱을 연다
    Then 남은 달력이 그대로 보이고 올리지 못한 기록도 남아 있다

  # canon: {"schema":1,"at":"2026-11-26T01:10:47Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F6
  @app.offline.14
  Scenario: 연결 없이 로그아웃한 기기에는 다음에 로그인한 다른 계정에게도 앞 계정의 달력이 보이지 않는다
    Given 연결 없이 로그아웃한 기기에서 연결이 돌아오고 다른 계정이 로그인한다
    When 달력을 연다
    Then 앞 계정의 일정은 보이지 않고 앞 계정의 저장소는 기기에 없다

  # canon: {"schema":1,"at":"2026-11-26T01:10:48Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F7
  @app.offline.15
  Scenario: 서버의 답을 받지 못한 채 연 기기는 연결이 돌아와 로그인이 끝났다는 답을 받으면 달력이 비워지고 로그인 화면이 열린다
    Given 서버가 로그인이 끝났다고 알렸지만 연결 없이 연 기기가 앞 사람의 달력을 보고 있다
    When 연결이 돌아온다
    Then 로그인 화면이 열리고 앞 사람의 달력은 기기에서 비워지며 그 사람의 저장소에는 읽은 것이 남지 않는다

  # canon: {"schema":1,"at":"2026-11-26T01:10:49Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F8
  @app.offline.16
  Scenario: 서버 로그아웃이 끝나기 전에는 다른 요청이 나가지 않는다
    Given 연결 없이 로그아웃했고 서버의 로그아웃이 아직 끝나지 않는다
    When 연결이 돌아온 뒤 앱을 다시 연다
    Then 서버에는 로그아웃 요청만 가고 다른 요청은 나가지 않으며 서버의 로그인은 그대로다

  # canon: {"schema":1,"at":"2026-11-26T01:35:31Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:cloud-sync.F2
  @app.offline.17
  Scenario: 연결 없이 적은 일정이 남은 기기에서 로그인이 만료되면 그 기록은 그 사람의 저장소에 남아 다른 사람에게는 보내지도 보이지도 세어지지도 않고 앞 사람이 다시 로그인하면 올라간다
    Given 연결 없이 일정을 적은 첫 사람의 로그인이 연결이 돌아온 뒤 서버에서 만료됐다
    When 다른 사람이 로그인해 앱을 열고 그 사람이 로그아웃한 뒤 첫 사람이 다시 로그인한다
    Then 로그인 화면과 다른 사람의 화면에는 첫 사람의 일정도 올리지 못한 기록 수를 알리는 글도 없고 쓰기 요청은 나가지 않으며 기록은 첫 사람의 저장소에만 남아 다른 사람의 로그아웃에도 지워지지 않다가 첫 사람이 다시 로그인하면 서버에 올라가고 수가 남지 않는다

  # canon: {"schema":1,"at":"2026-11-27T05:30:01Z","actor":{"agent_id":"WebUI.OfflineWrites","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F6
  @app.offline.18
  Scenario: 이전 빌드의 탭이 옛 저장소를 붙잡은 기기에서 앱 창을 두 번째로 열어도 사람의 저장소가 열려 적은 일정이 그 저장소에 남는다
    Given 이전 빌드의 탭이 옛 저장소를 열어 둔 채 닫히지 않고 앱 창 하나가 이미 열려 그 창이 옛 저장소에 물은 것이 답 없이 남아 있다
    When 연결 없이 두 번째 창을 열어 오늘의 일정을 적는다
    Then 두 번째 창에서도 마지막 사람의 저장소가 열리고 적은 일정은 그 저장소에 올릴 기록으로 남으며 마지막으로 본 달력이 보이고 옛 저장소는 건드려지지 않고 다른 탭이 막고 있다는 이유가 한 줄 보인다

  # canon: {"schema":1,"at":"2026-11-27T05:30:02Z","actor":{"agent_id":"WebUI.OfflineWrites","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.19
  Scenario: 기기의 저장소가 답하지 않으면 쓰기는 정해진 시간 안에 이유와 할 일을 알리고 접히며 저장소가 늦게 답해도 그 기록은 생기지 않는다
    Given 일정 추가 화면에 제목을 적었고 기기의 저장소가 쓰기에 답하지 않는다
    When 추가를 누른다
    Then 5초 안에 저장소가 답하지 않는다는 이유와 열어 둔 창을 닫고 다시 하라는 할 일이 한 줄로 보이고 화면과 적은 글은 그대로 남으며 저장소가 나중에 답해도 올릴 기록이 생기지 않고 다른 창이 저장소를 쥐고 있어 쓰기가 차례를 기다리는 때에도 같다

  # canon: {"schema":1,"at":"2026-11-27T05:30:03Z","actor":{"agent_id":"WebUI.OfflineWrites","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.20
  Scenario: 기기의 저장소가 열려 있지 않은 채 쓰려 하면 사람이 아직 여기 있을 때는 이유가 보이고 사람이 떠난 뒤에는 아무 말도 하지 않는다
    Given 일정 추가 화면에 제목을 적었고 앱이 열 저장소가 열려 있지 않다
    When 추가를 누르고 그 사람이 로그아웃이나 초대 취소로 떠난 뒤 다시 누른다
    Then 처음에는 저장소가 답하지 않는다는 이유가 한 줄 보이고 화면과 글은 그대로이며 떠난 뒤에는 말 없이 접힌다

  # canon: {"schema":1,"at":"2026-11-27T05:30:04Z","actor":{"agent_id":"WebUI.OfflineWrites","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F4
  @flow:cloud-sync.F2
  @app.offline.21
  Scenario: 서버가 영영 답하지 않는 요청은 정해진 시간 뒤에 연결이 닿지 않은 것으로 끝나고 다음 시도는 새 요청이다
    Given 연결이 바뀐 뒤 서버가 답하지 않는 요청이 있고 올리지 못한 기록과 읽는 화면과 서버에 알리지 못한 로그아웃과 사진 파일이 있다
    When 올리기를 시도하고 정해진 시간이 지난 뒤 다시 시도한다
    Then 올리기는 15초에 닿지 않음으로 끝나 기록이 기기에 남고 다음 시도는 첫 요청을 기다리지 않고 같은 키의 새 요청을 보내며 읽기는 15초에 연결이 없는 것으로 끝나 사진 파일은 60초에 끝나고 답하지 않는 서버 로그아웃이 다른 요청을 붙잡지 않는다

  # canon: {"schema":1,"at":"2026-11-27T05:30:05Z","actor":{"agent_id":"WebUI.OfflineWrites","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:offline-cache.F4
  @flow:cloud-sync.F2
  @app.offline.22
  Scenario: 한 기기의 여러 창이 같은 기록을 올리려 할 때 한 창만 보내고 서버가 같은 기록을 한 번 받고 거절된 기록은 한 번만 남으며 기록은 하나도 잃지 않는다
    Given 한 기기에서 창 둘이 같은 사람의 올리지 못한 기록 20개를 적은 순서로 나눠 쓴 채 열려 있다
    When 두 창이 같은 때에 올린다
    Then 한 창은 보내고 다른 창은 다른 창이 보낸다고 알며 서버가 받은 키는 쓴 키와 같고 하나씩 적은 순서대로이며 기기에는 올리지 못한 기록도 반영하지 못한 기록도 남지 않고 보내는 창이 끝나지 않으면 다른 창이 이어받아 같은 키로 보내고 보내는 창이 없는 브라우저에서는 창마다 보내도 빠지는 기록이 없으며 서버가 거절한 기록은 두 창이 보냈어도 반영하지 못한 기록 하나로 남고 보내지 않은 창은 그 기록이 비는 것과 서버가 받은 것을 전해 듣는다

  # canon: {"schema":1,"at":"2026-11-27T05:30:06Z","actor":{"agent_id":"WebUI.OfflineWrites","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F4
  @flow:cloud-sync.F2
  @app.offline.23
  Scenario: 보내지 않는 창은 2초마다 다시 보고 보내는 창이 30초 넘게 끝내지 못하면 이어받으며 서버에 닿지 않는 동안 다시 보내는 간격은 30초를 넘지 않는다
    Given 다른 창이 올리는 중이라 이 창이 보내지 못하는 올리지 못한 기록이 있고 그 창이 멈춰 끝나지 않는다
    When 시간이 지난다
    Then 이 창은 2초마다 다시 보며 30초 동안 서버에 아무것도 보내지 않다가 그 뒤 이어받아 쓴 키로 보내고 올리던 창이 제때 놓으면 가져가지 않고 서버에 닿지 않는 동안에는 1초 2초 4초로 늘려 30초를 넘기지 않는 간격으로 다시 보낸다

  # canon: {"schema":1,"at":"2026-11-27T05:30:07Z","actor":{"agent_id":"WebUI.OfflineWrites","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F3
  @app.offline.24
  Scenario: 연결이 돌아온 뒤에도 연결 없이 실패한 읽기는 2초 4초로 늘려 30초를 넘기지 않는 간격으로 다시 읽혀 마지막으로 본 모습이라는 줄이 눌러 보지 않아도 사라진다
    Given 연결 없이 연 앱의 달력이 마지막으로 본 모습이라는 줄과 함께 보이고 연결이 돌아오는 순간 읽기가 처음 두 번 서버에 닿지 않는다
    When 연결이 돌아온다
    Then 아무것도 누르지 않아도 몇 초 안에 다시 읽혀 그 줄이 사라지고 읽기가 계속 닿지 않으면 연결이 있는 동안 간격을 늘려 다시 읽으며 서버가 거절한 읽기와 연결이 없는 동안에는 다시 읽지 않는다

  # canon: {"schema":1,"at":"2026-11-27T05:30:08Z","actor":{"agent_id":"WebUI.OfflineWrites","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:offline-cache.F2
  @app.offline.25
  Scenario: 일정 감정 사진 & 일기는 올리지 못한 기록이 있다는 말을 머리나 일정 추가 줄에 이미 있는 자리에서 하고 그 말이 오가도 아래 내용이 밀리지 않는다
    Given 연결 없이 연 앱의 하루에서 일정을 적고 감정을 바꾸고 사진을 뗐다
    When 연결이 돌아와 올라간다
    Then 말은 일정 추가 줄 옆과 감정 머리와 사진 & 일기 머리에서 보이고 올라가면 그 자리는 비어 남으며 각 구역과 그 아래 구역이 시작하는 자리는 연결이 없을 때와 올라간 뒤가 같고 말은 잘리지 않는다

  # canon: {"schema":1,"at":"2026-11-27T05:30:09Z","actor":{"agent_id":"WebUI.OfflineWrites","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F6
  @flow:cloud-sync.F2
  @app.offline.26
  Scenario: 실제 브라우저에서 이전 빌드의 탭이 옛 저장소를 붙잡고 있어도 앱 창들은 제때 저장소를 열어 쓰고 한 창만 보내며 기록은 하나도 잃지 않는다
    Given 실제 브라우저의 한 탭이 옛 단일 저장소를 열어 둔 채 놓지 않고 앱 창 둘이 그 뒤에 열렸다
    When 두 창이 저장소를 열어 기록 30개를 나눠 적고 같은 때에 올리고 한 창이 올리다 서버가 답하지 않아 멈추면 다른 창이 이어받는다
    Then 두 창 모두 막혔다는 답으로 정해진 시간 안에 저장소를 열고 적은 기록은 제때 기기에 남으며 브라우저의 잠금으로 한 창만 보내고 다른 창은 다른 창이 보낸다고 알고 서버가 받은 키는 쓴 키와 같고 하나씩이며 기기에는 올리지 못한 기록도 반영하지 못한 기록도 남지 않고 멈춘 창에서 가져간 창이 같은 키로 한 번 더 보낸다

  # canon: {"schema":1,"at":"2026-11-27T00:10:00Z","actor":{"agent_id":"WebUI.MultiWindow","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F6
  @flow:cloud-sync.F2
  @app.offline.27
  Scenario: 브라우저가 얼린 창은 기기 저장소의 연결을 쥐지 않아 다른 창이 저장소의 새 버전을 요청해도 다른 창들의 쓰기가 막히지 않는다
    Given 실제 브라우저에서 같은 기기의 창 셋이 기기 저장소를 열어 두었고 그중 한 창의 화면은 올리지 못한 기록 수를 그리고 있으며 그 창을 브라우저가 얼렸다
    When 다른 창이 저장소의 새 버전을 요청하고 남은 창들이 일정을 적은 뒤 얼었던 창이 깨어나 앞으로 나온다
    Then 요청은 막혔다는 말도 기다림도 없이 이뤄지고 남은 창들의 쓰기는 정해진 시간 안에 기기에 남으며 깨어난 창은 저장소를 스스로 다시 열어 그사이 적힌 기록 수를 그린다

  # canon: {"schema":1,"at":"2026-11-27T00:10:01Z","actor":{"agent_id":"WebUI.MultiWindow","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:offline-cache.F6
  @flow:cloud-sync.F2
  @app.offline.28
  Scenario: 다른 탭 뒤에 있는 창은 다른 창이 써도 기기 저장소를 읽지 않고 앞으로 나오면 그사이 적힌 기록을 읽어 그린 뒤 다시 듣는다
    Given 같은 기기에서 창 하나가 다른 탭 뒤에 있고 그 창의 화면이 올리지 못한 기록 수를 그리고 있다
    When 다른 창이 기록 10개를 적고 뒤에 있던 창이 앞으로 나온 뒤 다른 창이 하나를 더 적는다
    Then 뒤에 있는 동안 그 창이 저장소에 시작한 읽기는 없고 그 창의 화면은 앞으로 나오면 올리지 못한 기록 10개를 그리며 이어 적은 하나도 아무것도 묻지 않아도 11개로 그린다

  # canon: {"schema":1,"at":"2026-11-27T00:10:02Z","actor":{"agent_id":"WebUI.MultiWindow","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F6
  @flow:cloud-sync.F2
  @app.offline.29
  Scenario: 보내는 창이 기기 저장소를 읽지 못하면 정해진 시간 뒤 보내기를 접고 보내는 잠금을 놓으며 저장소가 열리면 다른 창이 같은 기록을 보낸다
    Given 실제 브라우저에서 한 창이 저장소의 연결을 놓지 않은 채 있고 다른 창이 저장소의 새 버전을 요청해 기다리며 보내는 창은 올리지 못한 기록 3개를 읽으려 한다
    When 보내는 창이 올리려 하고 그 뒤 연결을 쥔 창이 놓고 다른 창이 올린다
    Then 보내는 창은 정해진 시간 뒤 저장소가 답하지 않아 올리지 못했다고 끝내고 보내는 잠금은 놓여 있으며 연결이 놓인 뒤 다른 창이 3개를 서버에 한 번씩 보내고 기기에는 올리지 못한 기록도 반영하지 못한 기록도 남지 않는다

  # canon: {"schema":1,"at":"2026-11-27T00:10:03Z","actor":{"agent_id":"WebUI.MultiWindow","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:offline-cache.F6
  @app.offline.30
  Scenario: 앱은 실행 중에 기기 저장소의 버전을 올리지 않고 응답하는 창이 새 버전을 요청하거나 모양이 달라도 다른 창은 막히지 않는다
    Given 앞선 빌드가 만든 모양 그대로의 사람별 저장소가 있고 같은 기기에서 창 셋이 그 저장소를 열며 한 창은 표를 더한 새 버전을 다른 때에는 같은 버전 번호에 색인을 더한 모양을 선언해 연다
    When 그 창이 저장소를 열고 다른 창들이 쓰고 읽는다
    Then 쓰기와 읽기는 막힘 없이 끝나고 몇 개의 창이 열어도 앱이 연 저장소는 처음 만든 버전 그대로이며 모양이 다르다는 Dexie의 말은 나오지 않는다

  # canon: {"schema":1,"at":"2026-11-27T00:10:04Z","actor":{"agent_id":"WebUI.MultiWindow","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:offline-cache.F6
  @flow:cloud-sync.F2
  @app.offline.31
  Scenario: 이전 빌드의 탭이 옛 저장소를 붙잡은 기기에서 탭 둘과 앱 창이 같은 때에 써도 한 창만 보내고 서버가 모든 기록을 한 번씩 받으며 하나도 잃지 않는다
    Given 실제 브라우저에서 이전 빌드의 탭이 옛 단일 저장소를 놓지 않고 탭 둘과 앱 창이 그 뒤에 열렸다
    When 세 창이 같은 때에 기록 12개씩 적고 앱 창이 올리는 동안 다른 두 창이 지켜본다
    Then 세 창 모두 저장소가 막혔다는 말과 함께 열리고 기록 36개가 모두 기기에 남으며 다른 두 창은 다른 창이 보낸다고 알고 서버가 받은 키는 쓴 키와 같고 하나씩이며 지켜본 창은 올리지 못한 기록이 비는 것과 서버가 받은 것을 전해 듣고 기기에는 올리지 못한 기록도 반영하지 못한 기록도 남지 않는다

  # canon: {"schema":1,"at":"2026-11-27T01:52:00Z","actor":{"agent_id":"WebUI.Round4B","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:offline-cache.F6
  @flow:cloud-sync.F2
  @app.offline.32
  Scenario: 한 기기의 여러 창이 읽기를 기기에 남길 때 읽기마다 더 늦게 읽은 쪽이 남아 뒤처진 창이 나중에 저장해도 다른 창이 쓰기 뒤에 읽은 값을 옛 값으로 덮지 않는다
    Given 같은 기기에서 한 창은 일정이 안함이던 때의 읽기를 쥐고 그 뒤 다른 창이 그 일정을 함으로 바꿔 서버가 받았고 그 창이 다시 읽어 기기에 남겼다
    When 뒤처진 창이 자기 캐시를 기기에 저장한 뒤 앱을 연결 없이 다시 연다
    Then 기기의 복사본에는 함으로 읽은 쪽이 남고 연결 없이 연 오늘 화면의 그 줄은 함이며 한 창만 가진 읽기는 지워지지 않고 30일 넘은 읽기는 버려지며 읽을 수 없거나 다른 계약 버전의 복사본은 합치지 않는다

  # canon: {"schema":1,"at":"2026-11-27T01:52:01Z","actor":{"agent_id":"WebUI.Round4B","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:offline-cache.F6
  @app.offline.33
  Scenario: 앱이 뒤로 가거나 떠나는 순간에는 저장 간격을 기다리지 않고 지금까지 읽은 것을 바로 기기에 남긴다
    Given 방금 기기에 저장했고 그 뒤 읽기가 하나 더 들어왔으며 다음 저장까지 1초가 남아 있다
    When 창이 숨겨지거나 페이지가 떠난다
    Then 0.5초 안에 그 읽기가 기기의 복사본에 있다

  # canon: {"schema":1,"at":"2026-11-29T12:16:24Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.34
  Scenario: 연결 없이 일기를 끊어 적어도 기기에는 일기 쓰기 하나만 남고 연결이 돌아오면 요청 하나가 간다
    Given 연결이 끊긴 기기에서 일기 칸에 있다
    When 생각하느라 쉬어 가며 네 번에 나눠 적는다
    Then 기기의 보내지 않은 쓰기는 일기 하나이고 머리는 기록 1개라고 하며 연결이 돌아오면 일기를 올리는 요청이 하나 간다

  # canon: {"schema":1,"at":"2026-11-29T12:16:28Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.35
  Scenario: 옛 앱이 줄줄이 남긴 같은 글의 쓰기는 앱을 열 때 하나로 합쳐지고 머리는 기록 하나로 센다
    Given 앞선 앱이 같은 날 일기 쓰기 38개와 한 줄 쓰기 하나를 기기에 남겨 두었다
    When 앱을 연다
    Then 일기 쓰기는 마지막 하나만 남고 한 줄 쓰기는 그대로이다

  # canon: {"schema":1,"at":"2026-11-29T12:16:31Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:offline-cache.F2
  @app.offline.36
  Scenario: 적다 만 글은 기기에 초안 하나로 남아 앱을 닫았다 열어도 돌아온다
    Given 연결이 끊긴 기기에서 일기를 적다가 쉬었다
    When 앱을 닫았다 다시 연다
    Then 그 글의 초안은 기기에 하나뿐이었고 일기 칸에 적던 글이 그대로 돌아온다

  # canon: {"schema":1,"at":"2026-11-29T12:16:34Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:offline-cache.F2
  @app.offline.37
  Scenario: 칸을 떠나면 입력이 쉬기를 기다리지 않고 바로 기록 하나로 적힌다
    Given 한 줄 칸에 글을 적었다
    When 다른 곳으로 포커스를 옮긴다
    Then 1.5초를 기다리지 않고 한 줄 쓰기가 기기에 하나 생긴다

  # canon: {"schema":1,"at":"2026-11-29T13:11:32Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.38
  Scenario: 이 빌드가 모르는 operation의 쓰기는 지우지 않고 보내기를 멈춰 새 빌드가 이어서 보낸다
    Given 기기의 아웃박스에 이 빌드가 모르는 이름의 쓰기가 맨 앞에 있다
    When 보내기를 한다
    Then 행은 그대로 있고 적용됐다고 알리지 않으며 보내기는 지원하지 않음으로 멈춘다

  # canon: {"schema":1,"at":"2026-11-29T13:11:37Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.39
  Scenario: 사진 파일은 첨부가 서버에 반영된 뒤에만 기기에서 지운다
    Given 사진 첨부가 올라갔지만 첨부 요청은 서버에 닿지 않았다
    When 보내기를 하고 다시 한다
    Then 첫 번째에는 사진 파일이 기기에 남고 첨부가 반영된 두 번째에 행과 함께 지워진다

  # canon: {"schema":1,"at":"2026-11-29T13:11:41Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.40
  Scenario: 거절된 사진 첨부는 사진 파일을 남겨 두고 다시 보내거나 치울 때 함께 정리된다
    Given 서버가 사진 첨부를 거절했다
    When 기록을 다시 보내거나 치운다
    Then 거절된 기록 동안 사진 파일이 남고 다시 보내면 첨부되고 치우면 사진 파일도 함께 사라진다

  # canon: {"schema":1,"at":"2026-11-29T13:11:45Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.41
  Scenario: 기기에서 읽지 못하는 행은 따로 떼어 두고 뒤의 쓰기가 계속 가며 기기 전체가 실패해도 보내기가 거부로 끝나지 않는다
    Given 쓰기 하나가 이 기기에서 만들 수 없는 값이고 그 뒤에 보통 쓰기가 있다
    When 보내기를 한다
    Then 앞의 것은 읽지 못함으로 거절 목록에 가고 뒤의 것은 서버에 가며 기기 저장소가 통째로 실패하면 보내기는 다시 시도할 멈춤으로 끝나고 PostHog가 듣는다

  # canon: {"schema":1,"at":"2026-11-29T13:11:49Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.42
  Scenario: 서버가 누구인지 답하지 못하면(5xx) 마지막 사람의 화면을 유지하고 401만 로그인으로 보낸다
    Given 서버가 누구인지 묻는 요청에 일시 오류로 답한다
    When 앱을 연다
    Then 마지막 사람의 캘린더가 열리고 로그인으로 가지 않으며 401이면 로그인이 열린다

  # canon: {"schema":1,"at":"2026-11-29T13:11:53Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.43
  Scenario: 화면을 그리다 예외가 나면 또뚱이 말투의 안내와 다시 시도와 처음으로가 보인다
    Given 성장 화면이 그리다가 예외를 던진다
    When 성장 탭을 연다
    Then 또뚱이 말투의 안내와 다시 시도와 처음으로가 보이고 예외의 글은 보이지 않으며 처음으로가 하루를 연다

  # canon: {"schema":1,"at":"2026-11-29T13:11:56Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.44
  Scenario: 파일 받기와 보내기는 크기에 비례한 시간 안에 끝나고 사람이 멈추면 멈춘 그대로이다
    Given 서버가 답하지 않거나 몸이 중간에 멈춘다
    When 파일을 받거나 글을 올린다
    Then 답은 30초 몸은 크기에 비례한 시간 뒤 닿지 않음으로 끝나고 사람이 멈추면 멈춘 그대로 끝난다

  # canon: {"schema":1,"at":"2026-11-29T13:12:00Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.45
  Scenario: 사진 받기는 실패한 사진부터 이어 하고 그만두기로 멈출 수 있으며 복원은 멈춤을 올리기에 전하고 다시 해 보라는 답은 거절로 세지 않는다
    Given 사진 받기가 다섯 장 가운데 셋째에서 실패했다
    When 다시 누르거나 그만두기를 누른다
    Then 가져온 사진은 남아 셋째부터 이어지고 그만두기는 진행 중인 요청을 끝내며 복원은 다시 해 보라는 답을 거절로 세지 않는다

  # canon: {"schema":1,"at":"2026-11-29T13:12:04Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.46
  Scenario: 서버에 닿지 않을 때 다음 시도의 타이머는 하나이고 기다림은 시도마다 한 번 두 배가 되며 모두 보내기는 시간이 지나면 묻기를 멈춘다
    Given 서버에 닿지 않는 상태에서 보내기가 여러 번 불렸다
    When 시간이 흐른다
    Then 다음 시도의 타이머는 하나이고 기다림은 한 번에 한 번씩 두 배가 되며 모두 보내기는 시간이 지나면 다시 묻지 않는다

  # canon: {"schema":1,"at":"2026-11-29T13:12:07Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:offline-cache.F2
  @app.offline.47
  Scenario: 자동 저장은 저장하는 사이에 적은 글의 초안을 지우지 않고 저장하지 못한 글은 곧바로 초안으로 남긴다
    Given 자동 저장 글의 저장이 끝나기 전에 다른 글을 적었거나 저장이 기기에 남지 않았다
    When 저장이 끝난다
    Then 적은 글의 초안은 지워지지 않고 남지 않은 글은 곧바로 초안으로 남는다
