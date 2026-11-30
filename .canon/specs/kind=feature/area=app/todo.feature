Feature: app todo
  # canon: {"schema":1,"at":"2026-11-28T11:27:29Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-28T11:27:29Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F2
  @app.todo.01
  Scenario: 할 일 셋을 언젠가의 끝 줄에 연달아 적으면 줄 셋이 끝에 순서대로 생기고 날짜를 묻는 화면이 없다
    Given 할 일 탭의 언젠가에 줄이 있다
    When 끝 줄에 제목 셋을 Enter로 차례로 적는다
    Then 줄 셋이 적은 차례로 끝에 있고 끝 줄은 다시 비어 있으며 날짜를 묻는 화면이 없다

  # canon: {"schema":1,"at":"2026-11-28T11:27:36Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:todo-tab.F2
  @app.todo.02
  Scenario: 빈 제목으로 Enter를 누르면 아무 일도 하지 않는다
    Given 할 일 탭을 연다
    When 끝 줄에 공백만 적고 Enter를 누른다
    Then 아무 줄도 생기지 않고 아무것도 적히지 않는다

  # canon: {"schema":1,"at":"2026-11-28T11:27:43Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F3
  @app.todo.03
  Scenario: 언젠가 동그라미를 누르면 그 자리에서 해낸 줄이 되고 다시 누르면 돌아온다
    Given 언젠가에 할 일이 있다
    When 그 줄의 동그라미를 누른다
    Then 줄이 그 자리에서 스티커가 붙은 해낸 줄이 되고 날짜가 생기지도 오늘로 옮겨지지도 않으며 날짜에 놓기와 열기가 없고 동그라미를 다시 누르면 처음 줄로 돌아온다

  # canon: {"schema":1,"at":"2026-11-28T11:27:50Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:todo-tab.F1
  @app.todo.04
  Scenario: 이벤트 묶음을 읽지 못하면 한 줄과 다시 불러오기가 보이고 언젠가 묶음은 그대로다
    Given 이벤트를 읽지 못한다
    When 할 일 탭을 연다
    Then 이벤트 묶음에 한 줄과 다시 불러오기가 있고 언젠가 묶음의 적는 줄은 그대로 있다

  # canon: {"schema":1,"at":"2026-11-28T11:27:57Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F5
  @app.todo.05
  Scenario: 이벤트 적기에서 17일 뒤의 날을 누르고 적기를 누르면 이벤트가 생기고 카드에 D-17이 보인다
    Given 이벤트 적기를 열고 제목을 적었다
    When 17일 뒤의 날을 달력에서 누른다
    Then 이벤트가 생기고 할 일 탭의 카드에 D-17이 보인다

  # canon: {"schema":1,"at":"2026-11-28T11:28:08Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:todo-tab.F5
  @app.todo.06
  Scenario: 이벤트 적기는 제목이 없거나 날이 없으면 적기가 눌리지 않는다
    Given 이벤트 적기를 열었다
    When 달력에서 어제를 본다
    Then 어제는 눌리지 않는다

  # canon: {"schema":1,"at":"2026-11-28T11:28:13Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:routine-row.F6
  @app.todo.07
  Scenario: 할 일 탭의 루틴 묶음에서 루틴 추가로 만든 루틴이 묶음에 보이고 줄을 누르면 그 루틴의 설정이 열린다
    Given 할 일 탭을 연다
    When 루틴 묶음의 루틴 추가로 이름과 요일을 적어 만들고 그 줄을 누른다
    Then 루틴이 묶음에 보이고 그 루틴의 설정이 열려 이름이 적혀 있다

  # canon: {"schema":1,"at":"2026-11-28T11:28:16Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:routine-row.F6
  @app.todo.08
  Scenario: 루틴을 읽지 못하면 루틴 묶음 자리에 한 줄과 다시 불러오기가 보인다
    Given 루틴을 읽지 못한다
    When 할 일 탭을 연다
    Then 루틴 묶음 자리에 한 줄과 다시 불러오기가 있고 루틴 줄도 비었다는 줄도 없다

  # canon: {"schema":1,"at":"2026-11-28T11:28:19Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F4
  @app.todo.09
  Scenario: 할 일 화면에 메모를 적고 저장하면 목록의 줄에 메모 첫 줄이 보인다
    Given 언젠가의 할 일 화면을 연다
    When 메모 두 줄을 적고 저장한다
    Then 목록의 그 줄 아래에 메모 첫 줄이 보인다

  # canon: {"schema":1,"at":"2026-11-28T11:28:23Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:todo-tab.F4
  @app.todo.10
  Scenario: 없어진 할 일의 주소는 한 줄과 할 일로 돌아가기가 보이고 누르면 목록이다
    Given 없어진 할 일의 주소를 연다
    When 할 일로 돌아가기를 누른다
    Then 한 줄이 보이다가 할 일 탭의 목록이 열린다

  # canon: {"schema":1,"at":"2026-11-28T11:28:26Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F1
  @app.todo.11
  Scenario: 폭 802px에서 목록과 열린 설정이 나란히 있고 탭 막대는 그대로다
    Given 폭 802px의 창에서 루틴 추가를 연다
    When 화면을 본다
    Then 목록과 루틴 추가의 화면이 나란히 있고 탭 막대가 있다

  # canon: {"schema":1,"at":"2026-11-28T11:28:33Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:todo-tab.F2
  @app.todo.12
  Scenario: 폭을 접고 펼쳐도 적던 줄의 글이 사라지지 않는다
    Given 폭 802px에서 끝 줄에 제목을 적고 있다
    When 창을 접었다 펼친다
    Then 적던 글이 그대로 있다

  # canon: {"schema":1,"at":"2026-11-29T01:53:30Z","actor":{"agent_id":"TodoPolishUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:todo-tab.F1
  @app.todo.13
  Scenario: 이벤트 묶음에는 종류가 이벤트인 것만 있고 다른 일정에 딸린 할 일은 카드가 되지 않는다
    Given 딸린 할 일이 있는 약속과 30일 안의 이벤트가 있다
    When 할 일 탭의 이벤트 묶음을 본다
    Then 이벤트만 카드로 있고 약속은 카드가 아니다

  # canon: {"schema":1,"at":"2026-11-29T01:53:49Z","actor":{"agent_id":"TodoPolishUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F1
  @app.todo.14
  Scenario: 두 단은 840px부터이고 600에서 839px까지는 한 단이며 열린 페이지는 화면 전체다
    Given 폭 900px과 690px에서 할 일 탭을 연다
    When 900px에서 루틴 추가를 누르고 690px에서도 누른다
    Then 900px에서는 목록이 왼쪽 단, 놓을 자리와 열린 페이지가 오른쪽 단이고 690px에서는 한 단이며 열린 페이지가 화면 전체다

  # canon: {"schema":1,"at":"2026-11-29T01:54:10Z","actor":{"agent_id":"TodoPolishUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:todo-tab.F2
  @app.todo.15
  Scenario: 언젠가의 적는 칸은 자기 고리 없이 타일의 선 하나만 쓰고 날짜에 놓기는 묶음 카드 위의 타일 면 알약이다
    Given 언젠가에 줄이 있다
    When 적는 칸과 날짜에 놓기를 본다
    Then 적는 칸에 테두리와 포커스 고리가 없고 날짜에 놓기는 묶음 카드 위에서 타일 면의 알약이며 초록 글자가 아니다

  # canon: {"schema":1,"at":"2026-11-29T02:15:39Z","actor":{"agent_id":"TodoPolishUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:routine-row.F4
  @app.todo.16
  Scenario: 루틴 고치기의 저장은 처음부터 화면 아래 막대에 있고 바꾸기 전에는 눌리지 않으며 바꿔도 쉬기와 보관이 밀리지 않는다
    Given 루틴 고치기 화면을 연다
    When 이름을 바꾼다
    Then 저장은 열 때부터 아래 막대에 있고 바꾸기 전에는 눌리지 않으며 바꾼 뒤 눌리고 쉬기와 보관은 제자리다

  # canon: {"schema":1,"at":"2026-11-29T02:15:49Z","actor":{"agent_id":"TodoPolishUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:routine-row.F4
  @app.todo.17
  Scenario: 루틴 이름의 글자 수가 적는 동안 보이고 여덟 자를 넘으면 그 자리에서 알리며 추가가 눌리지 않는다
    Given 루틴 추가를 열고 요일을 골랐다
    When 이름에 여덟 자를 적고 한 자를 더 적는다
    Then 글자 수 8/8이 9/8이 되고 제한 문구가 그 자리에 바로 보이며 추가는 눌리지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:27:16Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F1
  @app.todo.18
  Scenario: 다가오는 날의 공휴일이 할 일 탭의 이벤트 묶음에도 같은 목록으로 보인다
    Given 달력의 다가오는 날에 공휴일이 있다
    When 할 일 탭의 이벤트 묶음을 본다
    Then 그 공휴일이 같은 목록으로 보인다

  # canon: {"schema":1,"at":"2026-11-29T07:27:22Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:todo-tab.F2
  @app.todo.19
  Scenario: 이벤트, 언젠가, 루틴 묶음은 비어 있어도 맨 끝에 바로 적는 줄이 있고 없다는 문장이 없다
    Given 이벤트, 언젠가, 루틴 묶음에 줄이 하나도 없다
    When 할 일 탭을 본다
    Then 묶음마다 맨 끝에 적는 줄이 있고 없다는 문장은 없다

  # canon: {"schema":1,"at":"2026-11-29T07:27:27Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:event-write.F2
  @app.todo.20
  Scenario: 달력에서 두 날을 누르면 첫날부터 끝날까지 걸친 이벤트 하나가 생긴다
    Given 이벤트 적기에 제목을 적었다
    When 달력에서 두 날을 차례로 누르고 적기를 누른다
    Then 첫날에 시작해 끝날에 끝나는 이벤트 하나가 생긴다

  # canon: {"schema":1,"at":"2026-11-29T07:27:32Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:event-write.F3
  @app.todo.21
  Scenario: 여러 날을 고르면 반복과 시간은 눌리지 않는다
    Given 이벤트 적기에서 하루를 골랐다
    When 이어서 다른 날을 눌러 여러 날로 만든다
    Then 반복과 시간의 줄이 눌리지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:27:36Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:event-write.F3
  @app.todo.22
  Scenario: 지난 날을 첫날로 매년을 고르면 그날에 시작하는 반복 이벤트가 생긴다
    Given 이벤트 적기에 제목을 적었다
    When 지난 날을 누르고 매년을 골라 적기를 누른다
    Then 그 지난 날에 시작하는 매년 반복 이벤트가 생긴다

  # canon: {"schema":1,"at":"2026-11-29T07:27:41Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:event-write.F4
  @app.todo.23
  Scenario: 시간을 고르면 그 하루의 시각이 있는 이벤트가 되고 고르지 않으면 하루 종일이다
    Given 이벤트 적기에서 오늘을 골랐다
    When 시간을 골라 적기를 누른다
    Then 그날 그 시각의 이벤트가 생기고 시간을 안 고르면 하루 종일이다

  # canon: {"schema":1,"at":"2026-11-29T07:27:47Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:event-write.F1
  @app.todo.24
  Scenario: 이벤트 묶음 끝 줄에 제목을 적고 Enter를 누르면 그 제목이 적힌 이벤트 적기가 열린다
    Given 이벤트 묶음의 끝 줄이다
    When 제목을 적고 Enter를 누른다
    Then 이벤트 적기가 열리고 제목 칸에 그 제목이 있다

  # canon: {"schema":1,"at":"2026-11-29T07:27:51Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F3
  @app.todo.25
  Scenario: 언젠가 동그라미의 해냈어요 줄에 되돌리기가 뜨고 누르면 줄이 처음으로 돌아온다
    Given 언젠가에 할 일이 있다
    When 그 동그라미를 누르고 되돌리기를 누른다
    Then 아래에 해냈어요가 뜨고 오늘이라는 말은 어디에도 없으며 되돌리면 줄이 처음 줄로 돌아온다

  # canon: {"schema":1,"at":"2026-11-29T07:44:37Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:event-write.F1
  @app.todo.26
  Scenario: 제목은 있는데 날이 없거나 날은 있는데 제목이 없으면 적기가 눌리지 않는다
    Given 이벤트 적기를 열었다
    When 제목만 적거나 날만 누른다
    Then 적기가 눌리지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:46:05Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:event-write.F2
  @app.todo.27
  Scenario: 시작보다 앞의 날을 누르면 그날이 새 시작이 되고 여러 날이 되지 않는다
    Given 이벤트 적기에서 한 날을 눌렀다
    When 그 날보다 앞의 날을 누른다
    Then 앞의 날이 새 시작이 되고 한 날 이벤트가 된다

  # canon: {"schema":1,"at":"2026-11-29T07:46:12Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:event-write.F4
  @app.todo.28
  Scenario: 시간을 하루 종일로 되돌리면 끝 시각도 함께 없어진다
    Given 이벤트 적기에서 하루를 고르고 시작 시각과 끝 시각을 골랐다
    When 시간을 하루 종일로 되돌린다
    Then 시간의 줄이 하루 종일이고 끝 시각의 줄이 없다

  # canon: {"schema":1,"at":"2026-11-29T07:46:17Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:event-write.F5
  @app.todo.29
  Scenario: 적기를 누르면 이벤트가 생기고 할 일 탭으로 돌아와 어느 날에 적었는지 알려 준다
    Given 이벤트 적기에 제목을 적고 하루를 골랐다
    When 적기를 누른다
    Then 이벤트가 생기고 할 일 탭이 열리며 어느 날에 적었는지 한 줄이 뜬다

  # canon: {"schema":1,"at":"2026-11-29T07:46:23Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:event-write.F5
  @app.todo.30
  Scenario: 기기가 쓰기를 받지 못하면 적은 것이 그대로 있고 적기가 다시 눌린다
    Given 기기의 저장 공간이 가득 차 있다
    When 이벤트 적기에서 적기를 누른다
    Then 이벤트 적기에 적은 제목이 그대로 있고 적기가 다시 눌린다

  # canon: {"schema":1,"at":"2026-11-29T08:06:01Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F2
  @app.todo.31
  Scenario: 감정 목록 맨 끝 줄에 이름을 적고 Enter를 누르면 그 이름이 적힌 감정 추가가 열린다
    Given 감정 관리 목록이다
    When 맨 끝 줄에 이름을 적고 Enter를 누른다
    Then 감정 추가가 열리고 이름 칸에 그 이름이 있다

  # canon: {"schema":1,"at":"2026-11-29T08:06:08Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F2
  @app.todo.32
  Scenario: 접근 키 목록 맨 끝 줄에 이름을 적고 Enter를 누르면 그 이름이 적힌 만들기 화면이 열린다
    Given 접근 키 목록이다
    When 맨 끝 줄에 이름을 적고 Enter를 누른다
    Then 만들기 화면이 열리고 이름 칸에 그 이름이 있으며 키가 없다는 문장은 없다

  # canon: {"schema":1,"at":"2026-11-29T08:06:14Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F2
  @app.todo.33
  Scenario: 하루 오른쪽 단의 놓지 않은 할 일 맨 끝 줄에 적으면 날짜 없는 할 일이 된다
    Given 폭 1280px의 하루 탭이다
    When 오른쪽 단의 놓지 않은 할 일 맨 끝 줄에 적고 Enter를 누른다
    Then 날짜 없는 할 일이 하나 생긴다

  # canon: {"schema":1,"at":"2026-11-29T08:06:20Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F2
  @app.todo.34
  Scenario: 이벤트 화면의 준비할 일 맨 끝 줄에 적으면 그 이벤트에 딸린 할 일이 된다
    Given 이벤트의 화면이다
    When 준비할 일 맨 끝 줄에 적고 Enter를 누른다
    Then 그 이벤트에 딸린 할 일이 생긴다

  # canon: {"schema":1,"at":"2026-11-29T08:36:51Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F3
  @app.todo.35
  Scenario: 해낸 언젠가 할 일은 오늘 하루와 일정과 도토리에 나타나지 않고 목록에 남는다
    Given 언젠가의 할 일을 해냈다
    When 오늘의 하루 보기를 연다
    Then 그 할 일은 하루 보기에도 도토리로도 없고 언젠가 목록에는 해낸 줄로 남는다

  # canon: {"schema":1,"at":"2026-11-29T08:36:55Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F3
  @app.todo.36
  Scenario: 먼저 해낸 언젠가 할 일은 줄 끝의 해낸 것 N개에 접혀 있고 동그라미로 되돌린다
    Given 이전에 해낸 언젠가 할 일이 있다
    When 할 일 탭을 열고 해낸 것 N개를 누른다
    Then 줄 끝에 접혀 있던 해낸 줄이 펼쳐지고 동그라미를 누르면 처음 줄로 돌아온다

  # canon: {"schema":1,"at":"2026-11-29T08:36:58Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F3
  @app.todo.37
  Scenario: 성장의 달 줄에 그달에 해낸 날짜 없는 할 일의 수가 보인다
    Given 이번 달에 날짜 없는 할 일을 해냈다
    When 성장 탭의 달 줄을 본다
    Then 해낸 할 일의 수가 줄의 한 부분으로 보인다

  # canon: {"schema":1,"at":"2026-11-29T10:14:01Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F1
  @app.todo.38
  Scenario: 할 일 탭의 다가오는 날 묶음은 가까운 셋만 보이고 모두 보기는 캘린더와 같은 시트를 연다
    Given 이벤트가 다섯 개 다가온다
    When 할 일 탭을 열고 다가오는 날 모두 보기를 누른다
    Then 묶음에는 가까운 셋만 있고 시트에는 다섯 개가 모두 있다

  # canon: {"schema":1,"at":"2026-11-29T10:14:07Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F1
  @app.todo.39
  Scenario: 이벤트 적기와 루틴 적기는 묶음 끝 줄 하나이고 위 알약과 머리 단추는 없다
    Given 할 일 탭이 열려 있다
    When 묶음의 끝을 본다
    Then 이벤트 적기와 루틴 적기는 끝 줄 하나씩이고 위 알약과 머리 단추는 없고 루틴 적기 줄은 8자에서 멈춘다

  # canon: {"schema":1,"at":"2026-11-29T10:14:11Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:event-write.F2
  @app.todo.40
  Scenario: 이벤트 적기 달력 위에 고른 날이 글로 보이고 여러 날이면 반복과 시간 아래에 안내가 보인다
    Given 이벤트 적기가 열려 있다
    When 하루를 누르고 이어서 이틀 뒤를 누른다
    Then 달력 위에 고른 날이 글로 보이고 반복과 시간 아래에 여러 날 안내가 보인다

  # canon: {"schema":1,"at":"2026-11-29T10:14:15Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:event-write.F5
  @app.todo.41
  Scenario: 이벤트 적기의 적기는 일정 화면의 저장처럼 아래 막대에 고정되어 있다
    Given 이벤트 적기가 열려 있다
    When 적기의 자리를 본다
    Then 적기는 양식 바깥의 아래 막대에 있고 그 양식의 단추다

  # canon: {"schema":1,"at":"2026-11-29T10:14:20Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:event-write.F5
  @app.todo.42
  Scenario: 이벤트를 적은 뒤의 한 줄에서 되돌리기를 누르면 적은 이벤트가 없어진다
    Given 이벤트를 하나 적었다
    When 한 줄의 되돌리기를 누른다
    Then 적은 이벤트가 없다

  # canon: {"schema":1,"at":"2026-11-29T10:14:27Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:todo-tab.F4
  @app.todo.43
  Scenario: 루틴 추가는 이름이나 요일이 비면 단추가 옅고 눌리지 않으며 빠진 것을 한 줄로 말한다
    Given 루틴 추가가 열려 있다
    When 이름과 요일을 하나씩 채운다
    Then 이름이 비면 추가가 눌리지 않고 이름을 적어 주세요가 보이며 이름만 있으면 요일을 골라 주세요가 보이고 둘이 차면 눌린다

  # canon: {"schema":1,"at":"2026-11-29T10:14:33Z","actor":{"agent_id":"TodoTabUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:todo-tab.F2
  @app.todo.44
  Scenario: 해낸 언젠가 줄은 열린 줄과 같은 두 줄을 지켜 아래 줄이 움직이지 않는다
    Given 메모가 있는 할 일이 언젠가에 있다
    When 그 할 일을 해낸다
    Then 해낸 줄에도 메모 줄이 있어 높이가 그대로다
