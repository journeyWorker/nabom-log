Feature: account logins
  # canon: {"schema":1,"at":"2027-01-01T23:56:13Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}

  # canon: {"schema":1,"at":"2027-01-01T23:56:13Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:end-other-login.F1
  @account.logins.01
  Scenario: 두 번 로그인한 사람의 목록에는 두 로그인이 있고 요청한 로그인만 current이며 맨 위이고 나머지는 마지막으로 쓴 때가 가까운 순서다
    Given 같은 사람의 로그인이 둘이고 마지막으로 쓴 때가 다르다
    When 그중 한 로그인으로 로그인 목록을 읽는다
    Then 두 줄이 오고 요청한 로그인만 current이며 맨 위이고 나머지는 lastUsedAt이 가까운 순서다

  # canon: {"schema":1,"at":"2027-01-01T23:56:13Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:edge
  @flow:end-other-login.F1
  @account.logins.02
  Scenario: 목록은 user agent에서 고른 기기와 브라우저, 로그인한 때, 마지막으로 쓴 때를 답하고 user agent 원문과 IP는 답하지 않는다
    Given user agent가 알려진 기기와 브라우저인 로그인, 브라우저를 모르는 로그인, 기기를 모르는 로그인이 있다
    When 로그인 목록을 읽는다
    Then 각 줄에 device, createdAt, lastUsedAt과 아는 browser가 있고 모르는 browser는 빠지며 모르는 기기는 other이고 user agent 원문, IP, token은 답에 없다

  # canon: {"schema":1,"at":"2027-01-01T23:56:13Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F1
  @account.logins.03
  Scenario: 다른 사람의 로그인과 쓰지 않아 끝난 로그인은 목록에 없다
    Given 다른 사람의 로그인과 30일 동안 쓰지 않아 끝난 자기 로그인이 있다
    When 로그인 목록을 읽는다
    Then 둘 다 목록에 없다

  # canon: {"schema":1,"at":"2027-01-01T23:56:14Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F1
  @account.logins.04
  Scenario: 접근 키로 보낸 목록 요청은 403이고 로그인이 없는 요청은 401이다
    Given 접근 키를 만든 사람과 로그인이 없는 요청이 있다
    When 각각 로그인 목록을 읽는다
    Then 접근 키는 403, 로그인 없는 요청은 401이다

  # canon: {"schema":1,"at":"2027-01-01T23:56:14Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:end-other-login.F2
  @account.logins.05
  Scenario: 다른 로그인을 지우면 그 로그인의 다음 요청은 401이고 지운 쪽의 로그인은 계속 쓸 수 있다
    Given 같은 사람의 로그인이 둘이다
    When 한 로그인에서 다른 로그인을 지운다
    Then 지운 로그인의 다음 요청은 401이고 지운 쪽의 다음 요청은 성공한다

  # canon: {"schema":1,"at":"2027-01-01T23:56:14Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F2
  @account.logins.06
  Scenario: 다른 사람의 번호는 없는 번호와 같은 404 LOGIN_NOT_FOUND이고 아무 로그인도 알림 구독도 없어지지 않는다
    Given 두 사람이 각자 로그인과 알림 구독을 가지고 있다
    When 한 사람이 다른 사람의 로그인 번호와 없는 번호를 지운다
    Then 둘 다 404 LOGIN_NOT_FOUND이고 두 사람의 로그인과 알림 구독은 그대로다

  # canon: {"schema":1,"at":"2027-01-01T23:56:14Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F2
  @account.logins.07
  Scenario: 접근 키로 보낸 지우기는 403이고 지금 이 로그인의 번호는 409 LOGIN_CONFLICT이며 아무 로그인도 끝나지 않는다
    Given 로그인한 사람과 그 사람의 접근 키가 있다
    When 접근 키로 로그인 지우기를 보내고, 로그인으로 지금 이 로그인의 번호를 지운다
    Then 앞은 403, 뒤는 409 LOGIN_CONFLICT이고 어느 로그인도 알림 구독도 없어지지 않는다

  # canon: {"schema":1,"at":"2027-01-01T23:56:14Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:end-other-login.F2
  @account.logins.08
  Scenario: login이 빈 옛 구독을 함께 지웠으면 답의 unboundDropped가 참이다
    Given login이 빈 옛 알림 구독이 있는 사람의 로그인이 둘이다
    When 한 로그인에서 다른 로그인을 지운다
    Then 옛 구독이 없어지고 답의 unboundDropped가 참이다

  # canon: {"schema":1,"at":"2027-01-01T23:56:14Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F2
  @account.logins.09
  Scenario: login이 빈 구독을 지우지 않았으면 unboundDropped가 거짓이다
    Given 알림 구독이 모두 login을 가진 사람의 로그인이 둘이다
    When 한 로그인에서 다른 로그인을 지운다
    Then 답의 unboundDropped가 거짓이다

  # canon: {"schema":1,"at":"2027-01-01T23:56:14Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:end-other-login.F3
  @account.logins.10
  Scenario: 지운 로그인의 구독과 login이 빈 구독만 없어지고 비 소식은 남은 로그인의 구독에만 간다
    Given 두 로그인에 각각 알림 구독이 있고 login이 빈 구독과 보낼 비 소식이 있다
    When 한 로그인에서 다른 로그인을 지우고 비 소식을 보낸다
    Then 지운 로그인의 구독과 빈 구독만 없어지고 비 소식은 남은 로그인의 구독에만 간다

  # canon: {"schema":1,"at":"2027-01-01T23:56:14Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F3
  @account.logins.11
  Scenario: 로그인 확인을 통과한 구독 등록이 로그아웃 뒤에 쓰이면 새 endpoint도 같은 endpoint도 아무 행을 쓰지 않고 AUTH_EXPIRED다
    Given 로그인 확인을 통과했지만 아직 쓰지 않은 구독 등록이 있고 그 로그인이 지워졌다
    When 그 등록을 새 endpoint와 이미 있는 endpoint로 각각 쓴다
    Then 새 행도 갱신도 없고 AUTH_EXPIRED이며 남은 로그인의 구독에는 알림이 간다

  # canon: {"schema":1,"at":"2027-01-01T23:56:14Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F3
  @account.logins.12
  Scenario: 로그아웃이 중간에 실패하면 로그인과 알림 구독이 둘 다 남아 다시 지울 수 있다
    Given 로그인이 둘이고 지울 로그인에 알림 구독이 있다
    When 지우기의 한 문장이 실패하게 하고 지운다
    Then 로그인과 알림 구독이 둘 다 남고 다시 지우면 둘 다 없어진다

  # canon: {"schema":1,"at":"2027-01-01T23:56:14Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F3
  @account.logins.13
  Scenario: 접근 키로 보낸 구독 등록은 403이고 아무 행도 쓰지 않는다
    Given 쓰기 권한의 접근 키가 있다
    When 접근 키로 알림 구독을 등록한다
    Then 403이고 구독 행은 생기지 않는다

  # canon: {"schema":1,"at":"2027-01-01T23:56:14Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:edge
  @flow:end-other-login.F3
  @account.logins.14
  Scenario: 구독 등록은 요청의 login을 적고 같은 endpoint를 다시 등록하면 id는 그대로 두고 login을 바꾸며 목록은 이 로그인의 것에 current를 답한다
    Given 같은 사람의 로그인이 둘이고 첫 로그인이 알림 구독을 등록했다
    When 둘째 로그인이 같은 endpoint를 다시 등록하고 구독 목록을 읽는다
    Then 구독의 id는 그대로이고 login은 둘째 로그인이며 둘째 로그인의 목록에서만 current다

  # canon: {"schema":1,"at":"2027-01-01T23:56:14Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:edge
  @flow:end-other-login.F3
  @account.logins.15
  Scenario: 쓰지 않아 끝난 로그인의 구독은 남고 비 소식이 간다
    Given 알림 구독을 가진 로그인이 30일 동안 쓰이지 않아 끝났다
    When 비 소식을 보낸다
    Then 그 구독은 남아 있고 알림이 간다

  # canon: {"schema":1,"at":"2027-01-01T23:56:14Z","actor":{"agent_id":"BriefPrep145","role":"planner"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:end-other-login.F3
  @account.logins.16
  Scenario: 끝난 로그인의 401에는 Clear-Site-Data cache가 실리고 storage는 실리지 않으며 로그인이 없는 401에는 실리지 않는다
    Given 끝난 로그인의 cookie를 가진 요청과 cookie가 없는 요청이 있다
    When 각각 /v1을 부른다
    Then 끝난 로그인의 401에는 Clear-Site-Data: "cache"가 실리고 "storage"는 없으며 cookie 없는 401에는 Clear-Site-Data가 없다
