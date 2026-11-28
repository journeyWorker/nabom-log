Feature: account invite
  # canon: {"schema":1,"at":"2026-11-25T14:48:51Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}

  # canon: {"schema":1,"at":"2026-11-25T14:48:51Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:google-login.F5
  @account.invite.01
  Scenario: 운영자가 초대한 이메일이 가입된다
    Given 운영자가 로그인돼 있다
    When 이메일을 초대하고 그 이메일로 가입한다
    Then 가입되고 초대 목록에 그 이메일이 있다

  # canon: {"schema":1,"at":"2026-11-25T14:48:51Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:google-login.F5
  @account.invite.02
  Scenario: 운영자가 아닌 사람의 초대 요청은 403이다
    Given 운영자가 아닌 사람이 로그인돼 있다
    When 초대를 만들거나 목록을 읽는다
    Then 403 ACCESS_DENIED다

  # canon: {"schema":1,"at":"2026-11-25T14:48:52Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:google-login.F6
  @account.invite.03
  Scenario: 운영자 이메일은 초대 없이 가입하고 목록에서 빠지면 다음 요청이 403이다
    Given 운영자 목록의 인증된 이메일이고 초대는 없다
    When 가입하고 whoami를 읽은 뒤 목록에서 빠진다
    Then 가입되고 operator가 true이며 빠진 뒤 다음 요청은 403 MEMBER_DENIED다

  # canon: {"schema":1,"at":"2026-11-25T14:48:52Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:account
  @lane:behavior
  @case:edge
  @flow:google-login.F5
  @account.invite.04
  Scenario: 같은 이메일을 다시 초대하면 INVITE_CONFLICT이고 같은 key의 재시도는 하나다
    Given 이미 초대된 이메일이 있다
    When 같은 이메일을 다시 초대하고 같은 key로 한 번 더 보낸다
    Then INVITE_CONFLICT 409이고 같은 key의 재시도는 초대 하나만 남긴다
