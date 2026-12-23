Feature: account login
  # canon: {"schema":1,"at":"2026-11-25T14:48:50Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}

  # canon: {"schema":1,"at":"2026-11-25T14:48:50Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:google-login.F1
  @account.login.01
  Scenario: 초대받은 인증된 Google 계정이 가입하고 whoami가 그 사람을 답한다
    Given 초대된 인증된 Google 계정이 있다
    When 그 계정으로 처음 로그인한다
    Then 계정이 만들어지고 whoami가 그 사람의 id를 답한다

  # canon: {"schema":1,"at":"2026-11-25T14:48:50Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:google-login.F2
  @account.login.02
  Scenario: 초대에 없는 이메일은 가입하지 못하고 계정이 만들어지지 않는다
    Given 초대에 없는 이메일의 Google 계정이 있다
    When 그 계정으로 가입을 시도한다
    Then 가입이 거절되고 계정이 만들어지지 않는다

  # canon: {"schema":1,"at":"2026-11-25T14:48:51Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:google-login.F2
  @account.login.03
  Scenario: 인증되지 않은 이메일은 초대돼 있어도 거절된다
    Given 초대되어 있지만 인증되지 않은 이메일이다
    When 그 이메일로 가입을 시도한다
    Then 거절되고 계정이 만들어지지 않는다

  # canon: {"schema":1,"at":"2026-11-25T14:48:51Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:google-login.F4
  @account.login.04
  Scenario: 로그인이 없거나 끝난 요청은 401로 거절된다
    Given 로그인이 없거나 끝난 요청이다
    When 본문이 잘못됐어도 /v1을 부른다
    Then 401이고 error.code가 AUTH_REQUIRED나 AUTH_EXPIRED다

  # canon: {"schema":1,"at":"2026-11-25T14:48:51Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:google-login.F4
  @account.login.05
  Scenario: 초대를 취소하면 그 사람의 다음 요청은 403 MEMBER_DENIED다
    Given 초대로 가입한 사람이 로그인돼 있다
    When 운영자가 그 초대를 취소하고 그 사람이 다음 요청을 보낸다
    Then 403 MEMBER_DENIED이고 다시 초대하면 다시 들어온다

  # canon: {"schema":1,"at":"2026-11-25T18:03:41Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:google-login.F7
  @account.login.06
  Scenario: 로그아웃하면 세션이 끝나고 브라우저가 지킨 캐시와 저장소를 비우라고 알린다
    Given 로그인한 사람이 있다
    When 로그아웃한다
    Then 세션이 끝나고 응답이 캐시와 저장소를 비우라고 알린다

  # canon: {"schema":1,"at":"2026-11-25T18:03:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:google-login.F7
  @account.login.07
  Scenario: POST가 아닌 로그아웃 요청은 거절되고 아무것도 비우라고 하지 않는다
    Given 로그인한 사람이 있다
    When POST가 아닌 방법으로 로그아웃을 요청한다
    Then 거절되고 비우라는 알림도 없고 로그인은 그대로다

  # canon: {"schema":1,"at":"2026-11-25T22:03:20Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:google-login.F6
  @account.login.08
  Scenario: 운영자가 아닌 사람의 메뉴에는 초대가 없다
    Given 초대된 사람이 로그인해 있고 운영자 목록에는 없다
    When 메뉴를 연다
    Then 초대 항목이 없고 운영자라면 초대 항목이 있다

  # canon: {"schema":1,"at":"2026-11-26T01:32:43Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:google-login.F1
  @account.login.09
  Scenario: Google에서 돌아왔는데 초대받은 계정이 아니면 로그인 화면이 이유를 말하고 다른 계정으로 로그인하는 길만 보인다
    Given 로그인하지 않은 기기이고 Google이 초대받지 않은 계정이라 거절해 돌아온 주소가 열려 있다
    When 로그인 화면을 보고 다른 계정으로 로그인을 누른다
    Then 초대된 계정이 아니라는 이유와 다음 행동이 보이고 Google로 로그인 버튼 대신 다른 계정으로 로그인만 있으며 누르면 로그인 요청이 나가고 어느 캘린더도 열리지 않는다

  # canon: {"schema":1,"at":"2026-11-26T01:32:44Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:google-login.F3
  @account.login.10
  Scenario: 로그인한 사람이 앱을 닫았다 다시 열면 로그인 화면 없이 캘린더가 열린다
    Given 서버가 로그인한 사람으로 아는 사람이 앱을 한 번 열어 캘린더를 보았다
    When 앱을 닫았다 다시 연다
    Then 로그인 화면 없이 캘린더가 열리고 로그인 요청은 나가지 않는다 (로그인이 남는 것은 이 서버 대역의 기억이라 기기의 cookie 30일은 증명하지 않는다)

  # canon: {"schema":1,"at":"2026-11-26T01:32:46Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:google-login.F3
  @account.login.11
  Scenario: 서버가 그 사람을 더는 로그인한 것으로 알지 못하면 다음 열기는 보았던 캘린더가 아니라 로그인 화면이다
    Given 캘린더를 본 사람을 서버가 이제 로그인한 사람으로 알지 못한다
    When 앱을 다시 연다
    Then 로그인 화면이 열려 Google로 로그인이 보이고 보았던 캘린더는 열리지 않는다

  # canon: {"schema":1,"at":"2026-11-28T05:19:19Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:google-login.F1
  @account.login.12
  Scenario: 전에 Google로 가입한 사람이 콜백으로 돌아오면 로그인되고 whoami가 그 사람을 답한다
    Given 전에 Google로 가입한 초대된 사람이 있다
    When Google에서 돌아오는 콜백으로 다시 들어온다
    Then 계정의 주인을 읽어 로그인되고 오류 없이 돌아가며 whoami가 답하고 사람은 하나다

  # canon: {"schema":1,"at":"2026-11-28T05:19:20Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:google-login.F1
  @account.login.13
  Scenario: 초대된 인증된 Google 계정이 콜백으로 처음 들어오면 사람이 만들어지고 로그인된다
    Given 초대된 인증된 이메일의 Google 계정이 있고 가입한 적이 없다
    When Google에서 돌아오는 콜백으로 처음 들어온다
    Then 사람과 Google 계정이 만들어지고 로그인된다

  # canon: {"schema":1,"at":"2026-11-28T05:19:21Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:google-login.F2
  @account.login.14
  Scenario: 초대 없거나 인증 안 된 Google 계정이 콜백으로 오면 이유와 함께 돌려보내고 서버 오류가 아니며 사람이 만들어지지 않는다
    Given 초대에 없는 이메일과 초대됐지만 인증 안 된 이메일의 Google 계정이 있다
    When 각각 Google에서 돌아오는 콜백으로 들어온다
    Then 둘 다 오류 이유와 함께 돌려보내지고 서버 오류가 아니며 사람이 만들어지지 않는다

  # canon: {"schema":1,"at":"2026-12-23T06:39:53Z","actor":{"agent_id":"SessionCookie","role":"implementer"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:google-login.F3
  @account.login.15
  Scenario: 로그인하고 한 시간이 지난 뒤의 요청은 세션 쿠키를 다시 30일로 내준다
    Given Google로 로그인한 사람이 세션 쿠키를 갖고 있다
    When 한 시간이 안 돼 요청하고, 한 시간이 지나 요청한다
    Then 앞의 응답에는 쿠키가 없고 뒤의 응답은 같은 세션 쿠키를 Max-Age 30일로 다시 내주며 함께 간 요청들도 같은 값이다

  # canon: {"schema":1,"at":"2026-12-23T06:39:53Z","actor":{"agent_id":"SessionCookie","role":"implementer"}}
  @subject:account
  @lane:behavior
  @case:edge
  @flow:google-login.F3
  @account.login.16
  Scenario: 세션을 늘린 요청이 사진 파일, 묶음 파일, 오류 응답이어도 세션 쿠키가 실린다
    Given 로그인한 지 한 시간이 지난 사람이 있다
    When 사진 파일, 묶음 파일, 잘못된 입력, 없는 파일, 취소된 초대의 요청이 세션을 늘린다
    Then 그 응답마다 30일짜리 세션 쿠키가 하나 실린다

  # canon: {"schema":1,"at":"2026-12-23T06:39:53Z","actor":{"agent_id":"SessionCookie","role":"implementer"}}
  @subject:account
  @lane:behavior
  @case:edge
  @flow:google-login.F3
  @account.login.17
  Scenario: 서버만 세션을 늘려 온 기기도 다음 갱신에서 새 30일 쿠키를 받는다
    Given 서버는 세션을 늘렸지만 쿠키는 로그인 때 받은 그대로인 기기가 있다
    When 마지막으로 늘린 지 한 시간이 지나 앱이 요청한다
    Then 응답이 30일짜리 세션 쿠키를 내준다

  # canon: {"schema":1,"at":"2026-12-23T06:39:53Z","actor":{"agent_id":"SessionCookie","role":"implementer"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:google-login.F4
  @account.login.18
  Scenario: 끝난 로그인의 요청에는 세션 쿠키를 다시 주지도 지우지도 않는다
    Given 로그아웃해 끝난 세션의 쿠키를 가진 요청과 쿠키가 없는 요청이 있다
    When 그 요청을 보낸다
    Then 401이고 응답에는 쿠키를 주는 것도 지우는 것도 없다

  # canon: {"schema":1,"at":"2026-12-23T06:39:54Z","actor":{"agent_id":"SessionCookie","role":"implementer"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:google-login.F4
  @account.login.19
  Scenario: 401의 로그는 오류 코드와 세션 쿠키가 있었는지를 남기고 값은 남기지 않는다
    Given 끝난 세션의 쿠키를 가진 요청과 쿠키가 없는 요청이 있다
    When 401로 답하고 요청 로그를 남긴다
    Then 로그 줄에 오류 코드와 세션 쿠키 유무가 있고 쿠키 값은 없다

  # canon: {"schema":1,"at":"2026-12-23T07:10:08Z","actor":{"agent_id":"SessionCookie","role":"implementer"}}
  @subject:account
  @lane:behavior
  @case:edge
  @flow:google-login.F3
  @account.login.20
  Scenario: 두 사람의 요청이 겹쳐도 각 응답에는 자기 세션 쿠키만 실린다
    Given 로그인한 지 한 시간이 지난 두 사람이 있다
    When 한 사람의 요청들이 끝나기 전에 다른 사람의 요청들이 간다
    Then 각 응답에 실린 쿠키는 그 요청을 보낸 사람의 것 하나뿐이고 두 사람 모두 자기 쿠키를 받는다
