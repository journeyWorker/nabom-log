Feature: record photo
  # canon: {"schema":1,"at":"2026-11-25T16:09:33Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T16:09:33Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:day-photo.F1
  @record.photo.01
  Scenario: 위치 정보 없는 사진은 올라가고 하루에 몇 장이든 고른 순서로 붙는다
    Given 위치 정보 없는 JPEG 세 장이 있다
    When 올리고 오늘에 붙이고 날의 사진을 읽는다
    Then 세 장이 고른 순서로 있고 파일이 비공개 저장소에 있다

  # canon: {"schema":1,"at":"2026-11-25T16:09:33Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-photo.F5
  @record.photo.02
  Scenario: Exif나 XMP가 든 파일과 JPEG가 아닌 파일과 3MB를 넘는 파일은 거절되고 저장되지 않는다
    Given Exif가 든 JPEG와 XMP가 든 JPEG와 PNG와 3MB 넘는 파일이 있다
    When 각각 올린다
    Then 422와 413으로 거절되고 저장소에는 아무것도 없다

  # canon: {"schema":1,"at":"2026-11-25T16:09:34Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:day-photo.F4
  @record.photo.03
  Scenario: 본인은 자기 사진을 열고 로그인하지 않은 요청과 다른 사람의 요청은 열지 못한다
    Given 한 사람이 사진을 올렸다
    When 본인과 로그인 없는 요청과 다른 사람이 열어 본다
    Then 본인은 200과 비공개 캐시이고 로그인 없는 요청은 401이고 다른 사람은 404다

  # canon: {"schema":1,"at":"2026-11-25T16:09:34Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-photo.F1
  @record.photo.04
  Scenario: 앞날과 올리지 않은 사진과 다른 날에 붙은 사진은 붙지 않는다
    Given 올린 사진과 올리지 않은 사진이 있다
    When 내일에 붙이고 올리지 않은 것을 붙이고 다른 날에 붙은 것을 또 붙인다
    Then 400과 404와 409이고 같은 날에 다시 붙이면 그대로 끝난다

  # canon: {"schema":1,"at":"2026-11-25T16:09:34Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:day-photo.F2
  @record.photo.05
  Scenario: 사진을 떼면 날에서 빠지고 파일은 남으며 다시 떼도 사라진 상태로 끝난다
    Given 사진이 날에 붙어 있다
    When 떼고 다시 떼고 다른 날에 붙인다
    Then 날에서 빠지고 파일은 남고 두 번째 떼기는 그대로 끝나고 다른 날에 붙는다

  # canon: {"schema":1,"at":"2026-11-25T16:09:35Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-photo.F1
  @record.photo.06
  Scenario: 같은 사진을 다시 올리면 같은 올리기이고 다른 파일은 거절된다
    Given 사진을 올렸다
    When 같은 파일을 다시 올리고 다른 파일을 같은 id로 올린다
    Then 첫째는 그대로 끝나고 둘째는 409다

  # canon: {"schema":1,"at":"2026-11-25T16:21:58Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:day-photo.F3
  @record.photo.07
  Scenario: 하루 안에 날에 붙지 않은 업로드는 지워지고 날에 붙었던 사진은 남는다
    Given 이틀 전에 올린 사진이 붙은 것과 뗀 것과 붙이지 않은 것이 있다
    When 하루가 지난 업로드를 정리한다
    Then 붙이지 않은 것만 파일과 함께 지워진다

  # canon: {"schema":1,"at":"2026-11-25T22:03:13Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-photo.F2
  @record.photo.08
  Scenario: 이미 뗀 사진의 떼기는 사라진 상태로 끝난다
    Given 이미 뗀 사진이 있다
    When 같은 사진의 떼기를 다시 한다
    Then 오류 없이 사진이 날에 없는 상태로 끝난다

  # canon: {"schema":1,"at":"2026-11-25T22:03:14Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-photo.F3
  @record.photo.09
  Scenario: 서버가 사진을 거절하면 사진은 날에 붙지 않고 이유가 보인다
    Given 서버가 사진을 받지 않는다
    When 사진이 서버에 올라가려 한다
    Then 서버는 받지 않았다고 거절하고 거절한 쓰기의 이유가 사진 자리에 말해지며 사진은 날에 붙지 않는다

  # canon: {"schema":1,"at":"2026-11-25T22:03:15Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-photo.F4
  @record.photo.10
  Scenario: 로그인이 끝난 기기에서는 사진이 열리지 않고 로그인이 끝났음을 알린다
    Given 로그인이 끝난 기기이다
    When 사진을 연다
    Then 열리지 않고 로그인이 끝났다는 신호가 앱에 닿는다

  # canon: {"schema":1,"at":"2026-11-25T22:03:16Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:day-photo.F6
  @record.photo.11
  Scenario: 사진이 있는 날의 칸에는 사진 표시가 하나 있다
    Given 사진이 있는 날과 없는 날이 있다
    When 달력을 연다
    Then 사진이 있는 날의 칸에만 사진 표시가 하나 있고 장수가 많아도 하나다

  # canon: {"schema":1,"at":"2026-11-25T22:03:17Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:day-photo.F6
  @record.photo.12
  Scenario: 사진을 모두 떼면 칸의 사진 표시가 사라진다
    Given 사진이 한 장 있는 날이 있다
    When 그 사진을 뗀다
    Then 그 날의 칸에서 사진 표시가 사라진다

  # canon: {"schema":1,"at":"2026-12-22T15:48:53Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @case:happy
  @flow:photo-pick-order.F1
  @record.photo.13
  Scenario: 자리 값을 보낸 사진은 도착 순서와 무관하게 그 순서로 놓이고 값 없는 사진은 맨 뒤에 붙으며 값이 같으면 id 순서다
    Given 올린 사진 여러 장과 고른 순서를 뜻하는 자리 값이 있다
    When 고른 순서와 다른 순서로 도착하게 붙이고 갱신 전 앱처럼 값 없이 한 장을 더 붙인다
    Then 날의 사진과 사진첩 카드가 자리 값 순서이고 값 없는 사진은 맨 뒤이며 같은 값의 사진은 id 순서다

  # canon: {"schema":1,"at":"2026-12-22T15:49:18Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @case:failure
  @flow:photo-pick-order.F1
  @record.photo.14
  Scenario: 서버 시각보다 하루 넘게 앞선 자리 값은 거절하지 않고 그날의 맨 뒤에 붙인다
    Given 올린 사진들이 있고 서버에는 그날에 붙은 사진이 있거나 없다
    When 서버 시각보다 하루 넘게 앞선 값이나 안전 정수의 끝 값을 보내거나 값 없이 붙인다
    Then 어느 것도 거절되지 않고 그날의 가장 큰 값 다음에 놓이며 하루 앞까지의 값은 그대로 받는다

  # canon: {"schema":1,"at":"2026-12-22T21:01:16Z","actor":{"agent_id":"PhotoLogic","role":"implementer","session_id":"photo-logic-20261223"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-pick-order.F1
  @record.photo.33
  Scenario: 기기에 남은 붙이기의 자리 값은 요청에 실리고 값 없는 붙이기는 값 없이 간다
    Given 자리 값이 있는 붙이기와 없는 붙이기가 기기에 남아 있다
    When 앱이 두 붙이기를 서버에 보낸다
    Then 첫 요청 본문에는 자리 값이 있고 둘째 요청 본문에는 없다
