Feature: account sync
  # canon: {"schema":1,"at":"2026-11-25T14:48:52Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}

  # canon: {"schema":1,"at":"2026-11-25T14:48:52Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:cloud-sync.F1
  @account.sync.01
  Scenario: 같은 key로 다시 보낸 쓰기는 일정 하나만 만든다
    Given 일정 쓰기를 한 번 보냈다
    When 같은 Idempotency-Key와 입력으로 다시 보낸다
    Then 같은 답이 오고 일정은 하나다 (다른 입력이면 OPERATION_REUSED, key가 없으면 400)

  # canon: {"schema":1,"at":"2026-11-25T14:48:52Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:account
  @lane:behavior
  @case:happy
  @flow:cloud-sync.F3
  @account.sync.02
  Scenario: events.summarize가 마지막으로 본 순번 뒤에 바뀐 달과 journal의 끝을 준다
    Given 한 사람이 일정을 여러 달에 썼다
    When 마지막으로 본 seq를 $gt로 events.summarize를 부른다
    Then 바뀐 달과 개수가 오고 meta.head가 journal의 끝이다

  # canon: {"schema":1,"at":"2026-11-25T14:48:52Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:cloud-sync.F5
  @account.sync.03
  Scenario: 다른 사람의 일정은 목록에 없고 그 id로 보낸 쓰기는 거절된다
    Given journey의 일정이 있다
    When 또뚱이가 목록을 읽거나 그 id로 쓴다
    Then journey의 일정은 안 보이고 그 id로 바꾸거나 지우면 404다

  # canon: {"schema":1,"at":"2026-11-25T14:48:53Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:account
  @lane:behavior
  @case:edge
  @flow:cloud-sync.F1
  @account.sync.04
  Scenario: 한 사람의 두 기기가 동시에 쓴 쓰기가 모두 적용되고 순번에 빈틈이 없다
    Given 한 사람의 두 기기가 동시에 일정 여덟 개를 쓴다
    When 바쁜 journal의 503은 같은 key로 하나씩 다시 보낸다
    Then 여덟 개 모두 적용되고 seq가 1부터 빈틈없다

  # canon: {"schema":1,"at":"2026-11-25T14:48:53Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_b31bd9e5ac99afe5e5821f4f"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:cloud-sync.F4
  @account.sync.05
  Scenario: 없는 일정을 바꾸는 쓰기는 404로 거절된다
    Given 없는 일정의 id가 있다
    When 그 id로 수정이나 함을 보낸다
    Then 404 PLAN_ITEM_NOT_FOUND이고 다시 보내도 해결되지 않는다(retryable false)

  # canon: {"schema":1,"at":"2026-11-25T22:03:22Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:cloud-sync.F1
  @account.sync.06
  Scenario: 기기에 쓰지 못하면 이유가 보이고 입력은 그대로 남는다
    Given 이 기기에 쓸 수 없는 저장소가 있다
    When 일정 하나를 적는다
    Then 이 기기에 저장하지 못했다는 이유가 보이고 쓰기는 받아들여지지 않아 입력은 그대로 남는다

  # canon: {"schema":1,"at":"2026-11-25T22:03:23Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:account
  @lane:behavior
  @case:failure
  @flow:cloud-sync.F3
  @account.sync.07
  Scenario: 다른 기기의 일정을 읽지 못하면 이유와 다시 시도가 보인다
    Given 서버가 다른 기기에서 적은 일정을 읽는 요청에 답하지 않는다
    When 달력을 연다
    Then 이유와 다시 시도가 보인다
