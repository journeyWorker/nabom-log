Feature: record empty
  # canon: {"schema":1,"at":"2026-11-25T16:09:35Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T16:09:35Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:empty-entry-rule.F1
  @record.empty.01
  Scenario: 감정을 눌렀다 해제한 날은 기록한 날이 아니고 해제 전에는 기록한 날이다
    Given 11/10에 감정을 눌렀다
    When 해제하기 전과 후에 기록한 날을 센다
    Then 해제 전에는 기록한 날이고 후에는 아니다

  # canon: {"schema":1,"at":"2026-11-25T16:09:35Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:empty-entry-rule.F2
  @record.empty.02
  Scenario: 글을 모두 지운 날과 공백만 저장한 날과 사진을 뗀 날은 기록한 날이 아니다
    Given 11/11에 일기를 썼다
    When 모두 지우고 공백만 저장하고 사진이 남은 날도 본다
    Then 지운 날과 공백만 남은 날은 아니고 사진이 남은 날은 기록한 날이다

  # canon: {"schema":1,"at":"2026-11-25T16:09:36Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:empty-entry-rule.F3
  @record.empty.03
  Scenario: 뗀 스티커와 안함으로 되돌린 일정은 남아 있는 것이 아니다
    Given 11/12에 스티커를 붙였고 함으로 한 일정이 있다
    When 스티커를 떼고 일정을 안함으로 되돌린다
    Then 두 날 모두 기록한 날이 아니다

  # canon: {"schema":1,"at":"2026-11-25T16:09:36Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:empty-entry-rule.F4
  @record.empty.04
  Scenario: 감정만 남은 날과 사진만 남은 날은 세고 아무것도 없는 날은 세지 않는다
    Given 한 달에 감정만 남은 날과 사진만 남은 날과 빈 날이 있다
    When 센다
    Then 기록한 날은 둘이다

  # canon: {"schema":1,"at":"2026-11-25T16:09:37Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:empty-entry-rule.F4
  @record.empty.05
  Scenario: 안함 일정만 있는 날은 세지 않고 1일에 표시한 31일의 일은 31일로 센다
    Given 안함 일정만 있는 날이 있고 31일에 한 일을 1일에 표시했다
    When 센다
    Then 안함 일정만 있는 날은 세지 않고 31일이 기록한 날이다

  # canon: {"schema":1,"at":"2026-11-26T01:30:47Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:empty-entry-rule.F1
  @record.empty.06
  Scenario: 사진이 남은 날에서 감정을 해제하면 캘린더 칸에서 감정만 빠지고 기록한 날로 보인다
    Given 지난 달의 한 날에 대표 감정과 사진이 있다
    When 그 날의 하루 페이지에서 고른 감정을 눌러 해제하고 캘린더로 돌아온다
    Then 그 날의 칸에서 감정은 빠지고 사진 있음이 남아 기록한 날로 보이며 올릴 기록은 남지 않는다

  # canon: {"schema":1,"at":"2026-11-26T01:30:48Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:empty-entry-rule.F1
  @record.empty.07
  Scenario: 서버가 감정 해제를 받지 않으면 감정이 하루와 캘린더 칸에 돌아오고 거절된 기록이 남는다
    Given 지난 달의 한 날에 대표 감정만 있고 서버가 이제 쓰기를 받지 않는다
    When 그 날의 하루 페이지에서 고른 감정을 눌러 해제한다
    Then 감정 해제는 반영하지 못한 기록으로 남고 올릴 기록은 없으며 그 날의 칸에는 감정이 돌아와 기록한 날로 보인다

  # canon: {"schema":1,"at":"2026-11-26T01:30:49Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:empty-entry-rule.F2
  @record.empty.08
  Scenario: 사진이 남은 날에서 일기를 모두 지워도 그 날은 기록한 날로 남는다
    Given 지난 달의 한 날에 일기와 사진이 있다
    When 그 날의 하루 페이지에서 일기를 모두 지우고 캘린더로 돌아온다
    Then 그 날의 칸에 사진 있음이 남아 기록한 날로 보이고 성장 탭에는 그 날의 카드가 그대로 있다

  # canon: {"schema":1,"at":"2026-11-26T01:30:50Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:empty-entry-rule.F3
  @record.empty.09
  Scenario: 루틴 스티커가 붙은 날에서 함을 안함으로 되돌려도 그 날은 기록한 날로 남는다
    Given 지난 달의 한 날에 함으로 한 일정과 붙인 루틴 스티커가 있다
    When 그 날의 하루 페이지에서 일정을 안함으로 되돌리고 캘린더로 돌아온다
    Then 그 날의 칸은 해낸 일 0개이지만 루틴 스티커 1개가 남아 기록한 날로 보인다

  # canon: {"schema":1,"at":"2026-11-26T01:30:52Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:empty-entry-rule.F3
  @record.empty.10
  Scenario: 서버가 함을 안함으로 되돌리는 것을 받지 않으면 일정은 함으로 남고 그 날은 기록한 날이다
    Given 지난 달의 한 날에 함으로 한 일정이 하나만 있고 서버가 이제 쓰기를 받지 않는다
    When 그 날의 하루 페이지에서 일정을 안함으로 되돌린다
    Then 되돌림은 반영하지 못한 기록으로 남고 일정은 함으로 돌아와 그 날의 칸은 해낸 일 1개로 기록한 날로 보인다
