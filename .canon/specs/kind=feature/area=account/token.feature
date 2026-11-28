Feature: account token
  # canon: {"schema":1,"at":"2026-11-25T17:37:39Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T17:37:39Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:access-token.F1
  @account.token.01
  Scenario: x
    Given 로그인한 사람이 있다
    When token을 이름과 권한으로 만든다
    Then 값이 한 번 보이고 목록에는 앞 몇 글자만 나온다

  # canon: {"schema":1,"at":"2026-11-25T17:39:55Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:access-token.F1
  @account.token.02
  Scenario: token이 다섯 개면 새로 만들어지지 않고 폐기를 먼저 하라고 하며 빈 이름도 만들어지지 않는다
    Given token이 이미 다섯 개 있다
    When 여섯 번째를 만들거나 이름이 빈 token을 만든다
    Then 만들어지지 않고 이유가 보인다

  # canon: {"schema":1,"at":"2026-11-25T17:39:56Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:access-token.F2
  @account.token.03
  Scenario: 목록에 이름 권한 만든 날 마지막으로 쓴 날이 있고 값은 없다
    Given token을 만들고 쓴 사람이 있다
    When token 목록을 본다
    Then 이름 권한 날짜가 보이고 값은 없다

  # canon: {"schema":1,"at":"2026-11-25T17:39:58Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:access-token.F2
  @account.token.04
  Scenario: 다른 사람의 token은 목록에 나오지 않고 운영자도 자기 것만 본다
    Given 두 사람이 각자 token을 만들었다
    When 한 사람이 목록을 본다
    Then 자기 token만 보인다

  # canon: {"schema":1,"at":"2026-11-25T17:39:59Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:access-token.F3
  @account.token.05
  Scenario: 폐기한 token으로 보낸 다음 요청은 401이다
    Given 쓰이던 token이 있다
    When 그 token을 폐기하고 다시 요청한다
    Then 401로 거절된다

  # canon: {"schema":1,"at":"2026-11-25T17:40:00Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:access-token.F3
  @account.token.06
  Scenario: 이미 폐기한 token의 폐기는 없어진 상태로 끝나고 남의 token은 폐기되지 않는다
    Given 폐기한 token과 다른 사람의 token이 있다
    When 폐기를 요청한다
    Then 없는 token으로 답하고 남의 token은 그대로다

  # canon: {"schema":1,"at":"2026-11-25T17:40:01Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:access-token.F4
  @account.token.07
  Scenario: token으로 일정을 읽으면 본인의 일정만 나온다
    Given 두 사람이 일정을 적었고 한 사람의 token이 있다
    When 그 token으로 일정 목록을 읽는다
    Then 본인의 일정만 나온다

  # canon: {"schema":1,"at":"2026-11-25T17:40:02Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:access-token.F4
  @account.token.08
  Scenario: 읽기만 token의 쓰기와 주소에 담은 token과 취소된 초대의 token은 거절된다
    Given 읽기만 token과 초대가 취소될 사람의 token이 있다
    When 쓰거나 주소에 token을 담거나 취소 뒤에 요청한다
    Then 403 또는 400 또는 403으로 거절되고 아무것도 쓰이지 않는다

  # canon: {"schema":1,"at":"2026-11-25T17:40:04Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:access-token.F5
  @account.token.09
  Scenario: 90일이 지난 token은 401이고 목록에 만료로 보인다
    Given 만든 지 90일이 지난 token이 있다
    When 그 token으로 요청하고 목록을 본다
    Then 401이고 목록에는 만료로 보인다

  # canon: {"schema":1,"at":"2026-11-25T17:40:05Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:access-token.F5
  @account.token.10
  Scenario: 만료 전에는 곧 만료만 보이고 요청은 통과하며 쓴다고 늘지 않는다
    Given 만료가 7일 안으로 다가온 token이 있다
    When 그 token으로 요청하고 목록을 본다
    Then 곧 만료로 보이고 요청은 통과하며 만료일은 그대로다

  # canon: {"schema":1,"at":"2026-11-25T17:40:06Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:access-token.F4
  @account.token.11
  Scenario: token으로 token을 만들거나 폐기하지 못하고 운영자의 token은 운영자 권한이 없다
    Given 운영자와 사람의 token이 있다
    When token으로 token을 만들거나 폐기하거나 초대를 본다
    Then 403으로 거절된다

  # canon: {"schema":1,"at":"2026-11-25T17:40:08Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:access-token.F4
  @account.token.12
  Scenario: token으로 쓴 일정은 변경 기록에 token 번호가 남고 화면에는 보이지 않는다
    Given 쓰기 token이 있다
    When token으로 일정을 적는다
    Then 변경 기록의 행위자는 token 번호이고 화면에는 흔적이 없다
