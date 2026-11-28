Feature: app feedbackform
  # canon: {"schema":1,"at":"2026-11-26T02:27:15Z","actor":{"agent_id":"WebUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-26T02:27:15Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:feedback-report.F1
  @app.feedbackform.01
  Scenario: 연결이 있으면 보내기는 서버의 답을 기다리고 서버가 받은 뒤에만 보냈다는 표시와 함께 제보 화면이 닫히며 서버가 받은 정보는 보내기 전 화면에 보인 정보와 같다
    Given 또뚱이가 메뉴에서 제보 화면을 열었고 연결이 있다
    When 제안을 고르고 글을 적고 함께 보내는 정보를 읽은 뒤 보내기를 누르고 서버가 답하기 전과 후를 본다
    Then 서버가 답하기 전에는 보내기 버튼 안에 기다리는 표시가 돌고 글이 그대로 있으며 보냈다는 표시가 없고, 서버가 받은 뒤에만 보냈어요와 보낸 것 보기가 뜨며 제보 화면이 닫히고, 서버는 글과 함께 보내는 정보를 화면에 보인 그대로 한 번 받았고 기기에는 쓰기가 남지 않았으며 아직 올리지 못한 기록이 앱 바 슬롯에 뜨지 않았다

  # canon: {"schema":1,"at":"2026-11-26T02:27:15Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:feedback-report.F1
  @app.feedbackform.02
  Scenario: 종류를 고르기 전에는 보낼 수 없고 옆에 한 줄이 보이며 글이 비어 있으면 누른 자리에서 해야 할 일이 보이고 아무것도 보내지 않는다
    Given 또뚱이가 제보 화면을 열었고 종류는 하나도 고르지 않았다
    When 글만 적어 보내기를 누르고 종류를 고른 뒤 공백뿐인 글로 보내기를 누른다
    Then 종류가 없을 때 보내기는 꺼져 있고 옆에 종류를 고르라는 한 줄이 보이며 글이 비었을 때는 글칸 아래에 내용을 적으라는 말이 보이고 어느 경우에도 서버로 가는 요청과 기기의 쓰기가 없다

  # canon: {"schema":1,"at":"2026-11-26T02:27:16Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:feedback-report.F1
  @app.feedbackform.03
  Scenario: 서버가 받을 수 없다고 거절한 제보는 글이 담긴 반영하지 못한 기록으로 남고 다시 보내기 없이 저절로 다시 보내지지 않는다
    Given 기기에 날짜가 든 화면을 가진 제보가 올릴 쓰기로 남아 있다
    When 앱이 열려 쓰기를 올리면 서버가 INPUT_INVALID로 거절한다
    Then 제보는 글이 담긴 반영하지 못한 기록으로 옮겨져 원인이 보이고 글 복사는 있고 다시 보내기는 없으며 서버에 제보가 남지 않고 요청은 한 번뿐이다

  # canon: {"schema":1,"at":"2026-11-26T02:27:16Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:feedback-report.F1
  @app.feedbackform.04
  Scenario: 함께 보내는 정보는 화면에 모두 보이고 계약의 형식으로만 만들어져 자유 글과 날짜 없이 가며 화면은 날짜 없는 pattern으로 보내고 사람에게는 화면 이름만 보인다
    Given 기기가 Android 14 설치한 앱이고 언어 값에 한글이 섞여 있으며 읽기가 실패한 적이 있다
    When 제보 화면의 함께 보내는 정보를 읽고 보낸다
    Then 기기는 운영체제와 설치 여부가 사람의 말로 보이고 저장 방식과 화면 크기와 언어와 시간대는 기기 줄 아래 자세히 보기에 닫힌 채 같은 값으로 있으며 최근 오류의 횟수와 화면 이름이 사람의 말로 보이고 오류 코드와 요청 번호는 자세히 보기 아래에 닫힌 채 같은 값으로 있으며 보내지 않는 것이 한 줄로 적혀 있으며 서버가 받은 정보는 계약의 형식을 지키고 날짜 없는 화면 pattern이며 자유 글이나 날짜가 없다 앱 버전 옆의 번호는 괄호 안에 있어 형식이나 규격 같은 내부 이름이 화면에 보이지 않고 모든 화면에는 사람이 부르는 이름이 있어 주소가 그대로 읽히지 않는다

  # canon: {"schema":1,"at":"2026-11-26T02:27:16Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:feedback-report.F1
  @app.feedbackform.05
  Scenario: 쓰던 제보는 뒤로 가기와 새로 고침과 앱을 닫았다 열어도 종류와 글이 남고 보내고 나면 남지 않으며 나올 때 열었던 줄로 포커스가 돌아온다
    Given 또뚱이가 제보 화면에서 종류를 고르고 글을 적다 말았다
    When 뒤로 갔다 다시 열고 앱을 닫았다 다시 열고 마지막에 보낸다
    Then 종류와 글이 그대로 남아 있고 보낸 뒤에는 초안이 지워져 빈 화면이 열리며 나올 때 제보를 열었던 줄에 포커스가 있다

  # canon: {"schema":1,"at":"2026-11-26T02:27:17Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:feedback-report.F3
  @app.feedbackform.06
  Scenario: 연결이 없을 때 보낸 제보는 연결되면 보낸다는 표시와 함께 기기에 남아 내가 보낸 제안에 올리는 중으로 보이고 연결이 돌아오면 한 번만 올라가 보냄이 된다
    Given 기기에 연결이 없다
    When 제보 화면을 열고 보내기 아래 한 줄을 읽은 뒤 제보를 보내고 보낸 것 보기를 눌렀다가 연결을 되돌린다
    Then 보내기 아래에 연결이 없다는 한 줄이 있고 보냈어요 대신 연결되면 보낼게요가 뜨며 제보는 보낼 쓰기로 기기에 남고 목록에 올리는 중으로 보이며 연결이 돌아오면 싣고 있던 정보 그대로 한 번만 서버에 올라가 목록에는 하나만 보냄으로 보인다

  # canon: {"schema":1,"at":"2026-11-26T02:27:17Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:feedback-report.F3
  @app.feedbackform.07
  Scenario: 연결이 없고 기기에도 쓰기를 남기지 못하면 제보 화면과 입력이 그대로 남고 이유가 보이며 자리가 생긴 뒤 다시 누르면 처음과 같은 열쇠로 남고 연결이 있으면 기기 저장 공간과 상관없이 서버가 받는다
    Given 서버에 닿지 않고 기기의 저장 공간이 가득 차서 쓰기를 남길 수 없다
    When 종류와 글을 적고 보내기를 누르고 자리가 생긴 뒤 다시 누른다
    Then 제보 화면은 닫히지 않고 종류와 글이 그대로 있으며 기기에 저장하지 못했다는 이유가 보이고 초안이 남으며 다시 누르면 연결되면 보낼게요가 뜨고 기기에 남은 쓰기의 열쇠는 처음 보낸 요청의 열쇠와 같다. 서버에 닿는 때에는 저장 공간이 가득 차도 서버가 받으면 보냈어요가 뜬다

  # canon: {"schema":1,"at":"2026-11-26T02:27:17Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:feedback-report.F4
  @app.feedbackform.08
  Scenario: 내가 보낸 제안은 제보마다 종류와 날과 첫 줄과 상태를 보여 주고 최근 순이며 보냄 전달됨 반영됨이 구별된다
    Given 또뚱이가 보낸 제보가 보냄 전달됨 반영됨으로 하나씩 있다
    When 내가 보낸 제안을 연다
    Then 최근 순으로 제보마다 종류와 날과 첫 줄과 상태가 보이고 글의 둘째 줄은 보이지 않는다

  # canon: {"schema":1,"at":"2026-11-26T02:27:17Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:feedback-report.F4
  @app.feedbackform.09
  Scenario: 상태를 읽지 못한 제보는 이유가 한 줄로 보이고 마지막으로 안 상태가 그대로 보인다
    Given 서버가 issue의 상태를 읽지 못한다
    When 내가 보낸 제안을 연다
    Then 면 없는 보조색 한 줄이 목록 위에 상태를 새로 읽지 못했다고 보이고 제보마다 마지막으로 안 상태가 그대로 보이며 이유가 연결이든 권한이든 같은 문구이고 사람이 할 수 없는 원인은 적히지 않으며 읽는 일 자체가 실패해 겹치면 다시 시도가 있는 안내 하나만 보이고 읽었을 때는 그 줄이 없다 줄 끝에 글자 버튼 다시 읽기가 있어 누르면 목록을 다시 읽고 읽는 동안 꺼져 있다

  # canon: {"schema":1,"at":"2026-11-26T02:27:18Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:feedback-report.F5
  @app.feedbackform.10
  Scenario: 다른 사람이 보낸 제보는 내가 보낸 제안에 나오지 않는다
    Given 서버에 다른 사람이 보낸 제보가 있고 또뚱이는 아직 보낸 제보가 없다
    When 내가 보낸 제안을 연다
    Then 다른 사람의 제보는 나오지 않고 보낸 제안이 없다는 안내가 보인다

  # canon: {"schema":1,"at":"2026-11-26T02:27:18Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:feedback-report.F5
  @app.feedbackform.11
  Scenario: 하루 101번째 제보는 거절되어 제보 화면에 종류와 글이 남은 채 보내기 위에 한도 문구가 보이고 글은 반영하지 못한 기록에도 남으며 저절로 다시 보내지지 않고 글은 제보 화면으로 되돌릴 수 있다
    Given 또뚱이가 오늘 이미 100건을 보냈다
    When 101번째 제보를 보낸다
    Then 보냈다는 표시 없이 제보 화면에 남아 종류와 글이 칸에 있고 보내기 위에 오늘은 더 보낼 수 없어요 내일 다시 보내 주세요와 글은 반영하지 못한 기록에 남겨 뒀다는 한 줄이 보이며 서버가 FEEDBACK_COUNT_TOO_LARGE로 거절해 글이 담긴 반영하지 못한 기록이 하나 있고 같은 글로 다시 눌러도 하나뿐이며 연결 변화나 시간이 지나도 저절로 다시 보내지 않고 칸을 비우면 그 글을 제보 화면에서 되돌려 쓸 수 있다 한도 문구가 떠 있는 동안 보내기는 그 문구를 이유로 꺼져 있어 글이나 종류를 바꿔도 오늘은 꺼진 채 눌러도 서버에 묻지 않고 최근 오류가 늘지 않으며 기기의 날이 지나면 다시 켜진다

  # canon: {"schema":1,"at":"2026-11-26T02:27:18Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:feedback-report.F5
  @app.feedbackform.12
  Scenario: 서버가 지금은 받을 수 없다고 답하면 문구 없이 기기에서 기다리다 서버가 받을 수 있을 때 같은 제보가 올라간다
    Given 서버가 지금은 제보를 받을 수 없어 FEEDBACK_UNAVAILABLE 503으로 답한다
    When 연결이 있는 채로 제보를 보낸다
    Then 한도 문구 없이 보낼 쓰기로 기기에서 처음 보낸 열쇠 그대로 기다리고 반영하지 못한 기록이 되지 않으며 목록에는 올리는 중으로 보이고 서버가 받을 수 있게 되면 같은 제보가 한 번 올라가 보냄이 된다

  # canon: {"schema":1,"at":"2026-11-26T02:27:19Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:feedback-report.F5
  @app.feedbackform.13
  Scenario: 하루 한도로 거절된 제보의 다시 보내기는 보낸 날이 지난 뒤에 눌러 서버에 다시 묻고 서버가 다시 거절하면 글이 남으며 자리가 생기면 받아진다
    Given 101번째 제보가 하루 한도로 거절되어 반영하지 못한 기록에 있고 서버가 세는 오늘(프로필의 시간대)은 보낸 날이다
    When 보낸 날에는 다시 보내기가 꺼져 있고 날이 지난 뒤 또뚱이가 다시 보내기를 누르고 서버의 오늘이 차 있다가 비워진 뒤 한 번 더 누른다
    Then 처음에는 서버가 다시 거절해 기록과 글이 그대로 남고 오늘에 자리가 생긴 뒤에는 같은 글이 받아져 기록이 없어진다

  # canon: {"schema":1,"at":"2026-11-26T03:11:12Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:feedback-report.F1
  @app.feedbackform.14
  Scenario: 보내기는 내용 칸 바로 아래에 있고 함께 보내는 정보는 그 아래에 접히지 않은 채 모두 사람의 말로 보이며 보내지 않는 것이 한 줄로 적혀 있다
    Given 또뚱이가 제보 화면을 열었다
    When 화면의 차례를 읽는다
    Then 내용 칸 다음에 보내기가 있고 그 다음에 함께 보내는 정보가 접힘 없이 있으며 규격이라는 말과 화면 주소 없이 앱 버전에 값이 붙어 보이고 일정 제목 일기 감정 사진 이메일은 보내지 않는다는 한 줄이 함께 보내는 정보의 제목 바로 아래 정보 덩어리 위에 있다

  # canon: {"schema":1,"at":"2026-11-26T03:11:15Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:feedback-report.F1
  @app.feedbackform.15
  Scenario: 내용 칸은 8줄까지 자라고 글이 3600자가 되면 칸 오른쪽 아래에 3600/4000이 보이며 4000자를 넘길 수 없다
    Given 또뚱이가 제보 화면을 열었다
    When 3599자를 붙여 넣고 한 글자를 더하고 4000자를 넘겨 붙여 넣는다
    Then 3600자부터 칸 오른쪽 아래에 글자 수가 보이고 그 전에는 없으며 칸은 8줄 높이까지만 자라고 그 뒤는 칸 안에서 넘기며 4000자에서 멈춘다

  # canon: {"schema":1,"at":"2026-11-26T03:27:51Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:feedback-report.F4
  @app.feedbackform.16
  Scenario: 내가 보낸 제안의 줄은 눌러서 그 자리에서 펼쳐지고 이 기기가 아는 글만 보이며 서버가 첫 줄만 준 줄은 있는 만큼만 보인다
    Given 서버가 아는 제보 줄과 서버에 올라가는 중인 긴 글 제보가 내가 보낸 제안에 있다
    When 올라가는 중인 줄과 첫 줄이 두 줄을 넘게 잘리는 줄과 한 줄이 다 보이는 줄을 누른다
    Then 펼칠 것이 있는 줄만 줄 끝에 ∨가 있고 눌러 펼치면 올라가는 중인 줄은 쓴 글 전체가 서버 줄은 첫 줄 전부가 보이고 서버가 주지 않는 둘째 줄부터는 만들어 보이지 않으며 다시 누르면 접힌다 펼쳐 둔 올리는 중 줄이 올라가도 닫히지 않고 접을 때까지 글이 그대로 있으며 상태 낱말만 보냄으로 바뀐다

  # canon: {"schema":1,"at":"2026-11-26T03:27:53Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:feedback-report.F4
  @app.feedbackform.17
  Scenario: 보낸 제안이 없으면 빈 화면 아래에 제안·불편 보내기 줄이 있고 목록의 상태는 레이블 하나로 한 번만 보이며 그 뜻을 풀이하는 문장이 없다
    Given 또뚱이는 보낸 제보가 없다
    When 내가 보낸 제안을 열고 제보 하나를 보낸 뒤 다시 연다
    Then 처음에는 빈 안내 아래에 제안·불편 보내기 줄이 있어 누르면 제보 화면이 열리고 제보가 있으면 목록 맨 아래에 보냄 전달됨 반영됨의 뜻을 풀이하는 문장이 없고 상태는 줄마다 레이블 하나로 한 번만 있다

  # canon: {"schema":1,"at":"2026-11-26T03:27:55Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:feedback-report.F1
  @app.feedbackform.18
  Scenario: 종류에서 화살표 키는 포커스를 옮기면서 그 종류를 고른다
    Given 또뚱이가 제보 화면에서 종류를 고르지 않았다
    When 종류에 포커스를 두고 오른쪽 화살표 키를 누른다
    Then 포커스와 함께 그 종류가 골라지고 왼쪽 화살표 키는 앞의 종류를 고르며 Tab은 종류를 한 번만 지나간다

  # canon: {"schema":1,"at":"2026-11-26T03:27:57Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:feedback-report.F1
  @app.feedbackform.19
  Scenario: 제보 화면이 열려 있는 동안 뒤의 화면과 탭 막대는 inert이고 닫으면 풀리며 Tab은 화면 안에서만 돈다
    Given 또뚱이가 캘린더에서 제보 화면을 열었다
    When 제보 화면이 열려 있는 동안과 닫은 뒤를 본다
    Then 뒤의 화면과 탭 막대는 inert이고 화면 안의 칸과 버튼은 아니며 닫으면 inert가 풀려 열었던 줄로 포커스가 돌아온다

  # canon: {"schema":1,"at":"2026-11-26T03:27:58Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:feedback-report.F4
  @app.feedbackform.20
  Scenario: 제보 화면과 내가 보낸 제안을 새로 열 때 앱이 켜지는 동안 캘린더 대신 그 화면의 머리줄과 자리 표시가 보인다
    Given 서버가 느리게 답해 앱이 아직 켜지는 중이다
    When 제보 화면이나 내가 보낸 제안의 주소로 앱을 연다
    Then 캘린더의 머리줄과 격자 대신 그 화면의 머리줄과 자리 표시가 보이고 앱이 켜지면 그 화면이 된다

  # canon: {"schema":1,"at":"2026-11-26T03:27:59Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:feedback-report.F5
  @app.feedbackform.21
  Scenario: 하루 한도로 거절된 제보 카드는 종류와 보낸 날을 보이고 다시 보내기는 보낸 날이 지나기 전에는 꺼져 있다
    Given 101번째 제보가 하루 한도로 거절되어 반영하지 못한 기록에 있다
    When 반영하지 못한 기록을 보고 서버가 세는 날(프로필의 시간대)이 하루 지난 뒤 다시 본다
    Then 카드의 종류 줄은 제안과 보낸 날이고 보낸 날에는 다시 보내기가 꺼져 있고 옆에 내일부터 다시 보낼 수 있다는 한 줄이 있으며 다음 날에는 켜져 눌러 올릴 수 있다

  # canon: {"schema":1,"at":"2026-11-26T04:00:33Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:feedback-report.F1
  @app.feedbackform.22
  Scenario: 제보 화면이 열리면 포커스는 첫 조작인 종류의 제안에 있고 글 없이 보내기를 누르면 포커스는 내용 칸으로 간다
    Given 또뚱이가 캘린더에서 메뉴로 제보 화면을 열었다
    When 제보 화면이 열리고 종류를 고른 뒤 글 없이 보내기를 누른다
    Then 처음 포커스는 첫 조작인 종류의 제안에 있고 글 없이 누른 뒤의 포커스는 내용 칸에 있다
