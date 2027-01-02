Feature: record photo-status
  # canon: {"schema":1,"at":"2026-12-23T07:58:00Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}

  # canon: {"schema":1,"at":"2026-12-23T07:58:00Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:photo-status.F1
  @record.photo-status.01
  Scenario: 줄이는 중, 올리는 중, 올렸어요가 차례로 보이고 3초 뒤 빈다
    Given 고른 사진 세 장이 있다
    When `사진 추가`로 세 장을 올린다
    Then 상태 칸이 `줄이는 중`, `3장 올리는 중`, `3장 올렸어요`를 차례로 말한다
    And `3장 올렸어요`는 3초 뒤 없어지고 상태 칸의 자리는 남는다

  # canon: {"schema":1,"at":"2026-12-23T07:58:08Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-status.F1
  @record.photo-status.02
  Scenario: 여러 상태가 겹치면 순위대로 하나만 말하고 수는 못 올린 전부다
    Given 그날에 못 올린 사진과 보내는 중인 사진이 함께 있다
    When 상태 칸을 본다
    Then 순위가 가장 앞선 상태 하나만 말한다
    And 실패를 말할 때의 수는 그날 못 올린 사진 전부다

  # canon: {"schema":1,"at":"2026-12-23T07:58:14Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-status.F1
  @record.photo-status.03
  Scenario: 10초를 넘기면 `시간이 걸려요 n/m`
    Given 줄이는 데 오래 걸리는 사진 세 장을 골랐다
    When 고른 지 10초가 넘는다
    Then 상태 칸이 `시간이 걸려요 2/3`처럼 말하고 `n/m`이 남는다

  # canon: {"schema":1,"at":"2026-12-23T07:58:22Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F1
  @record.photo-status.04
  Scenario: 올리기 실패와 자동 재시도 성공에서 목록과 일기가 움직이지 않는다
    Given 일기가 있는 날에 올리기가 한 번 끊긴다
    When 자동 재시도가 성공한다
    Then 실패할 때와 성공할 때 목록과 일기의 y가 1px도 바뀌지 않는다

  # canon: {"schema":1,"at":"2026-12-23T07:58:26Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F1
  @record.photo-status.05
  Scenario: 360px, 402px, 글자 150%에서 말이 잘리지 않고 상태에 따라 줄 높이가 바뀌지 않는다
    Given 360px과 402px 창, 글자 150%다
    When 상태 칸이 순위마다의 말을 한다
    Then 말이 잘리지 않는다
    And 상태가 바뀌어도 줄 높이가 같다

  # canon: {"schema":1,"at":"2026-12-23T07:58:31Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:photo-status.F2
  @record.photo-status.06
  Scenario: `다시 해보기` 한 번에 그날의 다시 할 사진이 올라간다
    Given 그날에 다시 할 수 있는 실패 사진이 두 장 있다
    When 상태 칸의 `다시 해보기`를 한 번 누른다
    Then 두 장이 함께 올라가고 `2장 올렸어요`가 된다
    And 누른 단추는 상태가 바뀔 때까지 눌리지 않는다

  # canon: {"schema":1,"at":"2026-12-23T07:58:39Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F2
  @record.photo-status.07
  Scenario: 다시 끊기면 같은 자리에 남고 단추가 다시 눌린다
    Given 한 번 끊긴 사진이 있다
    When `다시 해보기`를 누른 요청도 끊긴다
    Then 같은 자리에 `!`가 남고 단추가 다시 눌린다

  # canon: {"schema":1,"at":"2026-12-23T07:58:52Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:photo-status.F3
  @record.photo-status.08
  Scenario: 원인마다 이유와 단추
    Given 원인이 서로 다른 못 올린 사진들이 있다
    When `!` 사진을 눌러 시트를 연다
    Then 원인마다 이유 한 줄과 단추가 brief의 표와 글자까지 같다
    And 상태 칸을 누르면 상태 칸이 말하는 순위의 첫 실패가 나온다

  # canon: {"schema":1,"at":"2026-12-23T07:58:59Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:photo-status.F3
  @record.photo-status.09
  Scenario: `다른 사진 고르기`가 같은 순서에 들어간다
    Given 네 번째 사진을 못 올렸다
    When 시트에서 `다른 사진 고르기`로 새 사진을 고른다
    Then 새 사진이 네 번째 순서에 들어가고 옛 사진은 없어진다
    And 담는 동안 시트의 단추는 눌리지 않고 담기면 시트가 닫힌다

  # canon: {"schema":1,"at":"2026-12-23T07:59:13Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F3
  @record.photo-status.10
  Scenario: 취소하면 남고, 지운 사진은 다시 켜도 없다
    Given 못 올린 사진의 시트가 열려 있다
    When 고르기를 취소하거나 지우기 확인에서 `취소`를 누른다
    Then 사진이 그대로 남는다
    And `지우기`를 확인한 사진은 연결해도 다시 켜도 나타나지 않는다

  # canon: {"schema":1,"at":"2026-12-23T07:59:26Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F3
  @record.photo-status.11
  Scenario: 답만 못 받은 attach를 지워도 사진이 돌아오지 않고 거절 기록이 늘지 않는다
    Given 서버가 attach를 받았는데 답이 기기에 오지 않았다
    When 그 사진을 `지우기`한다
    Then 사진이 다시 나타나지 않는다
    And `반영하지 못한 기록`이 늘지 않는다

  # canon: {"schema":1,"at":"2026-12-23T07:59:33Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-status.F3
  @record.photo-status.12
  Scenario: `다음 사진`과 `첫 사진`, 줄은 제자리
    Given 그날에 못 올린 사진이 두 장 있다
    When 시트에서 `다음 사진`을 누르고 다시 `첫 사진`을 누른다
    Then 맨 아랫줄이 `못 올린 사진 1/2`, `2/2`로 바뀌며 두 사진을 차례로 보인다
    And 시트 높이가 달라져도 그 줄은 제자리다

  # canon: {"schema":1,"at":"2026-12-23T07:59:39Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F3
  @record.photo-status.13
  Scenario: 시트를 연 채 올라가면 닫히지 않고 단추가 아무것도 지우지 않는다
    Given 못 올린 사진의 시트가 열려 있다
    When 자동 재시도로 그 사진이 올라간 뒤 `지우기`를 누른다
    Then 시트는 저절로 닫히지 않았고 누른 뒤에 닫힌다
    And 올라간 사진은 지워지지 않는다

  # canon: {"schema":1,"at":"2026-12-23T07:59:48Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:photo-status.F4
  @record.photo-status.14
  Scenario: 다른 탭에서 눌러 가장 최근 실패한 날의 사진이 보이고 뒤로 가면 돌아온다
    Given 지난 두 날에 못 올린 사진이 있고 다른 탭에 있다
    When 앱 바의 표시를 누른다
    Then 가장 최근 날의 사진 줄이 앱 바 바로 아래에 오고 실패한 사진이 보인다
    And 뒤로 가면 누른 화면이다

  # canon: {"schema":1,"at":"2026-12-23T08:00:00Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-status.F4
  @record.photo-status.15
  Scenario: 다른 상태가 함께 있으면 `지금 상태` 시트를 거친다
    Given 못 올린 사진이 있고 `반영하지 못한 기록`도 있다
    When 앱 바의 표시를 누른다
    Then `지금 상태` 시트가 열리고 첫 줄 `사진 2장을 못 올렸어요 · 보기`가 그 사진 줄로 간다

  # canon: {"schema":1,"at":"2026-12-23T08:00:33Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-status.F4
  @record.photo-status.16
  Scenario: 840px 이상 달력에서는 곁의 하루가 바뀐다
    Given 840px 이상 창의 달력 탭이고 다른 날에 못 올린 사진이 있다
    When 앱 바의 표시를 누른다
    Then 탭을 옮기지 않고 곁의 하루가 그날로 바뀌어 사진이 보인다

  # canon: {"schema":1,"at":"2026-12-23T08:00:47Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F4
  @record.photo-status.17
  Scenario: 거절된 사진은 한 번만 세고 연결 대기는 빨간 수에 안 든다
    Given 서버가 거절한 사진 한 장과 연결을 기다리는 사진이 있다
    When 앱 바를 본다
    Then 거절된 사진은 한 번만 센다
    And 연결 대기만 있으면 빨간 장수가 없다

  # canon: {"schema":1,"at":"2026-12-23T08:00:55Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F4
  @record.photo-status.18
  Scenario: 크게 보기를 연 동안의 실패는 알림 한 번이고 닫은 뒤 앱 바에 있다. 앱 바가 보이는 화면에서는 알림이 없다
    Given 크게 보기를 연 채 사진 한 묶음을 올린다
    When 그 묶음의 사진이 실패한다
    Then `사진 N장을 못 올렸어요.` 알림이 한 번만 뜨고 화면은 밀리지 않으며 닫은 뒤에는 앱 바에 장수가 있다
    And 앱 바가 보이는 화면에서 실패하면 알림이 뜨지 않는다

  # canon: {"schema":1,"at":"2026-12-23T08:01:01Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:photo-status.F5
  @record.photo-status.19
  Scenario: 거절된 사진이 다시 켠 뒤에도 그 자리에 있고 시트에서 다시 보낸다
    Given 서버가 사진을 거절했다
    When 앱을 다시 켜고 그 사진의 시트에서 `다시 보내기`를 누른다
    Then 거절된 사진이 다시 켠 뒤에도 고른 자리에 있었다
    And 그 사진이 다시 보내진다

  # canon: {"schema":1,"at":"2026-12-23T08:01:06Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F5
  @record.photo-status.20
  Scenario: 다른 계정에는 거절된 사진이 안 보인다
    Given 한 사람의 기기에 거절된 사진이 있다
    When 다른 계정으로 로그인한다
    Then 그 사진이 어느 자리에도 보이지 않는다

  # canon: {"schema":1,"at":"2026-12-23T08:01:12Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:photo-status.F6
  @record.photo-status.21
  Scenario: 다섯 자리에서 같은 상태 칸과 시트
    Given 그날에 못 올린 사진이 있다
    When 하루, 돌아보기, 사진첩 카드, 사진첩 윗줄, `반영하지 못한 기록`을 차례로 연다
    Then 다섯 자리가 같은 상태 칸의 말을 하고 같은 사진의 같은 시트를 연다

  # canon: {"schema":1,"at":"2026-12-23T08:01:16Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F6
  @record.photo-status.22
  Scenario: 154px 카드의 높이가 그대로이고 단추가 가리지 않으며 올라가도 카드가 새로 생기지 않는다
    Given 사진첩의 154px 카드의 날에 사진을 올린다
    When 상태가 올리는 중, 못 올림, 올림으로 바뀐다
    Then 카드의 높이와 모든 카드의 y가 같고 단추가 탭 막대에 가리지 않는다
    And 올라간 뒤에도 머무는 동안 카드가 새로 생기지 않는다

  # canon: {"schema":1,"at":"2026-12-23T08:01:21Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F7
  @record.photo-status.23
  Scenario: 연결 없이 고르고 닫았다 켜도 자리와 순서가 남는다
    Given 연결이 없다
    When 사진을 고르고 앱을 닫았다 켠 뒤 연결한다
    Then 고른 자리와 순서가 남아 그 순서로 올라간다
    And 읽기 전에 닫힌 자리는 못 읽음으로 남는다

  # canon: {"schema":1,"at":"2026-12-23T08:01:28Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F8
  @record.photo-status.24
  Scenario: 실패는 한 번 읽고, 새 실패는 다시 한 번 읽는다
    Given 화면 낭독기를 켰고 못 올린 사진이 하나 있다
    When 새 사진이 또 실패한다
    Then 실패는 앱 바가 한 번 읽고 새 실패에 한 번 더 읽는다
    And 상태 칸은 진행과 올림만 읽고 %는 읽지 않는다

  # canon: {"schema":1,"at":"2026-12-23T08:01:36Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:photo-status.F8
  @record.photo-status.25
  Scenario: 누른 것이 사라진 뒤의 초점
    Given 키보드로 못 올린 사진을 다룬다
    When `다시 해보기`, `다른 사진 고르기`, `지우기`, `떼기`, `되돌리기`를 누른다
    Then 누른 것이 사라져도 초점이 brief F8의 표대로 옮겨 가고 본문으로 빠지지 않는다

  # canon: {"schema":1,"at":"2026-12-23T08:01:43Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:photo-status.F3
  @record.photo-status.26
  Scenario: 못 읽은 칸에서 여러 장을 고르면 같은 묶음의 못 읽은 칸을 앞에서부터 채우고 남는 사진만 맨 뒤
    Given 읽다가 닫혀 못 읽은 칸이 같은 묶음에 셋 있다
    When 한 칸의 `다른 사진 고르기`에서 네 장을 고른다
    Then 누른 칸부터 세 칸이 고른 순서로 채워지고 남는 한 장만 맨 뒤에 붙는다
    And 앱 바의 장수가 없어진다

  # canon: {"schema":1,"at":"2026-12-23T08:01:51Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F3
  @record.photo-status.27
  Scenario: 다른 창에서 지운 사진의 열린 시트 단추는 아무것도 바꾸지 않는다
    Given 창 둘에서 같은 못 올린 사진의 시트를 열었다
    When 한쪽에서 지운 뒤 다른 쪽의 단추를 누른다
    Then 아무것도 바뀌지 않고 시트가 닫힌다

  # canon: {"schema":1,"at":"2026-12-23T08:01:58Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-status.F2
  @record.photo-status.28
  Scenario: 자동 재시도 중에는 `!`, 알약, 장수가 그대로이고 고리가 없다
    Given 못 올린 사진이 자동 재시도 중이다
    When 재시도 요청이 나가 있다
    Then `!`, 알약, 장수가 그대로이고 고리가 없으며 `다시 해보기`가 눌린다

  # canon: {"schema":1,"at":"2026-12-23T08:02:03Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-status.F6
  @record.photo-status.29
  Scenario: 카드가 창 밖일 때 윗줄에서 고르면 윗줄이 말하고 스크롤해도 옮겨 가지 않는다
    Given 고른 날의 카드가 창 밖이다
    When 윗줄의 `사진 추가`로 고르고 그 카드로 스크롤한다
    Then 윗줄이 계속 말하고 카드는 말하지 않는다

  # canon: {"schema":1,"at":"2026-12-23T08:02:09Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F5
  @record.photo-status.30
  Scenario: 기록 화면의 올라간 줄과 거절된 줄은 다시 열기 전까지 자리를 지킨다
    Given `반영하지 못한 기록`에 올리는 중인 사진 줄과 거절될 사진 줄이 있다
    When 한 줄은 올라가고 한 줄은 거절된다
    Then 두 줄이 그 자리에서 `올렸어요`와 `못 올렸어요 ›`가 되고 접히거나 자리를 바꾸지 않는다
    And 목록을 다시 열 때 정리한다

  # canon: {"schema":1,"at":"2026-12-23T08:02:19Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-status.F6
  @record.photo-status.31
  Scenario: 돌아보기에서 연결 없이 떼기만 하면 상태 칸이 `아직 올리지 못했어요`를 말한다
    Given 돌아보기의 `사진 & 일기`이고 연결이 없다
    When 올라간 사진을 `떼기`만 한다
    Then 상태 칸이 `아직 올리지 못했어요`를 말하고 제목 옆에는 그 말이 없다

  # canon: {"schema":1,"at":"2026-12-23T08:02:26Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F1
  @record.photo-status.32
  Scenario: 못 올린 날에 새 사진을 더해도 못 올린 칸과 장수가 남는다
    Given 그날에 못 올린 사진이 한 장 있다
    When 두 장을 더 올린다
    Then 못 올린 칸과 장수가 남고 새 사진은 맨 뒤에 올라간다

  # canon: {"schema":1,"at":"2026-12-23T08:02:32Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F2
  @record.photo-status.33
  Scenario: 누른 직후 연결이 끊기면 연결 대기가 되고 연결되면 올라간다
    Given 못 올린 사진이 있다
    When `다시 해보기`를 누른 직후 연결을 끊었다가 다시 잇는다
    Then `연결되면 1장 올려요`가 되었다가 누르지 않아도 올라간다

  # canon: {"schema":1,"at":"2026-12-23T08:02:37Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F3
  @record.photo-status.34
  Scenario: 새 사진을 읽거나 저장하지 못하면, 또 담는 동안 앱을 닫으면 옛 사진이 남는다
    Given 못 올린 사진의 시트에서 `다른 사진 고르기`를 한다
    When 새 사진을 읽지 못하거나, 저장 공간이 없거나, 담는 동안 앱을 닫는다
    Then 옛 사진이 그 자리에 남는다
    And 읽기와 저장의 실패는 알림이 뜨고 시트가 남는다

  # canon: {"schema":1,"at":"2026-12-23T08:02:41Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F3
  @record.photo-status.35
  Scenario: 실패 두 장 중 하나를 바꾸면 새 사진이 올라간다
    Given 두 장이 실패한 날이다
    When 한 장을 `다른 사진 고르기`로 바꾼다
    Then 남은 실패 한 장과 상관없이 새 사진이 올라간다
    And 실패 사진과 새 사진 사이에 사진이 아닌 대기 기록이 있어도 아직 보내 보지 않은 새 사진은 못 올림으로 보이지 않는다

  # canon: {"schema":1,"at":"2026-12-23T08:02:45Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F3
  @record.photo-status.36
  Scenario: 고르는 동안 대상이 올라가거나 바뀌면 고른 사진은 맨 뒤에 붙는다
    Given 못 올린 사진의 `다른 사진 고르기`를 열었다
    When 고르는 동안 그 사진이 올라가거나 다른 창에서 바뀐다
    Then 아무것도 지우지 않고 고른 사진이 모두 맨 뒤에 붙는다
    And 이미 담은 파일은 두 번 담기지 않는다

  # canon: {"schema":1,"at":"2026-12-23T08:02:49Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F3
  @record.photo-status.37
  Scenario: `지우기`를 저장하지 못하면 알리고 사진과 시트를 둔다
    Given 기기에 저장할 수 없다
    When `지우기`를 확인한다
    Then 알림이 뜨고 사진과 시트가 남는다

  # canon: {"schema":1,"at":"2026-12-23T08:02:53Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-status.F3
  @record.photo-status.38
  Scenario: 연결 없이 못 올린 사진을 지우면 안 보낸 기록이 생기지 않는다
    Given 연결이 없고 못 올린 사진이 있다
    When 그 사진을 `지우기`한다
    Then `아직 올리지 못했어요`와 안 보낸 기록이 생기지 않는다

  # canon: {"schema":1,"at":"2026-12-23T08:03:00Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F4
  @record.photo-status.39
  Scenario: 못 올린 사진을 떼면 장수가 줄고 되돌리면 다시 보내며, 뒤의 사진은 막히지 않는다
    Given 못 올린 사진이 있다
    When 크게 보기에서 `떼기`한 뒤 `되돌리기`를 누른다
    Then 떼면 앱 바의 장수가 바로 줄고 되돌리면 사진이 돌아와 다시 보낸다
    And 뗀 뒤에 더한 사진은 막히지 않고 올라간다

  # canon: {"schema":1,"at":"2026-12-23T08:03:14Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F4
  @record.photo-status.40
  Scenario: 저장에 실패한 사진이 앱 바 수에 든다
    Given 기기 저장에 실패한 사진이 한 장 있다
    When 앱 바를 본다
    Then 못 올린 장수가 1이다

  # canon: {"schema":1,"at":"2026-12-23T08:03:18Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:photo-status.F6
  @record.photo-status.41
  Scenario: 올라간 뒤 사진첩에 돌아오면 카드에 있다
    Given 하루 탭에서 사진을 더했거나 올리는 중에 사진첩을 나갔다
    When 올라간 뒤 사진첩에 돌아온다
    Then 카드에 그 사진이 있다

  # canon: {"schema":1,"at":"2026-12-23T08:03:21Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F6
  @record.photo-status.42
  Scenario: 머무는 동안 폴더와 `이 달의 한 장`의 아래가 밀리지 않는다
    Given 사진, 감정, 일기가 없던 지난 달의 사진첩과 `이 달의 한 장`이다
    When 사진을 올리고 그 화면에 머문다
    Then 폴더와 `이 달의 한 장` 아래 내용의 y가 같다
    And 다시 들어오면 사진이 있다

  # canon: {"schema":1,"at":"2026-12-23T08:03:25Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F6
  @record.photo-status.43
  Scenario: 연결 없이 처음 보는 달에서는 윗줄이 말한다
    Given 연결이 없고 처음 보는 달이다
    When 윗줄에서 사진 한 장을 고른다
    Then 윗줄이 `연결되면 1장 올려요`를 말한다

  # canon: {"schema":1,"at":"2026-12-23T08:03:29Z","actor":{"agent_id":"PhotoContract","role":"implementer","session_id":"01a2a1e2-63ab-716a-81f8-ab6eb9e65a75"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-status.F5
  @record.photo-status.44
  Scenario: 사진을 바꾼 기록 줄은 그 자리에 있고 초점이 남는다
    Given `반영하지 못한 기록`의 못 올린 사진 줄이 있다
    When 시트에서 `다른 사진 고르기`로 바꾼다
    Then 그 줄이 제자리에서 새 사진의 상태를 말하고 줄이는 동안에는 `줄이는 중`이다
    And 초점이 그 줄에 남는다

  # canon: {"schema":1,"at":"2026-12-23T14:36:27Z","actor":{"agent_id":"PhotoJudgeFix","session_id":"01a2a2a1-fa48-73f7-ba86-86cfc0a60d77"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:photo-status.F6
  @record.photo-status.45
  Scenario: 사진첩의 첫 프레임부터 기기의 사진이 그날의 카드에 있다
    Given 사진을 골라 올리는 중이거나 못 올린 사진이 있다
    When 사진첩에 들어온다
    Then 첫 프레임에 그날의 카드에 그 사진이 있고 카드가 없던 날이면 카드도 서 있다

  # canon: {"schema":1,"at":"2026-12-23T14:39:03Z","actor":{"agent_id":"PhotoJudgeFix","session_id":"01a2a2a1-fa48-73f7-ba86-86cfc0a60d77"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-status.F6
  @record.photo-status.46
  Scenario: 머무는 동안 카드는 없어지지 않고, 사진이 있는 더미에 더한 사진은 그날 사진이 끝난 뒤 얹힌다
    Given 사진첩에 더미에 사진이 있는 카드가 있다. 처음부터 있었거나, 글만 있던 카드에서 고른 사진으로 선 것이다
    And 그 카드에 사진을 더한다
    When 그날 사진이 다 올라가거나 실패한다
    Then 같은 카드의 더미와 장수에 그 사진이 들고 카드는 없어지지 않는다
    And 카드의 크기와 자리는 바뀌지 않는다

  # canon: {"schema":1,"at":"2026-12-23T14:43:00Z","actor":{"agent_id":"PhotoJudgeFix","session_id":"01a2a2a1-fa48-73f7-ba86-86cfc0a60d77"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:photo-status.F6
  @record.photo-status.47
  Scenario: 셋을 넘는 사진과 지운 사진은 지어 세지 않고 자리는 남는다
    Given 서버의 사진이 셋인 날이나 카드의 사진을 다 지운 날이다
    When 답을 못 받은 사진이 있거나 마지막 사진을 지운다
    Then 그 사진을 `+N장`에 한 번 더 세지 않고 다 지운 자리는 빈 칸으로 남는다

  # canon: {"schema":1,"at":"2026-12-23T14:44:10Z","actor":{"agent_id":"PhotoJudgeFix","session_id":"01a2a2a1-fa48-73f7-ba86-86cfc0a60d77"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:photo-status.F6
  @record.photo-status.48
  Scenario: 올리는 중에 다른 계정이 들어오면 앞 계정의 카드와 사진이 보이지 않는다
    Given 두 계정이 쓰는 기기의 사진첩에서 한 계정의 사진이 올라가는 중이다
    When 다른 계정이 들어온다
    Then 앞 계정의 카드와 사진이 나가는 화면 말고는 보이지 않고 늦게 온 앞 계정의 쓰기가 새 계정의 카드에 얹히지 않는다

  # canon: {"schema":1,"at":"2027-01-02T01:36:50Z","actor":{"agent_id":"AlbumBrief218","role":"planner"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:album-words-card-photo.F1
  @record.photo-status.49
  Scenario: 글만 있는 카드에서 고른 사진이 고른 때 자리를 내고 보인다
    Given 사진첩에 글만 있는 카드가 있고 같은 칸 아래에 다른 카드가 있다
    When 그 카드의 `사진 추가`로 사진 한 장을 고른다
    Then 올리기를 기다리지 않고 카드가 200ms 안팎으로 이어서 늘어 더미 자리를 낸다
    And 기기가 줄인 그 사진이 더미에 옅게 나타나고 글은 남는다
    And 올라간 뒤에도 카드의 높이와 모든 카드의 y가 1px도 바뀌지 않는다

  # canon: {"schema":1,"at":"2027-01-02T01:36:51Z","actor":{"agent_id":"AlbumBrief218","role":"planner"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:album-words-card-photo.F1
  @record.photo-status.50
  Scenario: 여러 장을 골라도 자리는 한 번이고 셋까지 겹친다
    Given 사진첩에 글만 있는 카드가 있다
    When 그 카드의 `사진 추가`로 다섯 장을 고른다
    Then 카드는 한 번만 늘고 높이는 한 장을 골랐을 때와 같다
    And 고른 순서의 앞 셋이 겹치고, 상태 칸이 말을 마치면 `+2장`이 보인다

  # canon: {"schema":1,"at":"2027-01-02T01:36:52Z","actor":{"agent_id":"AlbumBrief218","role":"planner"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:album-words-card-photo.F1
  @record.photo-status.51
  Scenario: 고르기를 취소하면 아무것도 움직이지 않는다
    Given 사진첩에 글만 있는 카드가 있다
    When 그 카드의 `사진 추가`를 누르고 고르기를 취소한다
    Then 모든 카드의 높이와 y, 스크롤 자리가 그대로다
    And 더미가 없고 상태 칸은 말이 없다

  # canon: {"schema":1,"at":"2027-01-02T01:36:52Z","actor":{"agent_id":"AlbumBrief218","role":"planner"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:album-words-card-photo.F2
  @record.photo-status.52
  Scenario: 보내기가 실패하거나 거절돼도 카드의 크기와 자리는 그대로다
    Given 글만 있던 카드에서 사진을 골라 더미 자리가 났다
    When 올리기가 끊기거나 서버가 그 사진을 거절한다
    Then 모든 카드의 높이와 y가 그대로이고 더미의 사진이 남는다
    And 상태 칸이 못 올렸다고 말하고 누르면 시트가 열린다
    And 거절된 사진은 `+N장`에 세지 않는다

  # canon: {"schema":1,"at":"2027-01-02T01:36:53Z","actor":{"agent_id":"AlbumBrief218","role":"planner"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:album-words-card-photo.F2
  @record.photo-status.53
  Scenario: 기기가 못 읽는 파일을 골라도 난 자리는 줄지 않는다
    Given 사진첩에 글만 있는 카드가 있다
    When 그 카드의 `사진 추가`로 기기가 열 수 없는 파일 하나를 고른다
    Then 더미 자리에 빈 타일이 남고 상태 칸이 못 올렸다고 말한다
    And 고른 때 난 뒤로 카드의 높이는 바뀌지 않는다

  # canon: {"schema":1,"at":"2027-01-02T01:36:54Z","actor":{"agent_id":"AlbumBrief218","role":"planner"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:album-words-card-photo.F2
  @record.photo-status.54
  Scenario: 연결 없이 골라도 고른 때 보이고 이어도 카드는 그대로다
    Given 사진첩을 읽은 뒤 연결이 끊겼고 글만 있는 카드가 있다
    When 그 카드의 `사진 추가`로 사진 한 장을 고른다
    Then 카드가 자리를 내고 기기의 사진이 보이며 상태 칸이 `연결되면 1장 올려요`를 말한다
    And 연결해 올라간 뒤에도 모든 카드의 높이와 y가 그대로다

  # canon: {"schema":1,"at":"2027-01-02T01:36:54Z","actor":{"agent_id":"AlbumBrief218","role":"planner"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:album-words-card-photo.F2
  @record.photo-status.55
  Scenario: 못 올린 사진을 다 지우면 빈 자리가 남고 다시 고르면 바로 선다
    Given 글만 있던 카드에서 고른 사진 한 장을 못 올렸다
    When 시트에서 `지우기`를 확인한다
    Then 더미 자리는 빈 타일로 남고 카드의 높이는 그대로다
    And 같은 카드에서 다시 고르면 올라가기를 기다리지 않고 새 사진이 그 자리에 보인다

  # canon: {"schema":1,"at":"2027-01-02T01:36:55Z","actor":{"agent_id":"AlbumBrief218","role":"planner"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:album-words-card-photo.F3
  @record.photo-status.56
  Scenario: 자리를 낸 카드가 가려지면 다 보이는 데까지만 스크롤한다
    Given 글만 있는 카드의 윗부분이 앱 바에, 또는 아랫부분이 탭 막대에 가려 있다
    When 그 카드에서 사진을 고른다
    Then 자리를 다 낸 카드가 앱 바와 탭 막대 사이에 보이는 데까지만 스크롤하고, 그보다 큰 카드는 윗변이 앱 바 바로 아래에 온다
    And 자리를 낸 카드가 처음부터 다 보이면 스크롤 자리가 0px도 바뀌지 않는다
    And 파일이 늦게 생기거나 올라가거나 실패할 때에는 스크롤하지 않는다

  # canon: {"schema":1,"at":"2027-01-02T01:36:55Z","actor":{"agent_id":"AlbumBrief218","role":"planner"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:album-words-card-photo.F3
  @record.photo-status.57
  Scenario: 다른 칸의 카드는 움직이지 않고 옆 칸으로 옮겨 가는 카드가 없다
    Given 두 칸으로 선 사진첩이고 글만 있는 카드 뒤에 카드가 여러 장 있다
    When 그 카드에서 사진을 고른다
    Then 같은 칸의 아래 카드만 이어서 내려간다
    And 다른 칸의 카드는 y가 그대로이고 어느 카드도 옆 칸으로 옮겨 가지 않는다

  # canon: {"schema":1,"at":"2027-01-02T01:36:56Z","actor":{"agent_id":"AlbumBrief218","role":"planner"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:album-words-card-photo.F1
  @record.photo-status.58
  Scenario: 움직임 줄이기에서는 자리가 바로 나고 사진만 옅게 나타난다
    Given 움직임 줄이기를 켰고 사진첩에 글만 있는 카드가 있다
    When 그 카드에서 사진을 고른다
    Then 첫 프레임에 더미 자리가 다 나 있고 아래 카드는 이미 옮겨 가 있다
    And 사진만 옅게 나타난다

  # canon: {"schema":1,"at":"2027-01-02T01:36:57Z","actor":{"agent_id":"AlbumBrief218","role":"planner"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:album-words-card-photo.F4
  @record.photo-status.59
  Scenario: 그 카드에서 고르지 않은 사진은 다음에 들어올 때 그린다
    Given 사진첩에 글만 있는 카드가 있다
    When 윗줄의 `사진 추가`로 그날의 사진을 고르거나 다른 창에서 그날에 사진을 더한다
    Then 그 카드에 더미가 생기지 않고 모든 카드의 높이와 y가 그대로다
    And 사진첩에 다시 들어오면 그 카드에 사진이 있다

  # canon: {"schema":1,"at":"2027-01-02T01:51:30Z","actor":{"agent_id":"Album218","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:album-words-card-photo.F3
  @record.photo-status.60
  Scenario: 고른 사진이 거절되거나 못 읽는 파일이어도 스크롤과 둘레 카드가 다시 움직이지 않는다
    Given 글만 있는 카드에서 사진을 골라 자리가 다 났고 화면은 그 카드가 다 보이는 데에 서 있다
    When 서버가 그 사진을 거절하거나 기기가 그 파일을 읽지 못한다
    Then 상태 칸이 못 올렸다고 말하고 스크롤 자리가 1px도 바뀌지 않는다
    And 그 카드와 둘레 카드의 높이와 y가 자리를 다 냈을 때 그대로다
