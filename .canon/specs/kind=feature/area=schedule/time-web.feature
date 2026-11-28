Feature: schedule time web
  # canon: {"schema":1,"at":"2026-11-27T05:30:01Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-27T05:30:02Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F1
  @schedule.time-web.01
  Scenario: 제목 셋을 연달아 Enter로 적으면 줄 셋이 시간 없는 일정들의 끝에 생기고 칸은 비워진 채 포커스를 유지한다
    Given 일 보기의 일정 추가 칸에 포커스가 있다
    When 제목 셋을 Enter로 하나씩 적는다
    Then 그날의 종일 일정이 적은 순서대로 셋 생기고 서버에는 시간도 메모도 없으며 칸은 비어 있고 포커스가 칸에 남는다

  # canon: {"schema":1,"at":"2026-11-27T05:30:03Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-time.F1
  @schedule.time-web.02
  Scenario: 빈 제목이나 공백만의 Enter는 아무 일도 하지 않고 오류 문구도 없다
    Given 일 보기의 일정 추가 칸이 비어 있다
    When Enter를 누르고 공백만 적고 Enter를 누른다
    Then 줄도 쓰기도 생기지 않고 제목 오류 문구와 알림이 없으며 포커스가 칸에 남는다

  # canon: {"schema":1,"at":"2026-11-27T05:30:04Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-time.F2
  @schedule.time-web.03
  Scenario: 기기에 기다리는 쓰기가 화면에 시간과 메모와 날짜 바꿈으로 그대로 덧그려지고 미루면 시간과 메모와 길이가 새 일정에 이어진다
    Given 시간과 메모와 여러 날이 든 일정 쓰기가 기기에서 서버를 기다린다
    When 화면을 덧그린다
    Then 시간과 메모가 그려지고 날짜 바꿈은 흔적과 새 일정 없이 옮겨 가며 여러 날은 같은 길이로 가고 종일로 돌리면 시간이 없어진다

  # canon: {"schema":1,"at":"2026-11-27T05:30:05Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-time.F3
  @schedule.time-web.04
  Scenario: 시각은 오전 9:00과 오후 7:30 – 9:30으로 읽히고 일 보기는 시간 없는 일정을 먼저 시작 시각순으로 놓고 같은 시각은 한 머리 아래 모은다
    Given 시간이 없는 일정과 시각이 다른 일정과 같은 시각의 일정 둘이 한 날에 있다
    When 그날의 줄을 묶는다
    Then 시간 없는 줄이 머리 없이 먼저 오고 시작 시각순으로 머리가 하나씩이며 같은 시각의 둘은 한 머리 아래 있고 끝을 켜면 시작 한 시간 뒤가 먼저 놓인다

  # canon: {"schema":1,"at":"2026-11-27T05:30:06Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-time.F3
  @schedule.time-web.05
  Scenario: 끝이 시작보다 이르거나 같으면 끝 줄 아래에 문장이 나오고 저장이 꺼져 아무것도 쓰이지 않는다
    Given 시간 지정 일정의 시작을 오후 7:30으로 고른다
    When 끝을 오후 6:00으로 고르고 저장을 누른다
    Then 끝은 시작보다 뒤여야 해요가 끝 줄 아래에 나오고 저장이 꺼져 있고 쓰기가 없으며 끝을 고치면 문장이 사라지고 저장이 켜진다

  # canon: {"schema":1,"at":"2026-11-27T05:30:07Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F3
  @schedule.time-web.06
  Scenario: 시각 시트에서 오후 7:30에서 9:30으로 정하고 저장하면 일 보기에 오후 7:30 – 9:30이 머리로 보인다
    Given 일정 화면에서 시간 지정을 골랐다
    When 시작과 끝을 시각 시트에서 고르고 저장한다
    Then 일 보기에 머리가 한 번 보이고 서버의 일정에 시작과 끝이 있으며 끝 없이 시작만 정해도 저장된다

  # canon: {"schema":1,"at":"2026-11-27T05:30:08Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-time.F4
  @schedule.time-web.07
  Scenario: 여러 날 일정은 시작과 마지막 날 사이의 모든 날에 줄이 있고 이번 달 숫자에서는 마지막 날의 계획 하나로 세며 띠는 달 읽기의 끝 날짜 조건으로 읽는다
    Given 11/28부터 11/30까지와 11/29부터 12/2까지의 일정이 있다
    When 날과 달의 줄과 숫자와 띠를 계산하고 달을 읽는 조건을 본다
    Then 사이의 날마다 줄이 있고 마지막 날에만 센다 두 달에 걸친 일정은 마지막 날의 달에 한 번 세고 띠는 겹치면 두 줄로 놓이며 미룬 흔적에는 띠가 없고 읽는 조건에 시작 이전과 끝 이후가 든다

  # canon: {"schema":1,"at":"2026-11-27T05:30:09Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F4
  @schedule.time-web.08
  Scenario: 11/28~11/30 일정이 세 칸에 띠로 보이고 스티커 자리는 마지막 날 칸에만 있으며 체크는 한 번이다
    Given 여러 날 일정이 있는 달을 연다
    When 월 보기와 가운데 날의 일 보기를 본다
    Then 세 칸에 띠가 있고 시작 칸은 왼쪽이 마지막 칸은 오른쪽이 둥글며 마지막 칸에만 자리와 숫자가 있고 일 보기 줄에 날짜가 적히며 체크는 한 번이고 마지막 칸에 해냄이 센다

  # canon: {"schema":1,"at":"2026-11-27T05:30:10Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F5
  @schedule.time-web.09
  Scenario: 메모에 http와 https 주소를 적으면 눌러서 새 탭으로 열리고 주소가 아닌 글은 링크가 되지 않는다
    Given 일정 화면의 메모 칸에 주소와 주소 아닌 글을 붙여 넣는다
    When 메모 아래를 본다
    Then http(s) 주소 하나만 noopener noreferrer로 새 탭에 열리는 링크이고 www와 javascript는 링크가 아니며 메모는 적은 그대로 저장된다

  # canon: {"schema":1,"at":"2026-11-27T05:30:11Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-time.F5
  @schedule.time-web.10
  Scenario: 메모는 2,000자를 넘기면 더 써지지 않는다
    Given 일정 화면의 메모 칸이 있다
    When 2,100자를 붙여 넣고 한 글자를 더 적는다
    Then 메모는 2,000자에서 멈추고 2,000자가 저장된다

  # canon: {"schema":1,"at":"2026-11-27T05:30:12Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F2
  @schedule.time-web.11
  Scenario: 자세히는 일 보기의 칸에 적던 제목을 가진 채 일정 화면을 연다
    Given 일 보기의 칸에 제목을 적고 있다
    When 자세히를 누른다
    Then 일정 화면의 제목 칸에 그 제목이 있고 이전에 쓰던 내용이라고 알리며 아직 아무것도 쓰이지 않고 돌아오면 일 보기의 칸은 비어 있다

  # canon: {"schema":1,"at":"2026-11-27T05:30:13Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-time.F2
  @schedule.time-web.12
  Scenario: 없어진 일정의 주소는 지워진 일정이에요와 그날로 돌아가기를 보인다
    Given 없는 일정의 주소를 연다
    When 화면을 본다
    Then 지워진 일정이에요가 보이고 그날로 돌아가기를 누르면 그날의 일 보기가 열린다

  # canon: {"schema":1,"at":"2026-11-27T05:30:14Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F6
  @schedule.time-web.13
  Scenario: 제목을 고치는 동안 저장과 미루기와 삭제는 같은 자리에 있고 켜지고 꺼지기만 한다
    Given 일정 화면에 일정이 열려 있다
    When 제목에 글자를 더하고 모두 지우고 원래대로 적는다
    Then 세 버튼은 같은 요소이고 같은 자리에 있으며 저장만 바뀐 것이 없거나 제목이 비면 꺼지고 비면 막대 위에 제목을 적어 주세요가 나온다

  # canon: {"schema":1,"at":"2026-11-27T05:30:15Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-time.F6
  @schedule.time-web.14
  Scenario: 날짜가 지난 안함 일정은 날짜 칸이 잠기고 미루기만 되며 서버의 거절도 같은 문장으로 말한다
    Given 날이 지난 안함 일정을 연다
    When 일정 화면과 날짜 바꿈이 거절된 기록이 있는 일 보기를 본다
    Then 날짜 칸이 잠기고 지난 날의 일정은 미루기로 옮길 수 있어요가 보이며 미루기는 켜져 있고 저장은 꺼져 있고 거절은 같은 문장으로 일 보기에 나온다

  # canon: {"schema":1,"at":"2026-11-27T05:30:16Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F6
  @schedule.time-web.15
  Scenario: 날짜 칸을 고치면 흔적이나 새 일정 없이 그 일정이 새 날로 옮겨 간다
    Given 앞날의 안함 일정을 연다
    When 날짜 시트에서 다른 날을 골라 저장한다
    Then 서버의 같은 일정이 새 날에 있고 미룸의 흔적도 새 일정도 없으며 옛 날의 일 보기에는 그 줄이 없다

  # canon: {"schema":1,"at":"2026-11-27T05:30:17Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-time.F6
  @schedule.time-web.16
  Scenario: 이미 함인 일정은 미루기를 그리지 않아도 그 자리가 남아 삭제가 같은 자리에 있고 날짜 칸은 잠긴다
    Given 안함 일정과 함인 일정이 있다
    When 두 일정 화면을 본다
    Then 함인 일정에는 미루기가 없고 비어 있는 자리가 있어 삭제가 같은 자리이며 날짜 칸이 잠기고 지난 날 문장은 없다

  # canon: {"schema":1,"at":"2026-11-27T05:30:18Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-time.F2
  @schedule.time-web.17
  Scenario: 연결이 없어도 한 줄 추가와 시간과 메모가 있는 저장이 되고 연결이 돌아오면 올라간다
    Given 연결이 없는 기기에서 일 보기를 연다
    When 한 줄로 추가하고 시간과 메모가 있는 일정을 저장한다
    Then 일 보기에 줄과 시간 머리가 바로 보이고 쓰기 둘이 기기에서 기다리며 연결이 돌아오면 시간과 메모와 함께 서버에 올라간다

  # canon: {"schema":1,"at":"2026-11-27T05:30:19Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-time.F3
  @schedule.time-web.18
  Scenario: 시각 시트의 휠은 화면 낭독기에 읽히지 않으므로 같은 시각을 시와 분 두 칸이 이름을 가지고 함께 읽힌다
    Given 시작 시각 시트를 연다
    When 접근성 이름과 역할을 본다
    Then 휠은 통째로 가려지고 이름이나 역할이 없으며 시와 분 두 칸이 이름을 갖고 같은 시각을 가지며 시계 끝을 넘는 숫자는 받지 않는다

  # canon: {"schema":1,"at":"2026-11-27T05:30:20Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-time.F4
  @schedule.time-web.19
  Scenario: 끝 날짜는 시작 날짜보다 뒤여야 하고 앞서거나 같은 날은 고를 수 없다
    Given 일정 화면에서 끝 날짜 시트를 연다
    When 시작 날짜와 그 이전의 날과 다음 날을 본다
    Then 시작 날짜와 이전의 날은 고를 수 없고 다음 날부터 고를 수 있으며 고른 날이 마지막 날인 여러 날 일정이 저장된다

  # canon: {"schema":1,"at":"2026-11-27T05:30:21Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F5
  @schedule.time-web.20
  Scenario: 언젠가의 일에도 메모가 있어 적고 저장하고 다시 열면 읽힌다
    Given 언젠가의 일의 편집 화면을 연다
    When 메모를 적고 저장한 뒤 다시 연다
    Then 주소가 링크로 보이고 서버의 일에 메모가 저장되고 다시 열면 그 메모가 있다

  # canon: {"schema":1,"at":"2026-11-27T05:30:22Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:plan-time.F2
  @schedule.time-web.21
  Scenario: 일정 화면에서 제목만 고치면 쓰기는 제목만 말하고 시간과 메모와 날짜가 그대로 남는다
    Given 시간과 메모가 있는 앞날 일정을 연다
    When 제목만 고쳐 저장한다
    Then 서버의 일정은 제목만 바뀌고 시간과 메모와 날짜가 그대로이며 새 일정이 생기지 않는다

  # canon: {"schema":1,"at":"2026-11-27T05:30:23Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-time.F2
  @schedule.time-web.22
  Scenario: 웹은 모든 요청에 이 빌드의 계약 버전을 보낸다
    Given 월 보기를 연다
    When 보낸 요청의 머리를 본다
    Then 모든 요청의 Nabom-Contract가 빌드의 계약 버전이고 그 버전은 시간과 여러 날의 버전 이상이다

  # canon: {"schema":1,"at":"2026-11-27T05:30:24Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:plan-time.F3
  @schedule.time-web.23
  Scenario: 휠 라이브러리를 어댑터 파일 밖에서 쓰면 구조 검사가 그 파일을 알려 준다
    Given 어댑터가 아닌 부품 파일이 휠 라이브러리를 쓴다
    When 구조 검사를 돌린다
    Then 헤드리스 기반 규칙이 그 파일을 알리고 실패로 끝나며 어댑터 파일은 알리지 않는다

  # canon: {"schema":1,"at":"2026-11-27T06:10:00Z","actor":{"agent_id":"WebUI.PlanTimeWeb","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:plan-time.F6
  @schedule.time-web.24
  Scenario: 일정 추가 화면에서 저장을 기다리는 동안 날짜와 시간과 끝 날짜와 반복과 카테고리와 메모를 포함한 양식 전체가 잠긴다
    Given 일정 추가 화면에 제목과 끝 날짜와 메모를 적었고 기기가 쓰기에 답하지 않는다
    When 저장을 누른다
    Then 저장은 기다리는 모양으로 제자리와 포커스를 지키고 양식의 모든 칸과 줄과 버튼이 잠겨 아무것도 받지 않으며 적은 것은 그대로이고 누른 것은 아무것도 받지 않는다
