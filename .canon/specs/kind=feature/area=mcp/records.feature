Feature: mcp records
  # canon: {"schema":1,"at":"2026-11-25T17:40:09Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T17:40:09Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:happy
  @flow:mcp-records.F1
  @mcp.records.01
  Scenario: token으로 연결하면 켜진 plugin마다 tool 하나와 op 목록이 보인다
    Given 쓰기 token이 있다
    When MCP로 연결해 tool 목록을 읽는다
    Then plugin마다 tool 하나이고 설명에 op와 입력이 있다

  # canon: {"schema":1,"at":"2026-11-25T17:40:10Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:failure
  @flow:mcp-records.F1
  @mcp.records.02
  Scenario: token이 없거나 브라우저 로그인이나 주소의 token은 연결되지 않고 token 만드는 자리를 알려 준다
    Given token 없이 연결하려는 client가 있다
    When token 없이 또는 주소에 token을 담아 연결한다
    Then 401 또는 400이고 token을 만드는 자리가 보인다

  # canon: {"schema":1,"at":"2026-11-25T17:40:11Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:happy
  @flow:mcp-records.F2
  @mcp.records.03
  Scenario: 한 달의 일정은 본인의 것만 오고 일기와 한 줄은 요청할 때만 글이 온다
    Given 일정과 한 줄과 일기가 있다
    When 일정과 하루 기록을 읽고 include로 글을 요청한다
    Then 본인의 일정만 오고 글은 길이만 오다가 include하면 글이 온다

  # canon: {"schema":1,"at":"2026-11-25T17:40:14Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:failure
  @flow:mcp-records.F2
  @mcp.records.04
  Scenario: 허용되지 않은 필드는 어느 필드인지와 함께 거절되고 사진 파일과 번들을 읽는 op는 없다
    Given 읽기 token이 있다
    When 허용되지 않은 필드로 읽는다
    Then 필드 이름과 함께 거절되고 번들이나 사진 파일 op는 목록에 없다

  # canon: {"schema":1,"at":"2026-11-25T17:40:16Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:happy
  @flow:mcp-records.F3
  @mcp.records.05
  Scenario: MCP로 쓴 일정이 앱에 보이고 같은 재시도 키는 한 번만 적용된다
    Given 쓰기 token이 있다
    When 일정을 적고 같은 키로 다시 적는다
    Then 앱의 달에 일정이 하나 보인다

  # canon: {"schema":1,"at":"2026-11-25T17:40:18Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:failure
  @flow:mcp-records.F3
  @mcp.records.06
  Scenario: 재시도 키나 오늘 날짜나 삭제 확인이 없으면 거절되고 아무것도 쓰이지 않는다
    Given 쓰기 token이 있다
    When 키 없이 쓰거나 오늘 없이 쓰거나 확인 없이 지운다
    Then 거절되고 기록은 그대로다

  # canon: {"schema":1,"at":"2026-11-25T17:40:20Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:failure
  @flow:mcp-records.F4
  @mcp.records.07
  Scenario: 잘못된 op는 부를 수 있는 op의 이름과 함께 거절되고 내부 정보는 없다
    Given 쓰기 token이 있다
    When 모르는 op나 맞지 않는 입력을 보낸다
    Then op 이름 목록과 원인이 오고 내부 정보는 없다

  # canon: {"schema":1,"at":"2026-11-25T17:40:22Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:failure
  @flow:mcp-records.F5
  @mcp.records.08
  Scenario: 읽기 전용 token의 쓰기는 403이고 운영자의 token은 본인의 기록만 읽는다
    Given 읽기 전용 token과 운영자의 token이 있다
    When 쓰기를 부르거나 운영자의 token으로 읽는다
    Then 403이고 아무것도 쓰이지 않으며 운영자도 본인의 기록만 읽는다

  # canon: {"schema":1,"at":"2026-11-25T17:40:24Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:happy
  @flow:mcp-records.F5
  @mcp.records.09
  Scenario: 폐기한 token은 다음 요청부터 401이다
    Given 쓰이던 token이 있다
    When 폐기하고 다시 연결한다
    Then 401로 거절된다
