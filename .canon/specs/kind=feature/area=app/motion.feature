Feature: 탭과 고르기와 센 것의 움직임
  # canon: {"schema":1,"at":"2026-11-30T09:58:38Z","actor":{"agent_id":"AvaraMotion1","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-30T09:58:41Z","actor":{"agent_id":"AvaraMotion1","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-motion.F1
  @app.motion.01
  Scenario: 아래 탭 막대에서 다른 탭을 누르면 알약이 두 탭 사이를 거쳐 200ms 뒤 새 탭에 서고 그동안 탭 글자와 막대의 자리와 크기는 그대로다
    Given 아래 탭 막대에서 하루 탭이 켜져 있다
    When 성장 탭을 누르고 프레임마다 알약의 가로 위치와 탭 글자와 막대의 자리를 잰다
    Then 알약은 하루 탭에서 성장 탭 사이의 자리를 거쳐 200ms 안팎에 성장 탭에 서고 250ms 뒤에는 멈춰 있으며 글자와 막대의 자리와 크기는 변하지 않는다

  # canon: {"schema":1,"at":"2026-11-30T09:58:45Z","actor":{"agent_id":"AvaraMotion1","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-motion.F1
  @app.motion.02
  Scenario: 알약이 가는 중에 다른 탭을 누르면 처음 자리로 튀지 않고 지금 자리에서 이어 가며 알약은 늘 하나다
    Given 알약이 성장 탭으로 가는 중이다
    When 80ms 뒤 사진첩 탭을 누른다
    Then 알약의 자리는 이어서 움직여 처음 자리로 튀지 않고 사진첩 탭에 서며 알약 요소는 늘 하나다

  # canon: {"schema":1,"at":"2026-11-30T09:58:49Z","actor":{"agent_id":"AvaraMotion1","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-motion.F1
  @app.motion.03
  Scenario: 옆 내비게이션에서는 알약이 세로로 같은 방식으로 옮겨 간다
    Given 1280px 옆 내비게이션에서 하루 탭이 켜져 있다
    When 성장 탭을 누르고 프레임마다 알약의 세로 위치를 잰다
    Then 알약은 세로로 두 탭 사이를 거쳐 200ms 안팎에 성장 탭에 서고 가로 위치는 변하지 않는다

  # canon: {"schema":1,"at":"2026-11-30T09:58:52Z","actor":{"agent_id":"AvaraMotion1","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:avara-motion.F1
  @app.motion.04
  Scenario: 처음 그릴 때와 막대와 옆 내비게이션이 바뀔 때와 설정의 톱니가 켜지고 꺼질 때는 알약이 미끄러지지 않는다
    Given 앱을 처음 그리고 아래 막대와 옆 내비게이션을 서로 바꾸고 옆 내비게이션에서 설정의 톱니를 켜고 끈다
    When 각 순간의 첫 프레임과 이어지는 프레임의 알약 위치를 잰다
    Then 알약은 처음부터 켜진 탭에 서 있고 바뀐 막대에서도 거기에 서 있으며 톱니가 켜지면 보이지 않고 꺼지면 이동 없이 켜진 탭에 다시 나타난다

  # canon: {"schema":1,"at":"2026-11-30T09:58:56Z","actor":{"agent_id":"AvaraMotion1","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-motion.F2
  @app.motion.05
  Scenario: 고르는 줄에서 다른 칸을 누르면 고른 표시 하나가 그 칸으로 200ms에 미끄러지고 이웃은 밀리지 않으며 칸의 폭이 다르면 폭도 맞춰 간다
    Given 셋 중 하나를 고르는 줄에서 첫 칸이 골라져 있고 둘째 칸은 이름이 길어 폭이 다르다
    When 셋째 칸을 누르고 프레임마다 고른 표시와 칸과 아래 줄의 자리를 잰다
    Then 고른 표시 하나가 폭과 위치를 맞추며 200ms 안팎에 셋째 칸에 서고 칸과 위아래 줄의 자리는 변하지 않는다

  # canon: {"schema":1,"at":"2026-11-30T09:58:59Z","actor":{"agent_id":"AvaraMotion1","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-motion.F2
  @app.motion.06
  Scenario: 처음 고를 때 표시는 그 칸에 바로 나타나고 줄이 꺼지며 값이 바뀌면 표시가 미끄러지지 않고 새 칸에 흐리게 선다
    Given 고른 것이 없는 줄과 값이 바뀌며 꺼지는 줄이 있다
    When 처음 고르고 줄을 끄며 값을 바꾼다
    Then 표시는 처음 고른 칸에 바로 나타나고 꺼지는 줄에서는 미끄러지지 않고 새 칸에 흐리게 선다

  # canon: {"schema":1,"at":"2026-11-30T09:59:03Z","actor":{"agent_id":"AvaraMotion1","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-motion.F3
  @app.motion.07
  Scenario: 동그라미를 눌러 해낸 수가 바뀌면 바뀐 수만 늘면 아래에서 줄면 위에서 200ms에 넘어가고 줄의 높이와 이웃은 그대로이며 읽는 쪽에는 새 문장 하나만 있다
    Given 하루 날짜 줄이 4개 중 3개 해냄이다
    When 해낸 수가 4로 늘고 3으로 줄어 프레임마다 숫자 요소와 줄을 잰다
    Then 바뀐 수만 늘 때 아래에서 줄 때 위에서 넘어가고 250ms 뒤 멈추며 총 수와 줄의 높이와 날씨 줄은 변하지 않고 읽는 쪽에는 새 문장 하나만 있다

  # canon: {"schema":1,"at":"2026-11-30T09:59:06Z","actor":{"agent_id":"AvaraMotion1","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-motion.F3
  @app.motion.08
  Scenario: 빠르게 두 번 눌러도 지금 보이는 수에서 새 수로 이어 가고 250ms 뒤에는 옛 숫자가 남지 않는다
    Given 해낸 수가 넘어가는 중이다
    When 80ms 뒤 한 번 더 바뀐다
    Then 지금 보이는 수에서 새 수로 이어 가고 300ms 뒤에는 숫자 요소가 하나이고 새 수다

  # canon: {"schema":1,"at":"2026-11-30T09:59:10Z","actor":{"agent_id":"AvaraMotion1","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-motion.F3
  @app.motion.09
  Scenario: 미룸 구절은 0에서 1이 되면 200ms에 또렷해지며 생기고 0이 되면 150ms에 옅어지며 나가며 뒤의 구절은 같은 길이로 자리를 내주고 돌려받는다
    Given 해낸 수 줄에 미룸과 보너스가 차례로 있다
    When 미룸이 0에서 1이 되고 다시 0이 된다
    Then 미룸 구절이 200ms에 또렷해지며 생기고 150ms에 옅어지며 나가며 뒤의 보너스 구절은 같은 길이로 자리를 내주고 돌려받으며 줄의 높이는 같다

  # canon: {"schema":1,"at":"2026-11-30T09:59:13Z","actor":{"agent_id":"AvaraMotion1","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:avara-motion.F3
  @app.motion.10
  Scenario: 수의 자릿수가 바뀌면 뒤의 글자가 같은 200ms에 옆으로 옮겨 간다
    Given 해낸 수가 9이고 총 수가 12다
    When 해낸 수가 10이 된다
    Then 수는 한 덩어리로 넘어가고 뒤의 글자가 200ms에 옆으로 옮겨 가며 멈춘 자리는 새 수 뒤다

  # canon: {"schema":1,"at":"2026-11-30T09:59:16Z","actor":{"agent_id":"AvaraMotion1","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-motion.F4
  @app.motion.11
  Scenario: 사용자가 쓰지 않은 변화(처음 값, 늦은 읽기, 돌아간 값, 다른 날)는 숫자가 움직이지 않고 바로 바뀐다
    Given 해낸 수 줄이 있다
    When 사용자의 쓰기 없이 값이 바뀌고 쓰기 뒤 값이 바뀐 다음 쓰기 없이 값이 돌아가고 다른 날로 바뀐다
    Then 어느 때에도 첫 프레임에 숫자 요소는 하나이고 새 값이다

  # canon: {"schema":1,"at":"2026-11-30T09:59:19Z","actor":{"agent_id":"AvaraMotion1","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-motion.F4
  @app.motion.12
  Scenario: 앱에서 하루 탭의 시간 없는 일의 동그라미를 누르면 해낸 수가 넘어가고 다시 누르면 반대로 넘어간다
    Given 모의 서버로 연 앱의 하루 탭에 시간 없는 일이 있다
    When 동그라미를 누르고 프레임마다 날짜 줄의 해낸 수를 잰다
    Then 해낸 수가 1 늘며 아래에서 올라오고 250ms 뒤에는 멈춰 있으며 다시 누르면 반대로 넘어가고 날짜 줄의 높이와 날씨 줄은 밀리지 않는다

  # canon: {"schema":1,"at":"2026-11-30T09:59:23Z","actor":{"agent_id":"AvaraMotion1","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:avara-motion.F5
  @app.motion.13
  Scenario: 움직임 줄이기에서는 알약과 고른 표시가 첫 프레임에 새 자리에 서고 숫자와 구절은 바로 바뀐다
    Given 움직임 줄이기를 켠 기기다
    When 탭과 고르는 줄과 해낸 수를 바꾼 다음 프레임을 본다
    Then 알약과 고른 표시는 새 자리에 서 있고 숫자와 구절은 새 값이며 중간 값을 거치지 않는다
