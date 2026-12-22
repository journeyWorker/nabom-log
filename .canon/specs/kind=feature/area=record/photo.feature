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

  # canon: {"schema":1,"at":"2026-12-22T17:57:17Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:photo-pick-order.F1
  @record.photo.15
  Scenario: 다섯 장 중 둘째 업로드가 한 번 실패해도 다시 보낸 뒤 고른 순서다
    Given 다섯 장을 골랐는데 둘째 사진의 업로드가 실패한다
    When 실패 안내에서 다시 해본다
    Then 서버와 화면의 다섯 장이 고른 순서다

  # canon: {"schema":1,"at":"2026-12-22T17:57:25Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-pick-order.F1
  @record.photo.16
  Scenario: 첫 묶음이 줄이는 중일 때 고른 둘째 묶음은 뒤에 있고 다시 켠 뒤와 서버에서도 같다
    Given 연결 없이 고른 첫 묶음의 첫 장이 아직 줄이는 중이다
    When 그날로 다시 들어와 둘째 묶음을 고르고 앱을 다시 켠 뒤 연결한다
    Then 서버의 순서가 첫 묶음 다음 둘째 묶음이다

  # canon: {"schema":1,"at":"2026-12-22T17:57:31Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-pick-order.F1
  @record.photo.17
  Scenario: 시계가 느린 기기에서 고른 사진도 그날에 이미 있는 사진 뒤에 선다
    Given 다른 기기가 이 기기 시계보다 앞선 순서 값으로 붙인 사진이 있다
    When 이 기기에서 두 장을 고른다
    Then 서버와 화면에서 있던 사진 다음에 고른 순서로 놓인다

  # canon: {"schema":1,"at":"2026-12-22T17:57:38Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-pick-order.F1
  @record.photo.18
  Scenario: 하루 넘게 앞선 사진이 있어도 뒤에 고른 사진끼리의 순서는 도착 순서가 되지 않는다
    Given 그날에 순서 값이 하루 넘게 앞선 사진이 있다
    When 두 장을 골랐는데 첫 장의 업로드가 실패하고 다시 해본다
    Then 고른 두 장은 고른 순서다

  # canon: {"schema":1,"at":"2026-12-22T17:57:42Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:photo-pick-order.F1
  @record.photo.19
  Scenario: 떼고 바로 되돌리기를 누른 사진은 떼기 전 자리로 돌아간다
    Given 세 장이 고른 순서로 붙어 있다
    When 가운데 사진을 떼고 되돌리기를 누른다
    Then 서버와 화면에서 가운데 자리에 있다

  # canon: {"schema":1,"at":"2026-12-22T17:57:47Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-pick-order.F2
  @record.photo.20
  Scenario: 기기가 자리를 적지 못해도 사진은 고른 순서로 올라간다
    Given 기기 저장소가 자리를 받지 않는다
    When 세 장을 고르고 실패한 업로드를 다시 해본다
    Then 세 장이 고른 순서로 붙고 자리 저장 실패가 운영 지표에 남는다

  # canon: {"schema":1,"at":"2026-12-22T17:57:50Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-pick-order.F2
  @record.photo.21
  Scenario: 한 장의 원본 저장에 실패해도 나머지는 올라가고 다시 하면 제자리에 들어간다
    Given 가운데 사진의 원본을 기기가 저장하지 못한다
    When 세 장을 고르고 안내에서 다시 해본다
    Then 먼저 두 장이 올라가고 가운데에 표시가 남았다가 다시 한 사진이 그 자리에 들어간다

  # canon: {"schema":1,"at":"2026-12-22T17:57:53Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-pick-order.F2
  @record.photo.22
  Scenario: 읽지 못한 사진은 다시 켠 뒤에도 그 자리에 남고 다시 고른 사진이 그 칸에 들어간다
    Given 세 장 중 가운데를 읽지 못했다
    When 띠를 닫고 앱을 다시 켠 뒤 칸을 눌러 다시 고른다
    Then 첫 사진은 그 칸에 남는 사진은 맨 뒤에 들어가고, 사진을 줄이는 동안의 다시 해보기 단추는 눌리지 않는다

  # canon: {"schema":1,"at":"2026-12-22T17:57:58Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-pick-order.F2
  @record.photo.23
  Scenario: 고르기를 취소한 뒤 사진 추가로 고른 사진은 맨 뒤에 붙고 자리는 남는다
    Given 읽지 못한 자리가 있다
    When 다시 해보기로 연 고르기를 취소하고 사진 추가로 고른다
    Then 새 사진은 맨 뒤이고 읽지 못한 자리는 그대로다

  # canon: {"schema":1,"at":"2026-12-22T17:58:02Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-pick-order.F2
  @record.photo.24
  Scenario: 원인이 섞인 띠의 다시 해보기는 다시 해서 될 사진만 다시 한다
    Given 못 읽은 사진과 열 수 없는 사진 또는 원본이 남은 사진이 함께 실패했다
    When 띠의 다시 해보기를 누른다
    Then 원본이 남은 사진은 다시 줄이고 못 읽은 칸은 고른 사진으로 채우며 열 수 없는 칸에는 다시 해보기가 없다

  # canon: {"schema":1,"at":"2026-12-22T17:58:05Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:photo-pick-order.F2
  @record.photo.25
  Scenario: 닫기는 칸을 남기고 지우기는 한 번 묻고 확인해야 없앤다
    Given 줄이지 못한 자리가 있다
    When 닫기를 누르고, 지우기를 눌러 취소한 뒤 다시 확인한다
    Then 닫기와 취소에는 칸이 남고 확인하면 다시 켠 뒤에도 없다

  # canon: {"schema":1,"at":"2026-12-22T17:58:09Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-pick-order.F2
  @record.photo.26
  Scenario: 읽는 중에 닫았다 켜면 담지 못한 장수만큼 칸과 알림이 나온다
    Given 파일을 다 읽기 전에 앱이 닫힌다
    When 앱을 다시 켠다
    Then 담지 못한 자리가 못 읽음 칸이 되고 알림이 한 번 뜨며, 원본을 다시 줄이는 것을 기다리지 않고, 다른 창이 읽는 중인 자리는 건드리지 않는다

  # canon: {"schema":1,"at":"2026-12-22T17:58:12Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-pick-order.F2
  @record.photo.27
  Scenario: 원본이 남은 실패는 다시 켠 뒤에 다시 해보기로만 제자리에서 다시 줄인다
    Given 줄이는 중 알 수 없는 문제로 한 장이 실패했다
    When 앱을 다시 켜고 칸을 눌러 다시 해본다
    Then 저절로 다시 줄이지 않고, 누르면 새로 고르지 않고 그 자리에 붙는다

  # canon: {"schema":1,"at":"2026-12-22T17:58:17Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-pick-order.F2
  @record.photo.28
  Scenario: 다른 계정에는 자리 칸이 안 보이고 올라가지 않는다
    Given 한 계정에 읽지 못한 자리와 대기 중인 사진이 있다
    When 다른 계정이 같은 기기에서 앱을 연다
    Then 자리 칸이 안 보이고 올라가지 않으며 원래 계정으로 돌아오면 그대로다

  # canon: {"schema":1,"at":"2026-12-22T17:58:24Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-pick-order.F2
  @record.photo.29
  Scenario: 다시 켠 뒤 자리 칸은 사진 칸과 한 번에 그려져 칸과 일기가 옮겨 가지 않는다
    Given 실패한 자리와 붙은 사진이 있는 날이다
    When 그날을 다시 열거나 저장소가 자리를 늦게 답한다
    Then 자리 없는 화면이 먼저 그려졌다가 바뀌지 않고, 늦게 온 자리는 그 방문에 끼워 넣지 않는다

  # canon: {"schema":1,"at":"2026-12-22T17:58:30Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-pick-order.F2
  @record.photo.30
  Scenario: 이전 판이 원본을 처리한 뒤 다시 열면 알림도 유령 자리도 없다
    Given 원본이 남은 실패 자리를 이전 판이 올렸거나 다시 실패해 지웠다
    When 새 판을 다시 열고 그 사진을 뗀다
    Then 알림과 실패 칸이 없고 남은 자리 기록도 없다

  # canon: {"schema":1,"at":"2026-12-22T17:58:35Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-pick-order.F2
  @record.photo.31
  Scenario: 자리를 담는 저장소는 이전 판의 원본을 그대로 열고 이전 판 선언으로도 열린다
    Given 이전 판이 만든 저장소와 새 판이 만든 저장소가 있다
    When 서로 다른 판의 선언으로 연다
    Then 원본과 자리가 남고 열려 있던 이전 창도 이어서 일한다

  # canon: {"schema":1,"at":"2026-12-22T19:49:35Z","actor":{"agent_id":"PhotoOrderBuild","role":"implementer","session_id":"photo-order-build-20261223"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-pick-order.F2
  @record.photo.32
  Scenario: 연결 없이 더한 한 장은 줄이기가 끝나도 칸 수가 늘었다 줄지 않는다
    Given 연결이 없는 날에 사진 칸이 비어 있다
    When 한 장을 더해 줄이기가 끝난다
    Then 줄이는 칸 하나가 기기의 사진 칸 하나로 바뀌고 서버에 사진을 묻지 않는다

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
