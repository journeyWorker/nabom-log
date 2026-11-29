Feature: app day timeline
  # canon: {"schema":1,"at":"2026-11-28T12:59:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-28T13:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F1
  @app.day.01
  Scenario: 하루 탭은 주, 날짜, 날씨와 얼굴의 자리, 시간 없는 띠, 일정이 없는 날에도 24시간의 눈금을 보인다
    Given 일정이 없는 날의 하루 탭을 연다
    When 화면을 본다
    Then 머리에 주의 이름, 주간 띠의 7일, 날짜 줄과 날씨와 얼굴의 빈 자리, 줄 하나뿐인 띠와 0시부터 23시의 눌리는 자리 24개가 있고 오늘이 아니면 지금 선이 없다

  # canon: {"schema":1,"at":"2026-11-28T13:01:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F2
  @app.day.02
  Scenario: 주간 띠의 날을 누르면 그날이 열리고 꺾쇠로 한 주씩 넘기고 오늘은 오늘로 돌아온다
    Given 어느 날의 하루 탭이다
    When 띠의 다른 날, 다음 주, 이전 주, 오늘을 차례로 누른다
    Then 그날의 하루, 7일 뒤, 7일 앞, 마지막은 하루 탭의 첫 화면이 열린다

  # canon: {"schema":1,"at":"2026-11-28T13:02:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F3
  @app.day.03
  Scenario: 빈 자리를 누르면 그 자리에 새 블록이 생기고 제목과 Enter로 오후 2시부터 3시의 일정이 남는다
    Given 일정이 없는 날이다
    When 오후 2시 10분 자리를 누르고 제목을 적고 Enter를 누른다
    Then 화면 가운데 창이 아닌 축 안의 블록이 제목 칸이 되어 오후 2:00 – 3:00으로 열리고 일정이 약속으로 그 시간에 쓰인다

  # canon: {"schema":1,"at":"2026-11-28T13:03:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:day-timeline.F3
  @app.day.04
  Scenario: 제목이 빈 채 다른 곳을 누르거나 Esc를 누르면 새 블록이 사라지고 아무것도 쓰이지 않으며 적은 제목은 남는다
    Given 오후 2시의 아랫반을 눌러 새 블록이 열려 있다
    When 제목 없이 다른 곳을 누르고, 제목을 적고 Esc를 누르고, 제목을 적고 다른 곳을 누른다
    Then 첫째는 오후 2:30에서 시작하는 블록이 사라지고 오류가 없으며, 둘째는 아무것도 쓰이지 않고, 셋째는 일정이 남는다

  # canon: {"schema":1,"at":"2026-11-28T13:04:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F5
  @app.day.05
  Scenario: 시간이 있는 일정은 동그라미와 시간을 가진 블록이고 동그라미는 함으로 바꾸되 자리를 지키며 블록은 일정 화면을 연다
    Given 오후 7:30부터 9:30의 일정이 있다
    When 동그라미를 누르고 블록을 누른다
    Then 블록은 같은 자리와 크기로 함이 되고 일정 화면의 주소가 열린다

  # canon: {"schema":1,"at":"2026-11-28T13:05:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F4
  @app.day.06
  Scenario: 제목 셋과 Enter 셋은 띠의 끝에 줄 셋을 만들고 빈 Enter는 아무 일도 하지 않으며 자세히는 없다
    Given 시간 없는 일이 없는 날이다
    When 빈 Enter, 제목 셋과 각각의 Enter, 제목 하나를 더 적는다
    Then 줄은 쓴 순서로 끝에 생기고 넷째도 접히지 않고 보인다

  # canon: {"schema":1,"at":"2026-11-28T13:06:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:day-timeline.F4
  @app.day.07
  Scenario: 시간 없는 일은 셋까지 보이고 나머지는 N개 더로 접히며 눌러 펴고 접기로 다시 접는다
    Given 시간 없는 일이 다섯 있다
    When N개 더를 누르고 접기를 누른다
    Then 셋에서 다섯으로 펴지고 다시 셋으로 접힌다

  # canon: {"schema":1,"at":"2026-11-28T13:07:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:day-timeline.F1
  @app.day.08
  Scenario: 같은 시간의 일정은 좌우로 서고 셋째는 +1이며 눌러 셋을 모두 편다
    Given 같은 시간의 일정이 셋 있다
    When +1을 누르고 접기를 누른다
    Then 처음에는 둘이 반씩 서고 눌러 셋이 서며 다시 누르면 둘이다

  # canon: {"schema":1,"at":"2026-11-28T13:08:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F6
  @app.day.09
  Scenario: 하루는 띠와 축이 한 스크롤이라 띠를 지나 축에서 열리고 축 위의 한 줄을 누르면 띠로 돌아가며 띠에 쓰던 글은 그대로다
    Given 띠의 줄에 글을 적고 있다
    When 하루를 열고 축 위의 줄을 누른다
    Then 띠는 축 앞의 같은 스크롤 안에 있고 축에서 열리며 줄은 루틴과 시간 없는 일의 수를 말하고 띠는 잠기지 않으며 글이 남는다

  # canon: {"schema":1,"at":"2026-11-28T13:09:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F5
  @app.day.10
  Scenario: 창을 접고 펴도 하루의 요소와 적던 글과 축의 자리는 그대로다
    Given 390px 창에서 글을 적고 축을 내렸다
    When 802px로 펴고 390px로 접는다
    Then 같은 요소이고 축의 자리가 그대로이며 글이 남는다

  # canon: {"schema":1,"at":"2026-11-28T13:10:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F5
  @app.day.11
  Scenario: 600px부터 오른쪽 단은 놓지 않은 할 일의 자리이고 600px 아래에서는 없다
    Given 802px 창이다
    When 하루를 열고 390px로 접는다
    Then 오른쪽 단에 놓지 않은 할 일이 있고 접으면 감춰진다

  # canon: {"schema":1,"at":"2026-11-28T13:11:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:day-timeline.F1
  @app.day.12
  Scenario: 지금 선은 오늘에만 있고 블록 뒤에 있으며 지금 표시는 선의 오른쪽 끝에서 블록 위에 있다
    Given 오늘의 하루다
    When 지금 선을 본다
    Then 선은 눌리지 않고 블록 아래이며 선은 시간 이름 열 오른쪽부터 가고 알약은 선의 오른쪽 끝에서 블록 위에 서며 24개의 시각 이름과 맨 끝의 다음 시작 시각의 이름이 모두 보인다

  # canon: {"schema":1,"at":"2026-11-28T13:12:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:day-timeline.F1
  @app.day.13
  Scenario: 읽지 못한 날은 한 줄의 오류와 다시 시도가 있고 주간 띠는 쓸 수 있다
    Given 하루를 읽지 못하는 서버다
    When 하루를 열고 띠의 다른 날을 누른다
    Then 오류와 다시 시도가 있고 빈 시간 눈금은 없으며 다른 날이 열린다

  # canon: {"schema":1,"at":"2026-11-28T13:13:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:day-timeline.F3
  @app.day.14
  Scenario: 새 블록은 누른 시각을 30분 단위로 내린 자리에서 한 시간이고 다음 일정에서 끝나며 15분 아래로 줄지 않는다
    Given 어느 날의 일정들이다
    When 빈 자리를 누른 시각을 바꿔 계산한다
    Then 2시 10분은 2시, 2시 40분은 2시 30분, 다음 일정이 가까우면 거기서 끝, 일정 안이면 그 끝에서 시작, 15분 아래와 자정 너머는 없다

  # canon: {"schema":1,"at":"2026-11-28T13:14:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:day-timeline.F1
  @app.day.15
  Scenario: 시간이 있는 일정은 시작에서 끝까지의 블록이고 끝이 없거나 잘못되면 한 시간이며 종일과 여러 날은 블록이 아니다
    Given 여러 모양의 일정이다
    When 블록으로 바꾼다
    Then 끝이 없으면 한 시간, 끝이 시작보다 앞서면 한 시간, 자정에서 멈추고, 종일과 여러 날은 블록이 없다

  # canon: {"schema":1,"at":"2026-11-28T13:15:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:day-timeline.F1
  @app.day.16
  Scenario: 겹치는 일정은 좌우로 서고 셋 이상은 둘과 +N이며 15분 일정도 44px로 그려져 옆 일정이 포개지지 않는다
    Given 겹치는 일정들이다
    When 자리를 나눈다
    Then 둘은 두 열, 셋은 둘과 숨은 하나, 편 뒤에는 셋이 서고 15분 일정 옆의 일정은 옆 열에 선다

  # canon: {"schema":1,"at":"2026-11-28T13:16:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:day-timeline.F1
  @app.day.17
  Scenario: 축은 오늘이면 지금의 한 시간 전, 다른 날이면 첫 일정의 한 시간 전, 일정이 없으면 오전 8시에서 시작한다
    Given 여러 날의 일정들이다
    When 처음 자리를 계산한다
    Then 14:30은 13:30, 첫 일정 7:30은 6:30, 일정 없음은 8:00, 0:20은 맨 위다

  # canon: {"schema":1,"at":"2026-11-28T13:17:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F2
  @app.day.18
  Scenario: 한 주는 일요일부터 7일이고 달과 몇째 주로 이름이 붙으며 12월로 이어지는 주도 하나다
    Given 2026년 11월 27일과 29일이다
    When 주를 계산한다
    Then 27일은 11월 넷째 주, 29일은 다섯째 주이고 12월 5일까지 가며 한 주씩 7일을 넘는다

  # canon: {"schema":1,"at":"2026-11-28T13:19:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:day-timeline.F2
  @app.day.19
  Scenario: 띠를 짧게 밀다 놓거나 위아래로 밀면 주가 넘어가지 않고 48px 넘게 옆으로 밀어야 한 주가 넘어간다
    Given 주간 띠를 밀고 있다
    When 30px, 60px, 위아래가 더 큰 밀기를 놓는다
    Then 짧은 것과 위아래로 큰 것은 원래 주에 남고 60px만 한 주를 넘긴다

  # canon: {"schema":1,"at":"2026-11-28T13:20:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:day-timeline.F4
  @app.day.20
  Scenario: 빈 제목이나 공백뿐인 제목의 Enter는 아무 일도 하지 않는다
    Given 시간 없는 일의 줄에 아무것도 쓰지 않았다
    When Enter를 누르고 공백만 적고 Enter를 누른다
    Then 줄이 생기지 않고 쓰인 것이 없고 오류가 없다

  # canon: {"schema":1,"at":"2026-11-28T13:21:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:day-timeline.F5
  @app.day.21
  Scenario: 연결이 없어도 동그라미의 함은 남고 연결이 돌아오면 저장된다
    Given 연결이 끊긴 채 시간이 있는 일정이 있다
    When 동그라미를 누르고 연결을 되살린다
    Then 블록은 함이 되어 있고 쓰기는 기기에 기다리다가 올라가고 서버에 한 번 있다

  # canon: {"schema":1,"at":"2026-11-28T13:22:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:day-timeline.F6
  @app.day.22
  Scenario: 시간 없는 일이 없는 날에 축 위의 줄에는 루틴만 있다
    Given 루틴은 있고 시간 없는 일은 없는 날이다
    When 하루를 열어 축 위의 줄을 본다
    Then 줄은 루틴 N/M뿐이고 시간 없는 일은 쓰이지 않는다

  # canon: {"schema":1,"at":"2026-11-28T14:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F5
  @app.day.23
  Scenario: 600px부터 블록을 누르면 일정 화면이 오른쪽 단에 열리고 하루는 그대로이며 접으면 같은 요소가 전체 화면이 된다
    Given 802px 창에서 하루에 일정 둘이 있다
    When 블록을 누르고 다른 블록을 누르고 390px로 접었다가 다시 펴고 ×를 누른다
    Then 일정 화면은 단 안에 흐름대로 서고 하루는 같은 요소로 눌릴 수 있으며 다른 블록이 자리를 바꾸고 접으면 같은 칸이 전체 화면과 뒤로 화살표가 되고 ×는 하루로 돌려보낸다

  # canon: {"schema":1,"at":"2026-11-28T14:01:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F3
  @app.day.24
  Scenario: 제목만으로 만든 일정은 자기 화면에서 반복을 정한다: 고친 것이 저장되기 전에는 줄이 기다리고 시트의 한 번의 쓰기가 그 일정으로 규칙을 만든다
    Given 제목만 있는 열린 일정의 화면이다
    When 제목을 고쳐 두고 저장하기 전에 반복 줄을 보고 되돌린 뒤 줄을 눌러 시트의 반복으로 바꾸기를 누른다
    Then 고친 동안은 줄이 눌리지 않고 저장 뒤를 말하며 규칙이 하나 생기고 그 일정은 없어지고 하루로 돌아온다

  # canon: {"schema":1,"at":"2026-11-28T09:30:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F1
  @app.day.25
  Scenario: 띠에는 스크롤 상자도 높이 제한도 없어 제 높이만큼이고 N개 더는 요약이 센 일정을 모두 연다
    Given 루틴과 시간 없는 일정 다섯이 있는 오늘이다
    When N개 더를 누른다
    Then 띠 안에 스크롤이나 높이 제한이 없고 버튼은 aria-expanded가 거짓에서 참이 되며 다섯이 모두 있고 접기가 된다

  # canon: {"schema":1,"at":"2026-11-28T09:31:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F5
  @app.day.26
  Scenario: 하루는 창의 main 하나이고 옆에 열린 일정은 이름 있는 aside이며 600px 밑에서는 일정만 main이다
    Given 802px 창에서 일정이 있는 하루이다
    When 일정을 연다
    Then main은 하나이고 일정 상세라는 이름의 aside에 일정 화면이 있다

  # canon: {"schema":1,"at":"2026-11-28T10:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F1
  @app.day.27
  Scenario: 실제 브라우저에서 하루는 띠를 지나 라벨이 온전한 시각에서 열리고 N개 더를 연 뒤 모든 일정이 잘리지 않는다
    Given 폰 크기의 Chrome에 모킹된 오늘의 하루가 열려 있다
    When 하루를 열고 축 위의 줄로 띠에 돌아가 N개 더를 누른다
    Then 띠를 자르는 상자가 없고 맨 위 시각 라벨은 잘리지 않으며 줄을 누르면 스크롤이 띠 맨 위로 가고 펼친 뒤 모든 일정 줄이 스크롤과 모든 상자 안에서 온전히 보인다

  # canon: {"schema":1,"at":"2026-11-28T11:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:day-timeline.F6
  @app.day.28
  Scenario: 축 위의 줄은 날짜 줄과 같은 기준으로 세고 누를 수 있는 버튼으로 그려진다
    Given 시간 없는 일정 둘과 보너스 스티커 하나가 있는 오늘이다
    When 하루를 열어 두 줄을 본다
    Then 축 위의 줄은 보너스를 빼고 날짜 줄과 같은 개수를 말하며 본문 색 글자와 표면과 위쪽 꺾쇠가 있다

  # canon: {"schema":1,"at":"2026-11-29T02:16:33Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:day-timeline.F1
  @app.day.29
  Scenario: 접고 펼쳐도 축의 새 일정 제목이 같은 칸에 남는다
    Given 시간 축의 빈 자리를 눌러 새 일정의 제목을 쓰고 있다
    When 창을 접었다 펼친다
    Then 같은 칸에 제목이 그대로 있고 Enter로 일정이 저장된다

  # canon: {"schema":1,"at":"2026-11-29T02:16:55Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:day-timeline.F1
  @app.day.30
  Scenario: 일정이 없는 날의 축은 다음 빈 시간에 일정 넣기를 한 번 보인다
    Given 일정이 없는 날이다
    When 하루 보기를 연다
    Then 일정 넣기가 시간 축에 한 번만 보인다

  # canon: {"schema":1,"at":"2026-11-29T02:17:08Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:day-timeline.F1
  @app.day.31
  Scenario: 일정이 있는 날의 축에는 일정 넣기 안내가 없다
    Given 일정이 하나 있는 날이다
    When 하루 보기를 연다
    Then 시간 축에 일정 넣기 안내가 없다

  # canon: {"schema":1,"at":"2026-11-29T02:17:16Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:day-timeline.F1
  @app.day.32
  Scenario: 지금 선은 시각 자리에 있고 시각 이름을 가리지 않으며 날짜 줄은 390 690 859에서 한 줄이고 요약이 날씨와 겹치지 않는다
    Given 폰 크기와 펼친 폴드 크기의 Chrome에 오늘의 하루가 열려 있다
    When 지금 선과 날짜 줄을 잰다
    Then 알약과 선의 가운데가 같고 시각 이름은 알약과 선 밑에 깔리지 않으며 맨 끝에 다음 시작 시각의 이름과 줄이 있고 날짜는 한 줄이고 요약은 날씨 밑에 깔리지 않으며 한 주의 날은 44px 이상이다

  # canon: {"schema":1,"at":"2026-11-29T01:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:day-timeline.F5
  @app.day.33
  Scenario: 하루 위에 열린 페이지는 뒤의 하루를 inert와 aria-hidden으로 잡아 main이 하나이고 닫으면 같은 요소가 열려 돌아온다
    Given 일정이 있는 하루 보기이다
    When 회고 페이지를 열었다가 뒤로 간다
    Then 열려 있는 동안 하루는 inert이고 aria-hidden이며 main은 하나이고 닫으면 같은 하루 요소에서 둘 다 풀려 있다

  # canon: {"schema":1,"at":"2026-11-29T10:08:50Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:day-timeline.F4
  @app.day.34
  Scenario: 시간 없는 일 묶음의 끝은 다른 묶음과 같은 적는 줄이고 옛 테두리 칸이 아니다
    Given 오늘의 하루 보기이다
    When 시간 없는 일 묶음의 끝을 본다
    Then 끝 줄은 다른 묶음과 같은 적는 줄이고 목록의 마지막이며 따로 테두리 칸이 없다

  # canon: {"schema":1,"at":"2026-11-29T10:08:55Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:routine-row.F2
  @app.day.35
  Scenario: 붙이지 않은 루틴의 동그라미는 그 루틴 색의 옅은 면과 색 고리이고 붙이면 그 색의 스티커가 된다
    Given 루틴 하나가 있는 오늘의 하루 보기이다
    When 붙이지 않은 동그라미를 보고 누른다
    Then 붙이기 전은 그 루틴 색의 옅은 면과 색 고리이고 점선이 없으며 누르면 그 색의 스티커가 된다

  # canon: {"schema":1,"at":"2026-11-29T10:08:58Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:edge
  @flow:routine-anyday.F2
  @app.day.36
  Scenario: 접힌 줄의 루틴 수는 그날 회차 있는 루틴만 세고 요일 없는 루틴은 붙인 날에만 더하기로 적는다
    Given 그날 회차 있는 루틴 하나와 요일 없는 루틴 하나가 있다
    When 접힌 줄의 루틴 수를 읽는다
    Then 분모는 회차 있는 루틴만 세고 요일 없는 루틴은 붙인 날에만 더하기 하나로 적히며 하나도 없으면 아무 말도 없다

  # canon: {"schema":1,"at":"2026-11-29T10:09:02Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:day-start.F4
  @app.day.37
  Scenario: 시작이 0시가 아니면 자정 줄에 다음 날의 날짜 이름표가 있고 축 끝 아래의 다음 날 보기를 누르면 다음 날 하루 보기가 열린다
    Given 하루 시작 시각이 오전 6시인 오늘의 하루 보기이다
    When 자정 줄을 보고 축 끝 아래의 다음 날 보기를 누른다
    Then 자정 줄에 다음 날의 날짜 이름표가 있고 다음 날의 하루 보기가 열리며 시작이 0시이면 이름표가 없다

  # canon: {"schema":1,"at":"2026-11-29T10:09:07Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @app.day.38
  Scenario: 시간 고르는 시트는 고른 줄이 선택 표시이고 돌리는 칸 하나만 보이며 읽는 칸은 포커스를 받을 때만 그려진다
    Given 시간을 고르는 시트가 열려 있다
    When 돌리는 칸과 읽는 칸을 본다
    Then 고른 줄은 카드 면에 잉크 선의 선택 표시이고 읽는 칸은 포커스를 받을 때만 그려진다

  # canon: {"schema":1,"at":"2026-11-29T10:09:11Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:edge
  @flow:day-timeline.F1
  @app.day.39
  Scenario: 빈 하루의 일정 넣기 안내는 보조 글자색이고 옅은 불투명도가 아니다
    Given 일정이 없는 오늘의 하루 보기이다
    When 일정 넣기 안내를 본다
    Then 안내는 보조 글자색이고 불투명도를 낮추지 않았다

  # canon: {"schema":1,"at":"2026-11-29T10:09:14Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:edge
  @flow:day-timeline.F1
  @app.day.40
  Scenario: 날씨 볼 동네 고르기는 날짜와 요약이 시작하는 왼쪽 끝에서 시작한다
    Given 동네를 고르지 않은 오늘의 하루 보기이고 날씨 칸은 비어 있다
    When 날짜 줄을 본다
    Then 날씨 볼 동네 고르기는 날씨 칸의 너비를 앞에 두지 않아 날짜와 같은 왼쪽 끝에서 시작한다
