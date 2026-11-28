Feature: cli records
  # canon: {"schema":1,"at":"2026-11-25T17:40:39Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T17:40:39Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:happy
  @flow:cli-records.F1
  @cli.records.01
  Scenario: token을 환경 변수로 주고 whoami를 실행하면 자기 계정이 보인다
    Given 환경 변수에 서버와 token이 있다
    When nabom whoami를 실행한다
    Then 자기 계정이 보인다

  # canon: {"schema":1,"at":"2026-11-25T17:40:41Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:failure
  @flow:cli-records.F1
  @cli.records.02
  Scenario: token이 없거나 거절되면 아무것도 읽지 않고 token을 만드는 자리를 알려 준다
    Given token이 없거나 폐기된 환경이다
    When nabom 명령을 실행한다
    Then 0이 아닌 종료 코드와 token을 만드는 자리가 보이고 아무것도 읽지 않는다

  # canon: {"schema":1,"at":"2026-11-25T17:40:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:happy
  @flow:cli-records.F2
  @cli.records.03
  Scenario: 일정 목록에 한 달의 조건을 주면 그 달만 나오고 커서로 다음 페이지가 열린다
    Given 일정이 여러 달에 걸쳐 있다
    When nabom plan-item list에 달과 한도를 준다
    Then 그 달의 일정만 나오고 다음 페이지 커서가 온다

  # canon: {"schema":1,"at":"2026-11-25T17:40:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:failure
  @flow:cli-records.F2
  @cli.records.04
  Scenario: 허용되지 않은 필드는 어느 필드인지와 함께 거절된다
    Given 일정 목록 조건이 있다
    When 허용되지 않은 필드로 목록을 읽는다
    Then 필드 이름과 함께 거절된다

  # canon: {"schema":1,"at":"2026-11-25T17:40:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:happy
  @flow:cli-records.F3
  @cli.records.05
  Scenario: 일정을 적으면 앱의 같은 달에 보인다
    Given token이 있다
    When nabom plan-item create로 일정을 적는다
    Then 앱의 달에 그 일정이 보인다

  # canon: {"schema":1,"at":"2026-11-25T17:40:48Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:failure
  @flow:cli-records.F3
  @cli.records.06
  Scenario: 입력이 맞지 않으면 종료 코드 2와 원인이 나오고 아무것도 쓰이지 않는다
    Given token이 있다
    When 맞지 않는 입력으로 일정을 적는다
    Then 종료 코드 2와 원인이 보이고 기록은 그대로다

  # canon: {"schema":1,"at":"2026-11-25T17:40:50Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:happy
  @flow:cli-records.F5
  @cli.records.09
  Scenario: 같은 재시도 키로 두 번 적으면 일정이 하나이고 만든 키가 출력된다
    Given token이 있다
    When 키를 주지 않고 한 번 적고 그 키로 다시 적는다
    Then 일정은 하나이고 첫 출력에 키가 보인다

  # canon: {"schema":1,"at":"2026-11-25T17:40:51Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:failure
  @flow:cli-records.F5
  @cli.records.10
  Scenario: 90일이 지난 키는 새 키로 다시 하라는 이유와 함께 거절된다
    Given 90일 전에 쓴 키가 있다
    When 그 키로 다시 쓴다
    Then 새 키로 다시 하라는 이유와 함께 거절된다

  # canon: {"schema":1,"at":"2026-11-25T17:40:52Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:happy
  @flow:cli-records.F6
  @cli.records.11
  Scenario: nabom schema는 모든 명령과 입력을 보인다
    Given CLI가 있다
    When nabom schema를 실행한다
    Then 명령과 입력의 목록이 나온다

  # canon: {"schema":1,"at":"2026-11-25T17:40:53Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:failure
  @flow:cli-records.F6
  @cli.records.12
  Scenario: 없는 명령은 종료 코드 2로 끝난다
    Given CLI가 있다
    When 없는 명령을 실행한다
    Then 종료 코드 2로 끝난다

  # canon: {"schema":1,"at":"2026-11-25T17:40:55Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:happy
  @flow:cli-records.F2
  @cli.records.13
  Scenario: 이벤트 요약은 마지막으로 본 순번 뒤의 범위별 개수를 보인다
    Given 일정을 적어 순번이 늘었다
    When nabom event summarize를 순번과 함께 실행한다
    Then 범위별 개수와 끝 순번이 보인다

  # canon: {"schema":1,"at":"2026-11-25T17:40:56Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:failure
  @flow:cli-records.F1
  @cli.records.14
  Scenario: 읽기 전용 token으로 쓰면 거절되고 읽기는 된다
    Given 읽기 전용 token이 있다
    When 일정을 적고 읽는다
    Then 쓰기는 403으로 거절되고 읽기는 된다

  # canon: {"schema":1,"at":"2026-11-25T17:41:04Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:happy
  @flow:cli-records.F4
  @cli.records.07
  Scenario: 확인 표시 yes를 주면 일정이 삭제되고 변경 기록에 남는다
    Given 일정이 있다
    When nabom plan-item delete를 --yes와 함께 실행한다
    Then 일정이 지워지고 변경 기록에 남는다

  # canon: {"schema":1,"at":"2026-11-25T17:41:05Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @lane:behavior
  @case:failure
  @flow:cli-records.F4
  @cli.records.08
  Scenario: 확인 표시 yes가 없거나 복원 확인 번호가 다르면 실행되지 않는다
    Given 일정이 있다
    When --yes 없이 지우거나 확인 번호 없이 복원을 적용한다
    Then 종료 코드 2이고 아무것도 지워지거나 복원되지 않는다
