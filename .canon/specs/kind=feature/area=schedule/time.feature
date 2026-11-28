Feature: schedule time
  # canon: {"schema":1,"at":"2026-11-27T01:54:25Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-27T01:54:25Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F1
  @schedule.time.01
  Scenario: 제목만 적어 추가하면 종일 일정이 생기고 시간도 메모도 없다
    Given 로그인한 사람이 있다
    When 제목과 날짜만으로 일정을 추가한다
    Then 종일 일정이 생기고 읽은 답에 시간도 메모도 없다

  # canon: {"schema":1,"at":"2026-11-27T01:54:29Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-time.F1
  @schedule.time.02
  Scenario: 빈 제목은 서버가 거절하고 일정이 생기지 않는다
    Given 로그인한 사람이 있다
    When 빈 제목이나 공백 제목으로 추가한다
    Then 400 INPUT_INVALID이고 일정이 생기지 않는다

  # canon: {"schema":1,"at":"2026-11-27T01:54:32Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F2
  @schedule.time.03
  Scenario: 일정 화면에서 일정을 고쳐도 열어 둔 일정이 같은 자리에 같은 모양으로 남는다
    Given 시간과 메모가 있는 일정이 있다
    When 제목만 고친다
    Then 시간과 메모와 날짜가 그대로이고 제목만 바뀐다

  # canon: {"schema":1,"at":"2026-11-27T01:54:35Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-time.F2
  @schedule.time.04
  Scenario: 종일 일정에 시간을 주고 다시 종일로 돌리면 시간이 붙었다 떨어지고 종일에는 시간이 남지 않는다
    Given 종일 일정이 있다
    When 시간을 주었다가 다시 종일로 돌린다
    Then 시간이 붙었다 떨어지고 종일일 때 읽은 답에 시간이 없다

  # canon: {"schema":1,"at":"2026-11-27T01:54:38Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-time.F2
  @schedule.time.05
  Scenario: 없는 일정을 고치면 404이고 언젠가의 일은 시간이나 날짜를 가질 수 없다
    Given 로그인한 사람이 있고 언젠가의 일이 하나 있다
    When 없는 일정을 고치고 언젠가의 일에 시간이나 날짜를 준다
    Then 없는 일정은 404이고 언젠가의 일은 400이며 메모는 고칠 수 있다

  # canon: {"schema":1,"at":"2026-11-27T01:54:40Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F3
  @schedule.time.06
  Scenario: 오후 7:30에서 9:30으로 시간을 정하면 시작과 끝이 그대로 읽히고 끝은 비울 수 있다
    Given 로그인한 사람이 있다
    When 오후 7:30부터 9:30까지로 일정을 추가하고 끝 없이 시작만 있는 일정도 추가한다
    Then 시작과 끝이 그대로 읽히고 끝이 없는 일정은 끝이 없다

  # canon: {"schema":1,"at":"2026-11-27T01:54:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-time.F3
  @schedule.time.07
  Scenario: 끝이 시작보다 이르거나 같으면 거절되고 시각 형식이 아닌 글도 거절된다
    Given 로그인한 사람이 있다
    When 끝이 시작보다 이르거나 같게, 또는 시각이 아닌 글로 시간을 준다
    Then 400 INPUT_INVALID이고 일정이 생기거나 바뀌지 않는다

  # canon: {"schema":1,"at":"2026-11-27T01:54:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F4
  @schedule.time.08
  Scenario: 끝 날짜를 준 일정은 하나이고 시작과 끝 사이 어느 달에서 읽어도 나오며 체크는 한 번이다
    Given 로그인한 사람이 있다
    When 11/28부터 11/30까지와 11/30부터 12/2까지의 일정을 추가하고 달별로 읽고 한 번 함으로 바꾼다
    Then 일정은 하나씩이고 걸친 달마다 읽히며 범위가 두 달이고 함은 한 번이다

  # canon: {"schema":1,"at":"2026-11-27T01:54:49Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-time.F4
  @schedule.time.09
  Scenario: 여러 날 일정은 이번 달 숫자에서 마지막 날의 계획 하나로 세고 마지막 날 전에 해내면 일찍 해냄이다
    Given 여러 날 일정이 달에 걸쳐 있다
    When 그 달의 숫자를 읽는다
    Then 마지막 날의 계획 하나로 세고 마지막 날 전에 해내면 일찍 해냄이다

  # canon: {"schema":1,"at":"2026-11-27T01:54:51Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-time.F4
  @schedule.time.10
  Scenario: 끝 날짜가 시작과 같거나 앞서면 거절되고 일정이 생기지 않는다
    Given 로그인한 사람이 있다
    When 끝 날짜를 시작과 같거나 앞서게 준다
    Then 400 INPUT_INVALID이고 일정이 생기거나 바뀌지 않는다

  # canon: {"schema":1,"at":"2026-11-27T01:54:54Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F5
  @schedule.time.11
  Scenario: 여러 줄 메모가 저장되고 고치고 비울 수 있으며 주소는 글자 그대로 남는다
    Given 로그인한 사람이 있다
    When 여러 줄과 주소가 든 메모로 추가하고 고치고 비운다
    Then 메모가 그대로 저장되고 바뀌고 비우면 없어지며 주소는 글자 그대로다

  # canon: {"schema":1,"at":"2026-11-27T01:54:57Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-time.F5
  @schedule.time.12
  Scenario: 메모가 2,000자를 넘으면 거절되고 일정은 그대로이며 2,000자는 받는다
    Given 메모가 있는 일정이 있다
    When 2,001자 메모로 추가하거나 고친다
    Then 400 INPUT_INVALID이고 일정은 그대로이며 2,000자는 받는다

  # canon: {"schema":1,"at":"2026-11-27T01:54:59Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F6
  @schedule.time.13
  Scenario: 날짜를 고치면 흔적이나 새 일정 없이 그 일정이 옮겨 가고 두 달의 범위가 바뀐다
    Given 앞날 일정과 여러 날 일정이 있다
    When 날짜를 고친다
    Then 흔적이나 새 일정이 없고 여러 날은 같은 길이로 옮겨 가며 두 달의 범위가 알려진다

  # canon: {"schema":1,"at":"2026-11-27T01:55:01Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-time.F6
  @schedule.time.14
  Scenario: 안함인 채 그날이 지난 일정과 함으로 바뀐 일정의 날짜는 바뀌지 않고 오늘 없는 날짜 변경도 거절된다
    Given 날이 지난 안함 일정과 함인 일정이 있다
    When 날짜를 고치고 오늘을 빼고 고친다
    Then 409 date-locked, 409 done, 400 today이고 날짜는 그대로다

  # canon: {"schema":1,"at":"2026-11-27T01:55:03Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-time.F6
  @schedule.time.15
  Scenario: 미루면 시간과 메모와 여러 날의 길이가 새 일정에 이어진다
    Given 시간과 메모가 있는 일정과 여러 날 일정이 있다
    When 다른 날로 미루고 미룸을 돌려준다
    Then 새 일정에 시간과 메모와 길이가 이어지고 돌려주면 처음 시간으로 돌아온다

  # canon: {"schema":1,"at":"2026-11-27T01:55:04Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-time.F2
  @schedule.time.16
  Scenario: 예전 앱 버전은 업데이트 안내로 거절되고 새 버전과 헤더 없는 요청은 읽힌다
    Given 예전 버전의 앱이 있다
    When 예전 버전 머리로 요청한다
    Then 422 CLIENT_UNSUPPORTED이고 새 버전과 머리 없는 요청은 읽힌다

  # canon: {"schema":1,"at":"2026-11-27T01:58:03Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-time.F3
  @schedule.time.17
  Scenario: 내보낸 달력 파일에 시간과 여러 날과 메모가 담기고 종일 일정은 날짜만 갖는다
    Given 시간, 여러 날, 메모가 있는 일정과 종일 일정이 있다
    When 달력 파일로 내보낸다
    Then 시간은 떠다니는 시작과 끝이고 여러 날은 마지막 날이 끝이며 메모는 설명이고 종일은 날짜만 갖는다
