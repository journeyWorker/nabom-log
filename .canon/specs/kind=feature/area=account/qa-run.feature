Feature: account qa-run
  # canon: {"schema":1,"at":"2026-12-09T07:00:34Z","actor":{"agent_id":"QaRunEmail","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-12-09T07:00:34Z","actor":{"agent_id":"QaRunEmail","role":"implementer"}}
  @subject:account
  @flow:qa-run-email.F1
  @account.qa-run.01
  Scenario: 새 run마다 주소가 다르고 기존 데이터와 세션은 유지된다
    Given 새 dev QA run에서 빈 계정에 기록을 썼다
    When 다른 run에서 빈 계정을 가입한다
    Then 이메일이 다르고 첫 run의 새 기록과 세션은 유지된다

  # canon: {"schema":1,"at":"2026-12-09T07:00:38Z","actor":{"agent_id":"QaRunEmail","role":"implementer"}}
  @subject:account
  @case:failure
  @flow:qa-run-email.F1
  @account.qa-run.02
  Scenario: 중복 run id와 잘못된 입력은 계정을 만들지 않는다
    Given QA가 새 run id와 페르소나를 고른다
    When 형식 밖 id를 보내거나 같은 id를 다른 대소문자와 페르소나로 동시에 접수한다
    Then 형식 밖 요청은 거절되고 같은 id는 한 번만 접수된다
    And 외부 도메인이 포함된 가입 요청은 계정을 만들지 않는다

  # canon: {"schema":1,"at":"2026-12-09T07:00:41Z","actor":{"agent_id":"QaRunEmail","role":"implementer"}}
  @subject:account
  @flow:qa-run-email.F2
  @account.qa-run.03
  Scenario: 시드를 마친 계정으로 로그인하며 dev에서 승상만 운영자다
    Given 같은 dev run에 세 페르소나가 가입했다
    When 가입 세션으로 시드를 마치고 그 run으로 다시 로그인한다
    Then 같은 계정으로 로그인하고 같은 run의 승상만 운영자다
    And 로그인 화면의 ?run=에 대문자가 섞인 id를 넘기면 소문자로 채우고 자동으로 요청을 보내지 않는다
    And 등록된 승상이라도 이메일이 검증되지 않으면 계정 정보를 읽을 수 없다

  # canon: {"schema":1,"at":"2026-12-09T07:00:44Z","actor":{"agent_id":"QaRunEmail","role":"implementer"}}
  @subject:account
  @case:failure
  @flow:qa-run-email.F2
  @account.qa-run.04
  Scenario: 준비 안 된 페르소나와 옛 로그인 요청을 거절한다
    Given run이 없거나 고른 페르소나가 없거나 아직 준비되지 않았다
    When QA 로그인 또는 옛 재설정 요청을 보낸다
    Then 계정과 세션을 만들지 않는다
    And id가 비었거나 요청 중이면 페르소나 버튼을 누를 수 없다
    And 없는 run, 고르지 않은 계정, 진행 중인 시드와 끝내지 못한 시드는 다른 안내를 표시한다
    And 끝내지 못한 시드는 새 run id로 시작하라고 안내하고 입력한 id는 유지한다
    And 안내가 뜨거나 사라져도 고정된 두 줄 자리와 조작 요소의 위치가 바뀌지 않는다

  # canon: {"schema":1,"at":"2026-12-09T07:00:46Z","actor":{"agent_id":"QaRunEmail","role":"implementer"}}
  @subject:account
  @flow:qa-run-email.F3
  @account.qa-run.05
  Scenario: 시드 출력과 로그인한 세션의 이메일이 일치한다
    Given 시드가 서버가 준 run id와 가입 이메일을 출력했다
    When 그 run의 페르소나로 로그인한다
    Then 같은 세션에서 확인한 이메일이 출력과 일치한다

  # canon: {"schema":1,"at":"2026-12-09T07:00:49Z","actor":{"agent_id":"QaRunEmail","role":"implementer"}}
  @subject:account
  @case:failure
  @flow:qa-run-email.F3
  @account.qa-run.06
  Scenario: 쓰기를 거절하면 시드가 실패하고 중단한 가입도 화면에서 로그인할 수 없다
    Given dev 계정이 가입했으나 시드 쓰기를 거절했거나 준비 결과를 아직 받지 않았다
    When 그 페르소나로 화면 로그인을 요청한다
    Then 로그인할 수 없고 쓰기를 거절한 시드 도구는 0이 아닌 코드로 끝난다
    And 시드 도구는 서버 오류 코드와 제한된 설명을 출력한다
    And 인증 서비스의 거절 상태는 dev 로그에서 확인할 수 있고 응답에는 공개 오류 코드만 담긴다

  # canon: {"schema":1,"at":"2026-12-09T07:00:52Z","actor":{"agent_id":"QaRunEmail","role":"implementer"}}
  @subject:account
  @case:failure
  @flow:qa-run-email.F1
  @account.qa-run.07
  Scenario: QA 스키마와 표지가 운영 마이그레이션과 번들에 들어가지 않는다
    Given QA와 운영의 Worker와 웹을 각 진입에서 묶는다
    When 번들과 공유 마이그레이션을 검사한다
    Then QA 표지는 dev 번들에만 있고 공유 마이그레이션에서는 QA 테이블을 만들지 않는다
