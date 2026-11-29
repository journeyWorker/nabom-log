Feature: app feedback
  # canon: {"schema":1,"at":"2026-11-26T01:52:16Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-26T01:52:16Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:feedback-report.F1
  @app.feedback.01
  Scenario: 종류와 글을 보내면 접수됐다고 답하고 서버가 받은 정보는 화면에 보인 정보와 같다
    Given 또뚱이가 로그인해 있다
    When 종류와 글과 함께 가는 정보를 보낸다
    Then 서버는 보냄이라고 답하고 글과 함께 가는 정보를 보낸 그대로 가지고 있으며 올리는 일은 작업으로 넘어간다

  # canon: {"schema":1,"at":"2026-11-26T01:52:16Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:feedback-report.F1
  @app.feedback.02
  Scenario: 글이 비었거나 종류가 없거나 자유 글이 들어갈 수 있는 자동 정보는 400이고 아무것도 남지 않는다
    Given 또뚱이가 로그인해 있다
    When 글이 비었거나 공백뿐이거나 종류가 없거나 날짜가 든 화면이나 문장이 든 실패 코드를 보낸다
    Then 모두 400이고 제보는 하나도 남지 않는다

  # canon: {"schema":1,"at":"2026-11-26T01:52:17Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:feedback-report.F1
  @app.feedback.03
  Scenario: 로그인이 없거나 key가 없는 제보는 거절된다
    Given 제보를 보낸다
    When 로그인 없이 보내거나 Idempotency-Key 없이 보낸다
    Then 각각 401과 400이다

  # canon: {"schema":1,"at":"2026-11-26T01:52:17Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:feedback-report.F2
  @app.feedback.04
  Scenario: 제보는 종류와 첫 줄이 제목이고 label과 표식과 함께 가는 정보가 있는 issue가 된다
    Given 또뚱이가 제보를 보냈다
    When 올리는 작업이 돈다
    Then private 저장소에 종류와 첫 줄이 제목이고 from-app과 kind label이 붙고 글과 화면과 앱과 기기와 최근 실패와 제보 표식이 본문에 있는 issue가 하나 생긴다

  # canon: {"schema":1,"at":"2026-11-26T01:52:17Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:feedback-report.F2
  @app.feedback.05
  Scenario: 같은 제보를 두 번 보내도 제보와 issue가 하나이고 응답을 잃은 뒤 다시 올려도 issue가 하나다
    Given 같은 제보를 같은 key로 두 번 다른 key로 한 번 보냈다
    When 올리는 작업을 돌리고 issue는 만들어졌는데 응답을 잃은 채로 다시 돌린다
    Then 제보도 issue도 하나다
    And 올리기는 토큰과 issue 만들기와 번호 쓰기의 세 단계라서 번호를 쓰다 실패해도 issue를 다시 만들지 않는다

  # canon: {"schema":1,"at":"2026-11-26T01:52:17Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:feedback-report.F2
  @app.feedback.06
  Scenario: issue의 제목과 본문과 label에는 일정 제목, 일기, 이메일, 계정 id가 없다
    Given 일정과 일기가 있는 또뚱이가 제보를 보냈다
    When 올리는 작업이 돈다
    Then issue의 제목과 본문과 label에 일정 제목과 일기와 이메일과 계정 id가 없다

  # canon: {"schema":1,"at":"2026-11-26T01:52:17Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:feedback-report.F3
  @app.feedback.07
  Scenario: GitHub가 끊긴 때 보낸 제보도 접수되고 연결이 돌아오면 issue로 뜬다
    Given GitHub가 끊겨 있다
    When 제보를 보내고 올리는 작업을 돌린 뒤 연결을 되돌려 다시 돌린다
    Then 보낼 때는 접수되고 끊긴 동안은 issue가 없고 되돌린 뒤에는 issue가 생기며 목록은 전달됨이다

  # canon: {"schema":1,"at":"2026-11-26T01:52:17Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:feedback-report.F3
  @app.feedback.08
  Scenario: 끝내 올리지 못해도 제보는 남고 보냄으로 보이며 하루 뒤 다시 시작한다
    Given GitHub가 끊겨 올리는 작업이 끝내 실패했다
    When 실패로 표시하고 같은 날 아침과 하루 뒤에 Cron이 돈다
    Then 제보는 남아 보냄으로 보이고 하루 뒤에야 작업이 다시 시작된다

  # canon: {"schema":1,"at":"2026-11-26T01:52:18Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:feedback-report.F4
  @app.feedback.09
  Scenario: 내가 보낸 제안은 최근 순이고 열린 issue는 전달됨 닫힌 issue는 반영됨이다
    Given 열린 issue와 닫힌 issue와 아직 올라가지 않은 제보가 있다
    When 내가 보낸 제안을 연다
    Then 최근 보낸 순이고 상태는 보냄과 반영됨과 전달됨이며 닫힌 issue는 다시 읽지 않는다

  # canon: {"schema":1,"at":"2026-11-26T01:52:18Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:feedback-report.F4
  @app.feedback.10
  Scenario: GitHub를 읽지 못하면 마지막으로 안 상태와 읽지 못한 이유가 보인다
    Given 전달된 제보가 있다
    When GitHub에 닿지 않거나 거절당할 때 목록을 연다
    Then 마지막으로 안 상태가 그대로 보이고 읽지 못한 이유가 붙으며 읽을 수 있게 되면 이유가 없다

  # canon: {"schema":1,"at":"2026-11-26T01:52:18Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:feedback-report.F4
  @app.feedback.11
  Scenario: 다른 사람의 제보는 목록에 나오지 않고 로그인 없이는 목록이 없다
    Given 두 사람이 각자 제보를 보냈다
    When 한 사람이 목록을 열고 로그인 없이 목록을 연다
    Then 자기 제보만 보이고 로그인 없이는 401이다

  # canon: {"schema":1,"at":"2026-11-26T01:52:18Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:feedback-report.F5
  @app.feedback.12
  Scenario: 하루 101번째 제보는 다시 보내지 않는 거절이고 그 사람의 하루가 시작하면 받으며 다른 사람은 영향이 없다
    Given 한 사람이 오늘 제보를 100건 보냈다
    When 101번째를 보내고 그 사람의 하루 시작 시각(기본 6시) 전후에 다시 보낸다
    Then 101번째는 FEEDBACK_COUNT_TOO_LARGE 429이고 다시 보내지 말라는 뜻이며 Retry-After가 없고 하루가 시작하면 받고 다른 사람은 받는다

  # canon: {"schema":1,"at":"2026-11-26T01:52:18Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:feedback-report.F5
  @app.feedback.13
  Scenario: GitHub 자격이 없는 서버는 503 FEEDBACK_UNAVAILABLE로 답하고 아무것도 남기지 않는다
    Given GitHub 자격이 없는 서버가 있다
    When 제보를 보낸다
    Then 503 FEEDBACK_UNAVAILABLE이고 Retry-After가 있으며 제보는 남지 않는다
