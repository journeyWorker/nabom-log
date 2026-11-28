Feature: record diary
  # canon: {"schema":1,"at":"2026-11-25T16:09:31Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T16:09:31Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:day-diary.F1
  @record.diary.01
  Scenario: 일기를 저장하면 다시 읽어도 같고 같은 글을 다시 저장해도 기록이 늘지 않는다
    Given 오늘 일기가 없다
    When 일기를 저장하고 읽고 같은 글을 다시 저장한다
    Then 읽은 글이 같고 기록은 하나다

  # canon: {"schema":1,"at":"2026-11-25T16:09:32Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:day-diary.F2
  @record.diary.02
  Scenario: 고쳐 저장할 때마다 전문이 기록으로 쌓이고 마지막 저장이 보인다
    Given 오늘 일기가 있다
    When 고쳐서 두 번 저장한다
    Then 기록에 세 판이 있고 날은 마지막 글을 보인다

  # canon: {"schema":1,"at":"2026-11-25T16:09:32Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:day-diary.F3
  @record.diary.03
  Scenario: 글을 모두 지우거나 공백만 저장하면 일기가 없는 상태다
    Given 오늘 일기가 있다
    When 빈 글과 공백만 있는 글을 저장한다
    Then 일기가 없는 상태이고 지운 사실이 기록에 있다

  # canon: {"schema":1,"at":"2026-11-25T16:09:32Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-diary.F1
  @record.diary.04
  Scenario: 10001자와 앞날의 일기는 저장되지 않는다
    Given 오늘과 내일이 있다
    When 10001자 일기와 내일의 일기를 저장한다
    Then 모두 400이고 저장되지 않는다

  # canon: {"schema":1,"at":"2026-11-25T16:09:33Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:day-diary.F4
  @record.diary.05
  Scenario: 두 기기의 저장은 마지막 것이 남고 기록을 처음부터 접으면 같은 날이 된다
    Given 같은 날 일기를 두 기기가 저장한다
    When 한 기기가 먼저 다른 기기가 나중에 저장하고 기록을 처음부터 접는다
    Then 나중 글이 남고 접은 결과가 읽은 결과와 같다

  # canon: {"schema":1,"at":"2026-11-25T16:21:56Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:day-diary.F4
  @record.diary.06
  Scenario: 달 읽기는 일기의 길이만 주고 하루를 읽으면 일기 전문을 준다
    Given 오늘 일기와 한 줄이 있다
    When 달을 읽고 하루를 읽는다
    Then 달에는 일기의 길이가 있고 하루에는 전문이 있다

  # canon: {"schema":1,"at":"2026-11-25T22:03:10Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-diary.F2
  @record.diary.07
  Scenario: 서버가 일기 저장을 거절하면 이유가 일기 칸에 보이고 쓴 글은 초안으로 남는다
    Given 서버가 일기 저장을 받지 않았다
    When 일기 칸이 그 거절을 읽는다
    Then 이유가 일기 칸에 보이고 쓴 글은 초안으로 남을 수 있게 그대로 있으며 다른 날과 다른 칸에는 이유가 없다

  # canon: {"schema":1,"at":"2026-11-25T22:03:11Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-diary.F3
  @record.diary.08
  Scenario: 공백만 있는 글은 저장하지 않고 일기 없음으로 둔다
    Given 일기 칸에 글이 없거나 글이 있는 날이 있다
    When 공백만 쓴다
    Then 저장할 글이 아니고 글이 없던 날은 일기 없음 그대로이며 글이 있던 날은 그 글이 지워진다

  # canon: {"schema":1,"at":"2026-11-25T22:03:12Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-diary.F4
  @record.diary.09
  Scenario: 연결이 끊긴 기기의 저장은 올라가기 전까지 아직 올리지 못한 기록에 보이고 마지막 저장이 남는다
    Given 연결이 끊긴 기기에서 같은 날의 일기를 두 번 저장했다
    When 그 날의 일기 칸과 칸의 아직 올리지 못한 기록을 본다
    Then 아직 올리지 못한 기록으로 보이고 마지막 저장한 글이 남는다
