Feature: routine check
  # canon: {"schema":1,"at":"2026-11-25T15:42:03Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T15:42:03Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-check.F1
  @routine.check.01
  Scenario: 월·수·금 루틴의 수요일에 스티커가 붙고 종류는 계획이다
    Given 월·수·금 루틴이 있다
    When 수요일에 스티커를 붙인다
    Then 스티커 하나가 planned로 붙고 StickerPlaced 사건이 쌓인다

  # canon: {"schema":1,"at":"2026-11-25T15:42:03Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-check.F1
  @routine.check.02
  Scenario: 앞날과 보관된 루틴에는 붙지 않는다
    Given 루틴이 있고 보관된 루틴이 있다
    When 내일 날짜나 보관된 루틴에 붙인다
    Then 앞날은 400 INPUT_INVALID(/on)이고 보관된 루틴은 409 ROUTINE_CONFLICT다

  # canon: {"schema":1,"at":"2026-11-25T15:42:04Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:edge
  @flow:routine-check.F1
  @routine.check.03
  Scenario: 같은 루틴은 하루에 스티커가 하나다
    Given 스티커가 붙은 날이 있다
    When 다른 id로 같은 날에 붙이고 같은 key로 다시 보낸다
    Then 다른 id는 409 STICKER_CONFLICT이고 같은 key의 재시도는 같은 답이다

  # canon: {"schema":1,"at":"2026-11-25T15:42:04Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-check.F2
  @routine.check.04
  Scenario: 스티커를 떼면 사라지고 붙임과 뗌이 기록으로 남는다
    Given 붙인 스티커가 있다
    When 뗀다
    Then 목록에서 사라지고 journal에 StickerPlaced와 StickerRemoved가 있다

  # canon: {"schema":1,"at":"2026-11-25T15:42:04Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-check.F2
  @routine.check.05
  Scenario: 이미 뗀 스티커의 뗌은 404다
    Given 이미 뗀 스티커가 있다
    When 다시 뗀다
    Then 404 STICKER_NOT_FOUND다

  # canon: {"schema":1,"at":"2026-11-25T15:42:05Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-check.F3
  @routine.check.06
  Scenario: 지난 금요일에 소급해서 붙이면 그 날의 스티커로 나타난다
    Given 루틴이 지난주부터 있다
    When 지난 금요일에 붙이고 그 달을 읽는다
    Then 그 금요일의 스티커가 planned로 있다

  # canon: {"schema":1,"at":"2026-11-25T15:42:05Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-check.F3
  @routine.check.07
  Scenario: 루틴이 생기기 전 날짜에는 붙지 않는다
    Given 오늘 만든 루틴이 있다
    When 어제에 붙인다
    Then 400 INPUT_INVALID이고 error.field가 /on이다

  # canon: {"schema":1,"at":"2026-11-25T15:42:06Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-check.F4
  @routine.check.08
  Scenario: 한 달의 스티커를 QUERY로 읽어 달력에 놓는다
    Given 여러 루틴에 여러 날의 스티커가 있다
    When 한 달 범위로 스티커를 읽는다
    Then 그 달의 스티커만 날짜 순으로 오고 다음 달 것은 없다

  # canon: {"schema":1,"at":"2026-11-25T15:42:06Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:happy
  @flow:routine-check.F5
  @routine.check.09
  Scenario: 월·수·금 루틴의 한 주에서 수요일을 쉬고 월·금에 붙이면 성취는 2 나누기 2다
    Given 월·수·금 루틴과 수요일 쉬는 날이 있다
    When 월·금에 스티커를 붙이고 성취를 계산한다
    Then 회차 2, 스티커 2다

  # canon: {"schema":1,"at":"2026-11-25T15:42:06Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-check.F5
  @routine.check.10
  Scenario: 쉬는 날과 계획에 없는 요일은 회차가 아니다
    Given 월·수·금 루틴과 수요일 쉬는 날이 있다
    When 화요일과 쉬는 수요일이 회차인지 본다
    Then 둘 다 회차가 아니고 연속 기록은 어디에도 없다

  # canon: {"schema":1,"at":"2026-11-25T22:15:31Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:routine
  @lane:behavior
  @case:failure
  @flow:routine-check.F4
  @routine.check.11
  Scenario: 달력의 루틴 스티커를 읽지 못하면 이유와 다시 시도가 보이고 실패한 읽기만 다시 읽는다
    Given 이번 달의 루틴 스티커 읽기가 서버 오류로 실패한다
    When 달력을 연다
    Then 이유와 다시 시도가 보이고 다시 시도하면 실패한 읽기만 다시 읽는다
