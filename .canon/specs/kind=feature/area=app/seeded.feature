Feature: app seeded
  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:skeleton.F2
  @app.seeded.01
  Scenario: 심은 위반마다 해당 검사가 실패한다
    Given 검사마다 그 검사만 깨는 위반이 있다
    When 개발자가 bun run check:seeded를 돌린다
    Then 위반마다 해당 검사가 실패하고 그 검사의 이름이 출력에 있다
    And exit 0이다

  # canon: {"schema":1,"at":"2026-11-25T12:53:41Z","actor":{"agent_id":"Impl0","role":"implementer","session_id":"ses_6e602c835779288ea420c8ef"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:skeleton.F2
  @app.seeded.02
  Scenario: 위반을 심었는데 통과하는 검사가 있으면 check:seeded가 그 검사를 대며 실패한다
    Given 위반을 심었는데도 통과하는 검사가 있다
    When 개발자가 check:seeded를 돌린다
    Then 그 검사의 이름을 대며 exit 1이다

  # canon: {"schema":1,"at":"2026-11-25T23:34:38Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:app
  @lane:behavior
  @case:failure
  @app.seeded.03
  Scenario: check:seeded runs in a copy of the checkout and leaves the checkout as it was
    Given 개발자가 작업 중인 checkout에 아직 커밋하지 않은 파일이 있다
    When 개발자가 check:seeded를 돌린다
    Then 심은 파일은 checkout이 아닌 복사본에만 생기고 checkout의 파일은 하나도 바뀌지 않는다
