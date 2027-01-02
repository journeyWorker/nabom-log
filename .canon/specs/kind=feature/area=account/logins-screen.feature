Feature: account logins-screen
  # canon: {"schema":1,"at":"2027-01-01T23:56:27Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}

  # canon: {"schema":1,"at":"2027-01-01T23:56:27Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:end-other-login.F1
  @account.logins-screen.01
  Scenario: 설정의 접근 키 바로 아래에서 로그인한 기기를 열면 기기마다 이름과 두 날짜가 보이고 지금 이 기기는 맨 위에 표시되며 단추가 없다
    Given 두 기기로 로그인한 사람이 설정을 열었다
    When 접근 키 바로 아래의 로그인한 기기를 누른다
    Then 기기마다 이름, 마지막으로 쓴 날, 로그인한 날이 보이고 지금 이 기기는 맨 위에 표시가 붙으며 그 줄에는 단추가 없고 위치와 IP는 없다

  # canon: {"schema":1,"at":"2027-01-01T23:56:27Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:edge
  @flow:end-other-login.F1
  @account.logins-screen.02
  Scenario: 이름은 기기와 브라우저이고 모르는 것은 빼며 기기를 모르면 알 수 없는 기기이고 올해가 아닌 날짜에는 해를 붙인다
    Given 브라우저를 모르는 로그인, 기기를 모르는 로그인, 작년에 로그인한 로그인이 있다
    When 로그인한 기기 목록을 연다
    Then 브라우저를 모르면 기기만, 기기를 모르면 알 수 없는 기기가 보이고 올해가 아닌 날짜에는 해가 붙는다

  # canon: {"schema":1,"at":"2027-01-01T23:56:27Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F1
  @account.logins-screen.03
  Scenario: 목록을 읽지 못하면 로그인한 기기를 불러오지 못했어요와 다시 시도가 보인다
    Given 로그인 목록 읽기가 실패한다
    When 로그인한 기기 화면을 연다
    Then 로그인한 기기를 불러오지 못했어요와 다시 시도가 보이고 누르면 다시 읽는다

  # canon: {"schema":1,"at":"2027-01-01T23:56:27Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:end-other-login.F2
  @account.logins-screen.04
  Scenario: 로그아웃을 누르면 확인 창이 뜨고 거기서 로그아웃을 누르면 단추가 기다리다가 줄이 접혀 사라진다
    Given 다른 기기의 줄이 있는 목록이 열려 있다
    When 그 줄의 로그아웃을 누르고 확인 창의 로그아웃을 누른다
    Then 확인 창에 기기 이름의 제목과 두 날짜를 담은 설명, 로그아웃과 취소가 있고, 누른 뒤 줄의 단추가 기다리다가 줄이 접혀 사라진다

  # canon: {"schema":1,"at":"2027-01-01T23:56:27Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F2
  @account.logins-screen.05
  Scenario: 확인 창에서 취소를 누르면 요청이 나가지 않고 줄이 남는다
    Given 로그아웃 확인 창이 열려 있다
    When 취소를 누른다
    Then 지우기 요청이 나가지 않고 줄이 남는다

  # canon: {"schema":1,"at":"2027-01-01T23:56:27Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F2
  @account.logins-screen.06
  Scenario: 연결이 없으면 로그아웃 단추가 눌리지 않고 이유가 보이며 나중에 보내려고 담아 두지 않는다
    Given 연결이 없다
    When 로그인한 기기 목록을 보고 로그아웃을 누르려 한다
    Then 단추가 눌리지 않고 목록 아래에 연결이 없다는 말이 있으며 연결이 돌아와도 지우기 요청이 저절로 나가지 않는다

  # canon: {"schema":1,"at":"2027-01-01T23:56:27Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F2
  @account.logins-screen.07
  Scenario: 누른 뒤 연결이 끊기거나 서버가 하지 못하면 줄이 남고 그 까닭과 다음에 할 일이 보인다
    Given 다른 기기의 줄이 있는 목록이 열려 있다
    When 확인 창에서 로그아웃을 눌렀는데 연결이 끊기거나 서버가 하지 못한다
    Then 끊기면 확인하지 못했으니 남아 있으면 다시 누르라는 말이, 서버가 하지 못하면 다시 눌러 달라는 말이 목록 위에 뜨고 줄이 남는다

  # canon: {"schema":1,"at":"2027-01-01T23:56:27Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F2
  @account.logins-screen.08
  Scenario: 이미 끝난 로그인을 누르면 이미 로그아웃된 기기라고 알리고 목록을 새로 읽어 줄이 사라진다
    Given 목록의 로그인이 다른 곳에서 이미 끝났다
    When 그 줄을 로그아웃한다
    Then 이미 로그아웃된 기기라는 말이 뜨고 목록을 새로 읽어 그 줄이 사라진다

  # canon: {"schema":1,"at":"2027-01-01T23:56:27Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F2
  @account.logins-screen.09
  Scenario: 같은 자리를 빠르게 두 번 눌러도 다음 줄의 기기는 로그아웃되지 않는다
    Given 다른 기기의 줄이 둘 이상인 목록이 열려 있다
    When 로그아웃 자리와 확인 창의 로그아웃 자리를 빠르게 두 번 누른다
    Then 다음 줄의 기기는 로그아웃되지 않는다

  # canon: {"schema":1,"at":"2027-01-01T23:56:27Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:end-other-login.F2
  @account.logins-screen.10
  Scenario: 옛 알림 설정을 함께 지웠으면 줄이 접힌 뒤 목록 위에 앱을 열어 달라는 한 줄이 뜨고 화면을 떠날 때까지 남는다
    Given 지우기의 답이 unboundDropped를 참으로 준다
    When 다른 기기를 로그아웃한다
    Then 줄이 접힌 뒤 목록 위에 비 소식을 받던 다른 기기가 있으면 앱을 한 번 열어 달라는 한 줄이 뜨고 화면을 떠날 때까지 남는다

  # canon: {"schema":1,"at":"2027-01-01T23:56:27Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F2
  @account.logins-screen.11
  Scenario: 지운 옛 알림 설정이 없으면 그 한 줄은 뜨지 않는다
    Given 지우기의 답이 unboundDropped를 거짓으로 준다
    When 다른 기기를 로그아웃한다
    Then 그 한 줄은 뜨지 않는다

  # canon: {"schema":1,"at":"2027-01-01T23:56:27Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:end-other-login.F3
  @account.logins-screen.12
  Scenario: 로그아웃된 기기에서 앱을 열거나 무엇을 누르면 읽어 둔 것이 치워지고 까닭을 말하지 않는 로그인 화면이 열린다
    Given 로그아웃된 기기에 앱이 열려 있거나 닫혀 있다
    When 무엇을 누르거나 앱을 연다
    Then 읽어 둔 일기와 사진이 치워지고 로그인 화면이 열리며 다른 기기에서 로그아웃했다는 말은 없다

  # canon: {"schema":1,"at":"2027-01-01T23:56:27Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:edge
  @flow:end-other-login.F3
  @account.logins-screen.13
  Scenario: 연결이 없는 로그아웃된 기기는 읽어 둔 화면을 열고 연결되면 로그인 화면으로 간다
    Given 로그아웃된 기기에 연결이 없다
    When 앱을 열고 나중에 연결된다
    Then 읽어 둔 화면이 열리고 연결되면 로그인 화면으로 간다

  # canon: {"schema":1,"at":"2027-01-01T23:56:28Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F3
  @account.logins-screen.14
  Scenario: 올리지 못한 기록 2개와 사진 1장이 있는 채 로그아웃돼도 같은 계정으로 다시 로그인하면 셋 다 올라간다
    Given 올리지 못한 기록 2개와 사진 1장이 있는 기기가 로그아웃됐다
    When 같은 계정으로 그 기기에서 다시 로그인한다
    Then 셋 다 올라간다

  # canon: {"schema":1,"at":"2027-01-01T23:56:28Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:end-other-login.F3
  @account.logins-screen.15
  Scenario: 알림을 켜 둔 브라우저에서 앱을 열었는데 서버에 이 로그인의 구독이 없으면 한 번 다시 등록한다
    Given 알림 허락과 브라우저의 구독이 있는데 서버의 목록에 이 로그인의 구독이 없고 알림을 켠 사람의 기록이 지금 사람이거나 없다
    When 앱을 연다
    Then 알림을 한 번 다시 등록한다

  # canon: {"schema":1,"at":"2027-01-01T23:56:28Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F3
  @account.logins-screen.16
  Scenario: 알림을 켠 사람과 다른 사람이 로그인한 브라우저와 알림을 끈 브라우저는 다시 등록하지 않는다
    Given 알림을 켠 사람이 아닌 사람이 로그인한 브라우저와 알림을 끈 브라우저가 있다
    When 앱을 연다
    Then 알림을 등록하지 않는다

  # canon: {"schema":1,"at":"2027-01-01T23:56:28Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:edge
  @proof:live
  @flow:end-other-login.F3
  @account.logins-screen.17
  Scenario: 로그아웃된 기기에서 앱을 연 뒤에는 전에 본 사진의 주소를 새 탭에서 열어도 사진이 보이지 않는다
    Given 사진을 본 뒤 다른 기기에서 로그아웃된 브라우저가 있다
    When 앱을 열어 로그인 화면을 본 뒤 전에 본 사진의 주소를 새 탭에서 연다
    Then 사진이 보이지 않는다
