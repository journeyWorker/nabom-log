Feature: app design
  # canon: {"schema":1,"at":"2026-11-27T04:10:00Z","actor":{"agent_id":"WebUI.DsBase4","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-27T04:10:01Z","actor":{"agent_id":"WebUI.DsBase4","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F1
  @app.design.01
  Scenario: 모든 화면의 머리줄은 맨 위에 고정된 각진 막대이고 기울기와 테이프와 종이결과 밑줄 없이 제목만 쓴다
    Given 월, 일 보기, 일정 추가와 상세, 언젠가, 성장, 메뉴, 루틴, 설정, 접근 키, 가져오기와 내보내기, 감정, 반영하지 못한 기록, 제안 보내기와 보낸 제안 화면을 연다
    When 화면마다 머리줄을 본다
    Then 머리줄은 맨 위에 붙고 모서리가 각지며 기울기와 테이프와 종이결과 밑줄이 없고 제목은 기기 글꼴의 1단계 제목이며 탭의 첫 화면은 뒤로 없이 큰 제목과 아래의 탭 막대를 갖고 들어간 화면은 뒤로를 갖는다

  # canon: {"schema":1,"at":"2026-11-27T04:10:02Z","actor":{"agent_id":"WebUI.DsBase4","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F1
  @app.design.02
  Scenario: 긴 내용을 끝까지 스크롤해도 머리줄은 창 맨 위에 그대로 있고 탭 막대는 창 맨 아래에 그대로 있다
    Given 휴대폰 크기의 실제 Chrome에 앱의 머리줄과 스타일시트로 만든 탭의 첫 화면과 들어간 화면이 열려 있고 내용이 창보다 길다
    When 화면을 끝까지 스크롤한다
    Then 머리줄의 위치는 맨 위 0이고 모서리는 각지며 기울지 않고 탭의 첫 화면에서는 탭 막대의 아래가 창의 아래와 같다

  # canon: {"schema":1,"at":"2026-11-27T04:10:03Z","actor":{"agent_id":"WebUI.DsBase4","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:ds-base.F1
  @app.design.03
  Scenario: 고정이 아니거나 둥글거나 기울었거나 테이프와 밑줄이 있거나 손글씨 제목인 머리줄은 검사가 하나하나 잡는다
    Given 맨 위에 붙지 않고 둥글고 기울어지고 테이프와 밑줄이 있고 손글씨 제목을 쓴 머리줄이다
    When 머리줄 검사를 돌린다
    Then 고정이 아니라는 것과 맨 위가 아니라는 것과 모서리가 각지지 않다는 것과 기울었다는 것과 테이프와 밑줄이 있다는 것과 손글씨 제목이라는 것을 각각 알려 주고 고친 머리줄은 알리지 않는다

  # canon: {"schema":1,"at":"2026-11-27T04:10:04Z","actor":{"agent_id":"WebUI.DsBase4","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F2
  @app.design.04
  Scenario: 저장을 기다리는 버튼은 40%로 옅어지고 회전 표시가 붙고 같은 양식의 칸과 다른 버튼은 50%로 옅어져 입력을 받지 않으며 두 번 눌러도 요청이 하나만 나간다
    Given 제안 보내기 화면에 종류와 글을 쓰고 서버가 느리게 답한다
    When 보내기를 한 번에 두 번 누른다
    Then 버튼은 글자는 그대로이고 40%로 옅고 회전 표시가 있고 바쁨으로 알려지며 같은 양식의 글 칸과 종류 칸은 50%로 옅어지고 읽기만 되며 포커스와 키 입력을 받지 않고 쓴 글은 지워지지 않으며 양식은 바쁨으로 알려지고 요청은 하나만 나가고 서버가 받으면 화면이 닫힌다

  # canon: {"schema":1,"at":"2026-11-27T04:10:05Z","actor":{"agent_id":"WebUI.DsBase4","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:ds-base.F2
  @app.design.05
  Scenario: 저장되지 않으면 버튼은 보통으로 돌아오고 잠겼던 칸이 풀려 쓴 글과 고른 종류가 남는다
    Given 연결이 없고 기기에 자리도 없는 상태에서 제안 보내기 화면에 종류와 글을 썼다
    When 보내기를 누른다
    Then 기기가 가득 찼다고 알리고 버튼은 바쁘지도 옅지도 꺼져 있지도 않으며 회전 표시는 자리만 남고 글 칸과 종류 칸은 다시 입력을 받고 옅지 않으며 글과 종류가 그대로이며 올라간 기록도 서버에 간 제안도 없다

  # canon: {"schema":1,"at":"2026-11-27T04:10:06Z","actor":{"agent_id":"WebUI.DsBase4","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F3
  @app.design.06
  Scenario: 모든 화면에서 눌러 쓸 수 있는 채운 초록 버튼은 하나 이하이다
    Given 모든 화면과 로그아웃한 기기의 로그인 화면을 연다
    When 화면마다 가려지지 않은 버튼 중 채운 초록을 센다
    Then 화면마다 하나 이하이고 로그인 화면은 구글 로그인 하나이며 주 동작이 있는 화면은 그 하나만 채워져 있다

  # canon: {"schema":1,"at":"2026-11-27T04:10:07Z","actor":{"agent_id":"WebUI.DsBase4","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:ds-base.F3
  @app.design.07
  Scenario: 채운 초록 버튼이 둘인 화면은 검사가 잡는다
    Given 기본 모양의 버튼 둘과 보조와 조용한 것과 테두리 버튼과 가려진 층 안의 기본 버튼이 한 화면에 있다
    When 채운 초록 버튼을 센다
    Then 기본 모양의 둘만 세어지고 보조와 조용한 것과 테두리와 가려진 것은 세어지지 않는다

  # canon: {"schema":1,"at":"2026-11-27T04:10:08Z","actor":{"agent_id":"WebUI.DsBase4","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F4
  @app.design.08
  Scenario: 모서리와 색은 역할대로만 쓰이고 빨강은 달력의 날짜 칸과 오류와 삭제 밖에 없다
    Given 월 화면과 앱 소스 전체이다
    When 모서리와 팔레트 단계와 빨강이 쓰인 곳을 본다
    Then 월 격자의 칸과 탭 막대와 머리줄은 각지고 모서리 역할 밖의 모서리와 팔레트 단계가 화면에 없으며 일요일과 토요일 색은 달력의 날짜 파일에만 있고 일정과 루틴의 줄에는 빨강이 없으며 오류 빨강은 알림 줄에만 있고 채운 빨강 버튼은 확인 창뿐이다

  # canon: {"schema":1,"at":"2026-11-27T04:10:09Z","actor":{"agent_id":"WebUI.DsBase4","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:ds-base.F4
  @app.design.09
  Scenario: 척도의 모서리와 팔레트 단계와 일정 줄의 빨강은 검사가 파일과 줄로 알려 준다
    Given 화면 파일에 척도의 모서리와 팔레트 단계가 있고 일정 줄에 일요일 색과 오류 빨강이 있고 알림이 아닌 줄에 오류 빨강과 채운 빨강 버튼이 있다
    When 모서리 역할과 팔레트 색과 빨강 검사를 돌린다
    Then 어긴 파일과 줄을 하나하나 알려 주고 역할 모서리와 달력 날짜 파일의 일요일 색과 알림 줄의 오류 빨강은 알리지 않는다

  # canon: {"schema":1,"at":"2026-11-27T04:10:10Z","actor":{"agent_id":"WebUI.DsBase4","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F5
  @app.design.10
  Scenario: 두 테마 모두 글자 쌍은 4.5:1 이상이고 표시는 3:1 이상이며 누르는 부품과 화면의 누를 곳은 44px 이상이다
    Given 토큰 파일의 두 테마와 누르는 부품과 모든 화면이다
    When 대비 검사를 돌리고 누를 곳의 높이를 본다
    Then 모든 쌍이 밝은 테마와 어두운 테마에서 통과하고 채운 초록은 두 테마 모두 400이며 초록 글자는 밝은 테마 700이고 어두운 테마 400이며 버튼과 아이콘 버튼과 눌림 칸과 줄과 화면의 누를 곳은 44px 이상이다

  # canon: {"schema":1,"at":"2026-11-27T04:10:11Z","actor":{"agent_id":"WebUI.DsBase4","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:ds-base.F5
  @app.design.11
  Scenario: 대비가 모자란 쌍은 모자란 테마를 이름으로 대고 짝이 빠진 역할도 잡는다
    Given 어두운 테마의 흐린 글자와 밝은 테마의 흐린 글자와 초록 버튼의 글자와 입력칸 테두리를 일부러 옅게 하고 어두운 테마에서 역할 하나를 뺀 토큰 파일이다
    When 토큰 검사를 돌린다
    Then 모자란 쌍을 테마와 비율과 함께 알리고 다른 테마의 같은 쌍은 알리지 않으며 빠진 역할을 알린다

  # canon: {"schema":1,"at":"2026-11-27T04:10:12Z","actor":{"agent_id":"WebUI.DsBase4","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F6
  @app.design.12
  Scenario: 웹 파일과 패키지 목록에 React Aria와 Base UI와 휠 패키지와 gsap이 없고 radix-ui가 있으며 일정 줄 체크와 시트와 확인 창이 그대로 된다
    Given 앱 소스와 패키지 목록과 열린 앱이다
    When React Aria와 Base UI와 휠 패키지와 gsap 이름을 찾고 일정 줄을 체크하고 미루기 시트를 열었다 닫고 삭제 확인에서 취소하고 삭제한다
    Then 웹 파일에도 패키지 목록에도 React Aria와 Base UI와 휠 패키지와 gsap 이름이 없고 패키지 목록에 radix-ui가 있고 headless-base 규칙이 알리는 것이 없으며 일정은 해낸 것이 되고 시트는 Esc로 닫혀 일정이 그대로이고 내일로 미루면 옮겨지며 취소하면 일정이 남고 삭제하면 사라진다

  # canon: {"schema":1,"at":"2026-11-27T04:10:13Z","actor":{"agent_id":"WebUI.DsBase4","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:ds-base.F6
  @app.design.13
  Scenario: React Aria나 국제화 날짜 패키지를 다시 쓰거나 화면에서 Radix나 Base UI를 쓰면 검사가 그 파일을 알려 준다
    Given 부품 폴더 안의 React Aria와 국제화 날짜 패키지와 화면의 Radix와 화면의 Base UI와 화면의 날짜 선택 패키지를 쓰는 파일이다
    When 구조 검사를 돌린다
    Then 헤드리스 기반 규칙이 그 파일을 알리고 실패로 끝나며 부품 폴더 안의 Radix는 알리지 않는다

  # canon: {"schema":1,"at":"2026-11-27T05:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F6
  @app.design.14
  Scenario: 루틴 관리 화면의 루틴과 쉬기 목록은 각각 한 번만 그려지고 저장된 목록이 서버의 목록으로 통째로 바뀔 때 옛 줄이 새 줄 옆에 남지 않는다
    Given 저장된 목록을 가진 기기에서 다른 번호의 서버 목록을 받아 루틴 관리 화면을 연다
    When 목록이 바뀌는 동안 화면의 줄을 센다
    Then 루틴과 쉬기의 줄은 각각 한 번씩만 있고 옛 줄은 새 줄 옆에 한 번도 나타나지 않는다

  # canon: {"schema":1,"at":"2026-11-27T05:01:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F6
  @app.design.15
  Scenario: 성장 탭의 감정 분포는 감정마다 이름을 일수 위에 한 줄로 보인다
    Given 감정이 여럿 있는 달의 성장 탭을 연다
    When 감정 분포를 본다
    Then 감정마다 이름과 일수가 함께 있고 긴 이름은 한 줄에서 잘린다

  # canon: {"schema":1,"at":"2026-11-27T05:02:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F4
  @app.design.16
  Scenario: 상태 슬롯은 뜻에 맞는 역할 색을 쓴다
    Given 연결이 없고 올리지 못한 기록과 반영하지 못한 기록이 있고 연결이 있는 채 로그아웃 대기도 있다
    When 앱 바의 상태 슬롯을 본다
    Then 연결 없음과 마지막으로 본 모습은 경고 색, 반영하지 못한 기록은 오류 색, 기다리는 기록과 로그아웃 대기는 안내 색의 원이고 가장 중요한 상태의 색이 보이며 화면에는 상태 띠가 없다

  # canon: {"schema":1,"at":"2026-11-27T05:03:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F1
  @app.design.17
  Scenario: 묶음 제목은 17px이고 머리줄의 화면 이름은 20px이라 크기로 갈린다
    Given 일 보기와 루틴 관리를 연다
    When 묶음 제목과 머리줄 제목의 글자 크기를 본다
    Then 묶음 제목은 17px 굵게, 들어간 화면의 이름은 20px 굵게다

  # canon: {"schema":1,"at":"2026-11-27T05:04:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F3
  @app.design.18
  Scenario: 도토리 채움은 보너스·보상이 걸린 동작에만 있고 지금은 그런 단추가 없어 모든 보조 버튼은 선만 있다
    Given 화면의 버튼들을 모은다
    When 도토리 채움의 버튼을 찾는다
    Then 도토리 채움의 버튼은 어느 화면에도 없고 감정 추가와 이 달의 한 장과 다시 시도는 선만 있다

  # canon: {"schema":1,"at":"2026-11-27T05:05:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F3
  @app.design.19
  Scenario: 하루 페이지의 관리 동작은 보조색 글자이고 초록은 더하는 줄에만 있다
    Given 하루 페이지를 연다
    When 감정 관리와 바꾸기와 루틴 관리와 일정 추가의 글자 색을 본다
    Then 앞의 셋은 보조색 글자이고 일정 추가만 초록이다

  # canon: {"schema":1,"at":"2026-11-27T05:06:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F3
  @app.design.20
  Scenario: 고른 탭은 채운 초록이 아니라 선택 면으로 보인다
    Given 탭 막대가 있는 화면을 연다
    When 고른 탭을 본다
    Then 알약은 선택 면과 그 위의 글자 색이고 어느 탭도 주 색으로 채워지지 않는다

  # canon: {"schema":1,"at":"2026-11-27T05:07:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F4
  @app.design.21
  Scenario: 일요일과 공휴일은 빨강, 토요일은 파랑이고 오늘은 초록을 지킨다
    Given 공휴일이 있는 달의 월 보기를 연다
    When 요일 이름과 날짜 숫자의 색을 본다
    Then 일요일 열과 공휴일의 숫자는 빨강, 토요일은 파랑이고 공휴일 칸의 이름에 공휴일이 들어 있으며 오늘은 요일과 관계없이 초록이다

  # canon: {"schema":1,"at":"2026-11-27T05:08:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F2
  @app.design.22
  Scenario: 기다리는 버튼이 있는 양식은 다른 입력 칸과 버튼도 함께 잠기고 끝나면 풀리며 글은 그대로다
    Given 제안 보내기와 일정 추가와 루틴 추가와 접근 키 만들기와 가져오기를 서버가 느린 상태로 연다
    When 저장하는 버튼을 눌러 기다린다
    Then 같은 양식의 칸과 버튼이 절반으로 옅어지고 입력을 받지 않으며 쓴 글은 남고 기다림이 끝나면 모두 풀리고 포커스가 돌아온다

  # canon: {"schema":1,"at":"2026-11-27T05:09:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F3
  @app.design.23
  Scenario: 위험한 동작은 붉은 글자이고 목록 줄마다 반복되는 동작은 붉지 않다
    Given 일정 상세와 접근 키 목록과 초대와 반영하지 못한 기록을 연다
    When 삭제와 폐기와 취소와 지우기의 글자 색을 본다
    Then 한 화면에 위험한 동작이 하나뿐인 일정 상세의 삭제만 붉은 글자이고 나머지는 본문색이다

  # canon: {"schema":1,"at":"2026-11-27T05:10:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F1
  @app.design.24
  Scenario: 글을 쓰는 양식은 탭 막대를 덮고 목록은 탭 막대를 둔다
    Given 쉬기와 감정 하나의 양식과 감정 관리 목록을 연다
    When 탭 막대가 있는지 본다
    Then 양식은 탭 막대를 덮고 목록은 탭 막대가 보이며 감정 하나의 양식은 목록 위의 페이지다

  # canon: {"schema":1,"at":"2026-11-27T05:11:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F4
  @app.design.25
  Scenario: 스티커가 붙는 순간에만 꿀색 조각이 300ms 안에 흩어지고 조작을 막지 않는다
    Given 일정의 동그라미를 눌러 스티커를 붙인다
    When 붙는 순간을 본다
    Then 조각 셋이 터져 1.2초 안에 사라지고 눌림 회색 면은 없으며 이미 붙은 스티커와 달력 칸에는 조각이 없다

  # canon: {"schema":1,"at":"2026-11-27T05:12:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F4
  @app.design.26
  Scenario: 진행 막대는 주 동작의 색이 아니라 표시 색으로 찬다
    Given 성장 탭의 루틴 막대를 본다
    When 막대의 채움 색을 본다
    Then 채움은 표시 색이고 주 색이 아니다

  # canon: {"schema":1,"at":"2026-11-27T05:13:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F1
  @app.design.27
  Scenario: 주소로 열거나 새로 고친 하루 페이지는 제목에 포커스가 있고 링이 없다
    Given 하루 페이지를 주소로 연다
    When 처음 포커스를 본다
    Then 포커스는 날짜 제목에 있고 뒤로 버튼에 링이 그려져 있지 않으며 Esc로 닫힌다

  # canon: {"schema":1,"at":"2026-11-27T05:14:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F5
  @app.design.28
  Scenario: 요일 칩과 오늘 단추도 44px이고 실제 앱의 훑기에서 모자란 곳이 더 없다
    Given 루틴 추가와 지난 달 캘린더를 실제 앱으로 연다
    When 누르는 요소의 크기를 잰다
    Then 요일 칩과 오늘은 가로세로 44px 이상이다

  # canon: {"schema":1,"at":"2026-11-27T06:00:00Z","actor":{"agent_id":"WebUI.DsBase6","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F1
  @app.design.29
  Scenario: 상태가 생기고 바뀌고 사라져도 머리줄의 제목과 첫 줄과 동작과 탭 막대는 움직이지 않는다
    Given 390px 폭의 실제 브라우저로 월 머리줄과 가장 빡빡한 다른 달 머리줄과 들어간 화면을 연다
    When 상태 슬롯이 비었다가 연결 없음에서 대기 기록으로 오류로 다시 비어 가는 동안 각 요소의 위치와 폭을 잰다
    Then 제목과 화면의 첫 줄과 머리줄의 동작과 탭 막대의 top과 left와 width가 모두 그대로이고 슬롯은 어느 때나 44px 곱하기 44px이며 제목은 잘리지 않는다

  # canon: {"schema":1,"at":"2026-11-27T06:01:00Z","actor":{"agent_id":"WebUI.DsBase6","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F1
  @app.design.30
  Scenario: 상태 슬롯은 누르면 상태를 줄로 보여 주고 읽는 이에게 바뀔 때 한 번 알린다
    Given 연결이 없고 올리지 못한 기록과 반영하지 못한 기록이 있다
    When 슬롯을 누르고 상태가 바뀌는 것을 듣는다
    Then 슬롯의 이름은 지금 있는 상태를 이은 한 문장이고 시트에는 상태마다 한 줄과 기록 목록으로 가는 링크가 있으며 알림은 상태가 바뀔 때 한 번이고 수만 늘 때는 다시 읽지 않고 오류는 경고로 읽힌다

  # canon: {"schema":1,"at":"2026-11-27T07:30:00Z","actor":{"agent_id":"WebUI.DsBase7","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F1
  @app.design.31
  Scenario: 월 머리줄의 제목은 올해의 달이면 달만 다른 해면 해와 달을 적고 읽는 이에게는 완전한 이름을 준다
    Given 올해의 달과 다른 해의 달의 캘린더와 성장 탭을 연다
    When 머리줄의 제목과 이름을 읽는다
    Then 올해의 달은 10월이고 다른 해는 2025년 10월이며 접근성 이름은 어느 쪽이나 해와 달이 다 있고 360px 폭에서 제목이 잘리지 않는다

  # canon: {"schema":1,"at":"2026-11-27T07:30:00Z","actor":{"agent_id":"WebUI.DsBase7","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F1
  @app.design.32
  Scenario: 읽는 동안에도 카드의 자리가 먼저 잡히고 달력 칸은 읽은 것을 한 번에 그린다
    Given 느린 서버에서 성장 탭과 다른 달의 캘린더를 연다
    When 읽기가 끝날 때까지 화면의 변화를 모두 본다
    Then 루틴 성취 카드는 처음부터 끝까지 있고 카드의 y가 그대로이며 칸은 숫자만 있다가 일정과 루틴 점과 공휴일이 함께 그려진다

  # canon: {"schema":1,"at":"2026-11-27T07:30:00Z","actor":{"agent_id":"WebUI.DsBase7","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F1
  @app.design.33
  Scenario: 상태 슬롯은 누를 수 있는 모양이고 연결이 끊긴 순간에만 떠 있는 말풍선이 3초 뜬다
    Given 연결이 있는 앱을 열어 둔다
    When 연결이 끊긴다
    Then 슬롯의 원에 테두리가 있고 흐름 밖의 한 줄이 입력을 막지 않고 상태로 읽히며 3초 뒤 사라지고 이미 끊긴 채 연 앱에는 그 한 줄이 없다

  # canon: {"schema":1,"at":"2026-11-27T07:30:00Z","actor":{"agent_id":"WebUI.DsBase7","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F4
  @app.design.34
  Scenario: 스티커가 붙는 순간의 조각은 스티커 밖 12px까지 퍼진다
    Given 일정의 동그라미를 눌러 스티커를 붙인다
    When 100ms와 200ms 시점에 조각의 위치를 잰다
    Then 조각 셋은 스티커 위에서 갇히지 않고 스티커 가장자리 밖까지 퍼지며 입력을 막지 않는다

  # canon: {"schema":1,"at":"2026-11-27T07:30:00Z","actor":{"agent_id":"WebUI.DsBase7","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F1
  @app.design.35
  Scenario: 복원된 초안의 안내는 첫 칸 이름표의 오른쪽 끝이고 모든 양식의 첫 칸은 81px에서 시작한다
    Given 쓰다 만 내용이 있는 양식과 없는 양식을 연다
    When 첫 칸 이름표와 입력의 위치를 잰다
    Then 안내는 이름표와 같은 줄에 있고 있든 없든 입력의 top이 같으며 모든 양식의 첫 칸은 81px이다

  # canon: {"schema":1,"at":"2026-11-27T07:30:00Z","actor":{"agent_id":"WebUI.DsBase7","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F4
  @app.design.36
  Scenario: 하루 페이지는 공휴일의 이름을 본문 맨 위 한 줄에 holiday 색으로 말하고 그 자리는 읽기 전에도 있다
    Given 공휴일과 보통 날의 하루 페이지를 느린 서버에서 연다
    When 공휴일 읽기가 끝나기 전과 후의 첫 줄 위치를 본다
    Then 한글날이 그 줄에 붉게 있고 줄은 같은 요소로 자리가 그대로이며 보통 날은 줄이 비어 있다

  # canon: {"schema":1,"at":"2026-11-27T07:30:00Z","actor":{"agent_id":"WebUI.DsBase7","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F4
  @app.design.37
  Scenario: 반영하지 못한 기록의 표시는 정보의 원이 아니라 느낌표 삼각형이다
    Given 서버가 거절한 기록이 기기에 있다
    When 머리줄의 상태 슬롯을 본다
    Then 슬롯의 표시는 느낌표 삼각형이고 문구에는 느낌표가 없다

  # canon: {"schema":1,"at":"2026-11-27T07:30:00Z","actor":{"agent_id":"WebUI.DsBase7","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:ds-base.F6
  @app.design.38
  Scenario: 저장 버튼은 사용자가 바꾼 순간에 생기며 둘레는 200ms에 자리를 내주고 바꾼 것을 되돌리면 나간다
    Given 이미 있는 것을 여는 양식을 연다
    When 칸을 바꾸고 되돌린다
    Then 바꾸기 전에는 저장 자리가 없고 바꾸면 높이가 열리는 자리에 저장이 생기며 되돌리면 자리째 나간다

  # canon: {"schema":1,"at":"2026-11-27T09:00:00Z","actor":{"agent_id":"WebUI.DsBase8","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:ds-base.F4
  @app.design.39
  Scenario: 연결이 없다는 말은 서버에 닿지 못했을 때만 하고 기기에 남은 다음 쪽 표시가 첫 쪽의 요청에 붙지 않는다
    Given 성장 탭의 읽기가 기기에 남아 있고 다음 쪽 표시가 null인 앱을 다시 연다
    When 성장 탭이 다시 읽고 서버가 422로 거절하는 읽기도 있다
    Then 요청에 cursor가 없고 슬롯과 한 줄은 연결이 없다고 말하지 않는다

  # canon: {"schema":1,"at":"2026-11-27T09:10:00Z","actor":{"agent_id":"WebUI.DsBase8","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F4
  @app.design.40
  Scenario: 연결이 끊긴 순간의 한 줄은 맨 위 머리줄 안의 제목 오른쪽 슬롯 왼쪽에 흐름 밖으로 뜨고 제목과 동작과 본문을 덮지 않는다
    Given 월 머리줄과 하루 페이지와 들어간 화면을 360px와 390px 폭으로 연다
    When 연결이 끊긴다
    Then 한 줄의 박스는 머리줄 안에서 제목 오른쪽 슬롯 왼쪽에 있고 제목과 동작과 슬롯과 본문 첫 요소를 덮지 않으며 아무것도 밀리지 않고 자리가 56px 아래면 그리지 않는다

  # canon: {"schema":1,"at":"2026-11-27T09:30:00Z","actor":{"agent_id":"WebUI.DsBase8","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F6
  @app.design.41
  Scenario: 저장 자리는 폼의 간격까지 한 길이로 200ms에 열리고 닫혀 아래 줄이 첫 프레임과 마지막 프레임에 뛰지 않으며 저장 버튼은 열린 뒤 한 번만 보이게 스크롤된다
    Given 이미 있는 것을 여는 폼을 연다
    When 칸을 바꾸고 되돌리는 동안 아래 줄의 위치를 프레임마다 잰다
    Then 아래 줄은 슬롯이 생기는 순간에 그대로이고 간격과 단추를 합친 길이만큼만 한 방향으로 움직이며 슬롯이 나갈 때도 뛰지 않고 스크롤은 열린 뒤 한 번 일어난다

  # canon: {"schema":1,"at":"2026-11-29T07:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F4
  @app.design.42
  Scenario: 일정 화면의 할 일 적기 칸은 자기 테두리가 없고 타일 안쪽 12px에서 끝난다
    Given 할 일이 딸린 일정의 화면을 연다
    When 할 일 적기 칸을 본다
    Then 칸은 테두리와 고리가 없고 타일의 오른쪽 가장자리에서 12px 안에서 끝나며 눌리면 타일의 잉크 선 하나만 생긴다

  # canon: {"schema":1,"at":"2026-11-29T07:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F4
  @app.design.43
  Scenario: 안쪽이 44px보다 좁은 달력 칸은 감정 얼굴을 날짜 숫자 아래 줄에 그린다
    Given 840px 폭의 달력을 연다
    When 칸의 숫자 줄을 본다
    Then 좁은 칸의 줄은 세로로 쌓이고 넓은 칸은 숫자 오른쪽에 얼굴이 있다

  # canon: {"schema":1,"at":"2026-11-29T07:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F4
  @app.design.44
  Scenario: 야외 전환은 이름 있는 줄 전체가 눌린다
    Given 일정 화면을 연다
    When 야외 줄을 본다
    Then 이름표가 줄 전체에 펼쳐져 어디를 눌러도 전환이 바뀌고 전환 단추는 그 위에 있다

  # canon: {"schema":1,"at":"2026-11-29T07:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F4
  @app.design.45
  Scenario: 끝낸 일정의 스티커는 종류와 상관없이 초록이다
    Given 종류가 약속인 일정을 끝낸 날을 하루 보기와 달력으로 연다
    When 시간 없는 줄과 달력 칸을 본다
    Then 두 곳의 스티커 모두 초록이고 약속의 색은 없다

  # canon: {"schema":1,"at":"2026-11-29T07:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F4
  @app.design.46
  Scenario: 날짜에 놓기의 달은 달력 탭과 같은 칸이고 고른 날이 selected-mark이며 오늘의 숫자가 초록 면이다
    Given 날짜에 놓기 화면을 연다
    When 오늘과 다른 날을 누른다
    Then 칸은 달력 탭의 칸과 같고 누른 날이 selected-mark이며 오늘의 숫자는 초록 면이다

  # canon: {"schema":1,"at":"2026-11-29T07:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F4
  @app.design.47
  Scenario: 일정 적기의 시간 없이 이 날에는 아래 막대의 주 단추이고 제목이 없으면 옅고 눌리지 않는다
    Given 일정 적기 화면을 연다
    When 제목이 비어 있을 때와 제목을 적은 뒤의 시간 없이 이 날에를 본다
    Then 달력 아래가 아니라 아래 막대에 고정된 단추이고 제목이 없으면 옅고 눌리지 않으며 시간 줄도 눌리지 않고 그 위 한 줄이 제목을 적어 달라고 말하며 제목을 적으면 눌리고 키보드의 Enter는 아무것도 적지 않는다

  # canon: {"schema":1,"at":"2026-11-29T07:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F6
  @app.design.48
  Scenario: 루틴 고치기의 저장은 한 줄 전체 길이의 단추다
    Given 루틴 고치기 화면을 연다
    When 저장 단추를 본다
    Then 다른 양식처럼 폭이 한 줄 전체다

  # canon: {"schema":1,"at":"2026-11-29T07:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F4
  @app.design.49
  Scenario: 공휴일이 아닌 날의 요약은 날짜와 같은 왼쪽에서 시작한다
    Given 공휴일이 아닌 날의 하루 보기를 연다
    When 날짜 줄을 본다
    Then 빈 공휴일 이름 자리가 폭이 없어 요약이 날짜의 왼쪽에서 시작한다

  # canon: {"schema":1,"at":"2026-11-29T07:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F4
  @app.design.50
  Scenario: 루틴이 있는데 그날 하는 것이 없는 날에는 루틴 이름도 동그라미 줄도 더 해냄도 없어 루틴 줄이 아예 없다
    Given 다른 요일에만 하는 루틴이 하나 있는 날의 하루 보기를 연다
    When 루틴이 있는 줄을 찾는다
    Then 루틴 이름과 쉬기와 동그라미와 더 해냄 단추가 모두 없다

  # canon: {"schema":1,"at":"2026-11-29T07:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F4
  @app.design.51
  Scenario: 끝낸 일정의 잠긴 날짜 줄 아래에 까닭 한 줄이 있다
    Given 끝낸 일정의 화면을 연다
    When 잠긴 날짜 줄을 본다
    Then 끝낸 일정은 날짜를 바꿀 수 없어요 한 줄이 아래에 있다

  # canon: {"schema":1,"at":"2026-11-29T07:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F4
  @app.design.52
  Scenario: 든 것이 없는 놓기 단은 할 일을 왼쪽에서 고르라고 하고 놓기 화면의 머리는 닫기다
    Given 840px 폭에서 할 일 탭을 연다
    When 할 일을 고르기 전과 후의 오른쪽 단을 본다
    Then 고르기 전에는 맨 위 한 줄이 말하고 고른 뒤에는 그 줄이 없고 머리 오른쪽이 닫기다

  # canon: {"schema":1,"at":"2026-11-29T07:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F4
  @app.design.53
  Scenario: 회고의 머리는 날짜 옆에 몇 번째 단계인지 말하고 첫 단계의 글은 오늘 붙인 스티커 개수다
    Given 오늘의 회고를 연다
    When 머리와 스티커 줄의 글을 본다
    Then 머리에 1/4가 있고 글은 오늘 붙인 스티커 N개다

  # canon: {"schema":1,"at":"2026-11-29T08:00:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:ds-base.F4
  @app.design.54
  Scenario: 공휴일 이름이 나중에 읽혀도 날짜 줄의 요약은 제자리이고 이름은 같은 줄의 오른쪽 끝에 온다
    Given 요약이 있는 하루 보기의 날짜 줄에 공휴일 이름이 아직 없다
    When 공휴일 이름이 읽힌다
    Then 요약의 요소와 자리는 그대로이고 이름은 요약 뒤 오른쪽 끝에 생긴다

  # canon: {"schema":1,"at":"2026-11-30T12:41:16Z","actor":{"agent_id":"Redesign0","role":"implementer","session_id":"Redesign0"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F12
  @app.design.55
  Scenario: gsap을 어느 파일에서든 불러오면 검사가 그 파일을 알려 준다
    Given 부품 폴더의 파일과 화면의 파일이 gsap을 불러온다
    When 구조 검사를 돌린다
    Then 한 애니메이션 라이브러리 규칙이 그 파일을 알리고 실패로 끝난다

  # canon: {"schema":1,"at":"2026-11-30T12:41:22Z","actor":{"agent_id":"Redesign0","role":"implementer","session_id":"Redesign0"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F12
  @app.design.56
  Scenario: 부품 폴더의 어느 파일이든 Base UI를 불러오면 검사가 그 파일을 알려 준다
    Given 부품 폴더의 새 파일과 예전 스무 파일의 하나인 바닥 시트 파일이 Base UI를 불러온다
    When 구조 검사를 돌린다
    Then 헤드리스 기반 규칙이 두 파일을 알리고 실패로 끝난다

  # canon: {"schema":1,"at":"2026-11-30T12:41:26Z","actor":{"agent_id":"Redesign0","role":"implementer","session_id":"Redesign0"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F12
  @app.design.57
  Scenario: 화면 파일에 기울인 요소를 넣어도 검사가 통과한다
    Given 화면 파일에 기울인 요소가 있다
    When 구조 검사를 돌린다
    Then 기울임을 알리는 규칙은 없고 검사는 그 파일을 알리지 않는다

  # canon: {"schema":1,"at":"2026-11-30T12:41:30Z","actor":{"agent_id":"Redesign0","role":"implementer","session_id":"Redesign0"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F12
  @app.design.58
  Scenario: 가져온 부품 파일에 팔레트 색이 남아 있으면 검사가 그 파일과 줄을 알려 준다
    Given 가져온 부품 폴더의 파일에 팔레트 색이 있다
    When 팔레트 색 검사를 돌린다
    Then 그 파일과 줄을 알리고 실패로 끝난다

  # canon: {"schema":1,"at":"2026-11-30T12:41:34Z","actor":{"agent_id":"Redesign0","role":"implementer","session_id":"Redesign0"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F12
  @app.design.59
  Scenario: 항목을 들일 때 @radix-ui/react-* import는 radix-ui 하나로 고쳐 쓰인다
    Given 항목의 파일이 @radix-ui/react-dialog와 @radix-ui/react-slot을 불러온다
    When 항목을 들일 때의 import 고쳐 쓰기를 돌린다
    Then radix-ui의 한 줄이 두 부품을 불러오고 Slot은 radix-ui의 Slot 부품으로 쓰인다

  # canon: {"schema":1,"at":"2026-11-30T13:25:11Z","actor":{"agent_id":"Redesign1","role":"implementer","session_id":"Redesign1"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F1
  @app.design.60
  Scenario: 미루기 시트를 열고 Tab을 이어 누르면 포커스가 시트 안에서 돌고 Esc로 닫으면 미루기로 돌아온다
    Given 공용 시트가 닫힌 화면에서 미루기 단추를 눌렀다
    When Tab을 여러 번 누르고 Esc를 누른다
    Then 포커스는 늘 시트 안에 있고 뒤 화면의 줄로 나가지 않으며 시트가 닫히면 포커스가 미루기에 있다

  # canon: {"schema":1,"at":"2026-11-30T13:25:15Z","actor":{"agent_id":"Redesign1","role":"implementer","session_id":"Redesign1"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F1
  @app.design.61
  Scenario: 확인 창은 가림막을 눌러도 남고 600px 미만에서 시트는 작은 창이 아니라 바닥에 붙은 시트다
    Given 412px 화면에서 지우기 확인 창과 미루기 시트를 연다
    When 확인 창의 가림막을 누르고 시트의 자리를 본다
    Then 확인 창은 남아 있다가 취소로 닫히고 시트는 화면 폭 그대로 화면 아래 끝에 붙어 있으며 작은 창이 아니다

  # canon: {"schema":1,"at":"2026-11-30T13:25:18Z","actor":{"agent_id":"Redesign1","role":"implementer","session_id":"Redesign1"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F2
  @app.design.62
  Scenario: 시트를 손잡이로 절반 넘게 끌어 놓으면 닫히고 조금 끌다 놓으면 제자리로 온다
    Given 미루기 시트가 다 올라와 있다
    When 손잡이를 조금 끌다 놓고 다시 높이의 절반 넘게 끌어 놓는다
    Then 조금 끌면 손가락을 따라 내려왔다가 제자리로 돌아오고 절반을 넘기면 닫힌다

  # canon: {"schema":1,"at":"2026-11-30T13:25:22Z","actor":{"agent_id":"Redesign1","role":"implementer","session_id":"Redesign1"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F2
  @app.design.63
  Scenario: 스크롤된 본문에서 아래로 끌면 본문이 스크롤되고 시트는 내려가지 않는다
    Given 본문이 화면보다 긴 시트가 열려 있고 본문이 200px 스크롤되어 있다
    When 본문 가운데에서 손가락을 아래로 끈다
    Then 본문이 위로 스크롤되고 시트의 아래 끝은 화면 아래 끝에 그대로 있으며 시트는 닫히지 않는다

  # canon: {"schema":1,"at":"2026-11-30T13:25:25Z","actor":{"agent_id":"Redesign1","role":"implementer","session_id":"Redesign1"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F2
  @app.design.64
  Scenario: 키보드가 올라오면 시트의 아래 끝이 키보드 위에 붙고 키보드에 덮이지 않는다
    Given 적는 칸이 있는 시트가 열려 있다
    When 키보드가 화면 아래 300px을 덮었다가 내려간다
    Then 시트는 300px만큼 올라가 아래 끝이 키보드 위에 붙고 높이는 남은 곳의 90%까지이며 키보드가 내려가면 화면 아래 끝으로 돌아온다

  # canon: {"schema":1,"at":"2026-11-30T13:25:29Z","actor":{"agent_id":"Redesign1","role":"implementer","session_id":"Redesign1"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F3
  @app.design.65
  Scenario: 시트가 열린 채로 뜬 토스트의 되돌리기를 누르면 되돌려지고 시트는 열려 있다
    Given 미루기 시트가 열려 있다
    When 시트의 내일을 누르고 뜬 토스트의 되돌리기를 누른다
    Then 토스트는 시트의 위 끝에 뜨고 되돌리기가 눌려 되돌려지며 시트는 열린 채로 남는다

  # canon: {"schema":1,"at":"2026-11-30T13:25:32Z","actor":{"agent_id":"Redesign1","role":"implementer","session_id":"Redesign1"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F3
  @app.design.66
  Scenario: 토스트 셋이 이어 떠도 둘만 보이고 겹쳐 쌓이지 않는다
    Given 토스트 자리가 비어 있다
    When 토스트 셋이 이어 뜬다
    Then 새 것부터 둘만 위아래로 보이고 겹쳐 쌓이지 않으며 각 토스트는 상태로 읽히고 자리는 화면 낭독기에 열려 있다

  # canon: {"schema":1,"at":"2026-11-30T13:25:36Z","actor":{"agent_id":"Redesign1","role":"implementer","session_id":"Redesign1"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F4
  @app.design.67
  Scenario: 시간 고르기는 화살표 키만으로 오전 9시를 10시로 바꾸고 화면 낭독기가 고른 줄을 읽는다
    Given 오전 9:00을 보이는 시간 고르기가 있다
    When Tab으로 시 칸에 가서 아래 화살표를 누르고 End와 분 칸의 아래 화살표를 누르고 오후 줄을 누른다
    Then 시각이 10:00이 되고 칸마다 고른 줄이 화면 낭독기가 읽는 줄이며 End는 마지막 줄로 가고 줄을 누르면 그 줄이 골라진다

  # canon: {"schema":1,"at":"2026-11-30T13:25:39Z","actor":{"agent_id":"Redesign1","role":"implementer","session_id":"Redesign1"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F4
  @app.design.68
  Scenario: 기다리는 단추는 옅어지고 다시 눌러도 요청이 한 번만 가며 포커스를 잃지 않는다
    Given 기다리는 단추인 저장이 있다
    When 키보드로 저장을 누르고 기다리는 동안 다시 누른다
    Then 저장은 옅어지고 바쁘다고 읽히며 포커스를 그대로 가지고 두 번째 누름은 요청을 보내지 않는다

  # canon: {"schema":1,"at":"2026-11-30T13:25:43Z","actor":{"agent_id":"Redesign1","role":"implementer","session_id":"Redesign1"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F5
  @app.design.69
  Scenario: 탭을 누르면 고른 표시가 두 탭 사이를 거쳐 200ms 뒤 새 탭에 서고 글자와 막대는 밀리지 않는다
    Given 하루 탭이 골라진 탭 막대이다
    When 성장 탭을 누른다
    Then 초록 알약이 사이의 탭을 거쳐 200ms 뒤 성장 탭에 서고 탭의 글자와 막대는 어느 프레임에도 움직이지 않는다

  # canon: {"schema":1,"at":"2026-11-30T13:25:46Z","actor":{"agent_id":"Redesign1","role":"implementer","session_id":"Redesign1"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F11
  @app.design.70
  Scenario: 움직임 줄이기에서 시트는 다음 프레임에 제자리에 있고 닫으면 내려가는 움직임 없이 사라진다
    Given 움직임 줄이기를 켠 기기의 화면이고 한 번은 주 스레드가 네 배 느린 바쁜 기기다
    When 미루기 시트를 열고 Esc로 닫는다
    Then 시트는 누른 뒤 첫 프레임부터 제자리에 있고 바쁜 기기에서도 화면 아래로 비켜 그려지는 프레임이 없으며 닫으면 내려가는 프레임 없이 사라지고 움직임 줄이기가 꺼진 기기에서는 같은 프레임에 아직 올라오는 중이다

  # canon: {"schema":1,"at":"2026-11-30T13:44:20Z","actor":{"agent_id":"Redesign2","role":"implementer","session_id":"Redesign2"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F5
  @app.design.71
  Scenario: 탭 막대의 알약이 가는 중에 다른 탭을 눌러도 알약은 하나이고 움직임 줄이기에서는 누른 다음 프레임에 새 탭에 서며 글자와 막대는 밀리지 않는다
    Given 412px 화면의 하루 탭이 골라진 탭 막대이고 한 번은 움직임 줄이기를 켠 기기다
    When 성장 탭을 누르고 알약이 가는 중인 80ms 뒤 사진첩 탭을 누르고 움직임 줄이기를 켠 기기에서는 성장 탭을 누른다
    Then 어느 프레임에도 알약은 하나이고 사진첩 탭에 서며 탭의 글자와 막대는 움직이지 않고 움직임 줄이기에서는 누른 뒤 첫 프레임부터 알약이 성장 탭에 있어 가는 중의 프레임이 없다

  # canon: {"schema":1,"at":"2026-11-30T13:56:08Z","actor":{"agent_id":"Redesign2","role":"implementer","session_id":"Redesign2"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F6
  @app.design.72
  Scenario: 접히는 묶음은 누르면 200ms에 열리고 아래 줄이 이어서 자리를 내주며 접기로 같은 길을 돌아온다
    Given 412px 화면에 두 줄을 품은 접힌 묶음 '2개 더'와 그 아래 줄이 있다
    When '2개 더'를 누르고 열린 뒤 '접기'를 누른다
    Then 아래 줄은 사이의 자리를 거쳐 두 줄만큼 내려가 260ms 안에 서고 접기를 누르면 같은 길로 처음 자리에 돌아온다

  # canon: {"schema":1,"at":"2026-11-30T13:56:12Z","actor":{"agent_id":"Redesign2","role":"implementer","session_id":"Redesign2"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F6
  @app.design.73
  Scenario: 상태 알약은 기록이 올라가는 동안만 퍼지는 고리를 그리고 어느 상태로도 머리줄의 이름과 자리가 밀리지 않는다
    Given 412px 화면의 머리줄에 상태가 없다
    When 상태가 기록이 올라가는 중, 연결 없음, 반영하지 못한 기록으로 차례로 바뀐다
    Then 올라가는 중에만 원에서 고리가 퍼지고 연결 없음과 반영하지 못한 기록은 멈춘 원이며 머리줄의 이름과 상태 자리는 상태가 없을 때와 같은 자리와 크기다

  # canon: {"schema":1,"at":"2026-11-30T13:56:15Z","actor":{"agent_id":"Redesign2","role":"implementer","session_id":"Redesign2"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F11
  @app.design.74
  Scenario: 움직임 줄이기에서는 상태 알약의 고리와 스켈레톤의 빛이 그려지지 않고 접히는 묶음은 바로 열린다
    Given 움직임 줄이기를 켠 기기의 412px 화면에 기록이 올라가는 중인 상태와 스켈레톤과 접힌 묶음이 있다
    When 화면을 보고 '2개 더'를 누른다
    Then 상태 알약에 고리가 없고 스켈레톤에 지나가는 빛이 없으며 아래 줄은 누른 뒤 둘째 프레임부터 새 자리에 있고 움직임 줄이기가 꺼진 기기에서는 스켈레톤에 빛이 지나간다

  # canon: {"schema":1,"at":"2026-11-30T14:07:49Z","actor":{"agent_id":"Redesign2","role":"implementer","session_id":"Redesign2"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F6
  @app.design.75
  Scenario: 하루의 저녁 물음은 또뚱이 그림과 적기·닫기가 있는 알림 카드이고 셋을 넘는 시간 없는 일은 접히는 묶음으로 열고 접으며 다가오는 날은 D-n이 붙은 날의 선이다
    Given 오늘 저녁 7시이고 오늘에 시간 없는 할 일이 다섯 개 있으며 이틀 뒤에 엄마 생신이 있다
    When 하루를 열어 저녁 물음을 보고 '2개 더'를 눌렀다가 '접기'를 누르고 달력 머리의 다가오는 날을 연다
    Then 저녁 물음은 또뚱이 그림과 적기와 닫기가 든 카드 하나이고 줄은 셋에서 다섯으로 열렸다가 셋으로 접히며 다가오는 날의 엄마 생신 줄에 D-2가 붙어 있다

  # canon: {"schema":1,"at":"2026-11-30T14:07:54Z","actor":{"agent_id":"Redesign2","role":"implementer","session_id":"Redesign2"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F6
  @app.design.76
  Scenario: 하루를 연 뒤 늦게 온 읽기로 줄이 밀리지 않고 하루 시작 전 새벽 일정은 축에서 빠지지 않는다
    Given 오늘 저녁 7시이고 오늘에 새벽 4시 일정과 시간 없는 할 일이 있으며 감정은 하루를 연 뒤에 읽힌다
    When 하루를 연다
    Then 저녁 물음은 화면 아래 위에 떠 있는 카드 하나로만 오고 흐름 안에 자리를 만들지 않으며 새벽 통화는 오전 6시 줄에서 22시간 아래의 축에 있다

  # canon: {"schema":1,"at":"2026-11-30T14:34:01Z","actor":{"agent_id":"Redesign2","role":"implementer","session_id":"Redesign2"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F4
  @app.design.77
  Scenario: 부품에 준 토큰 클래스는 같은 축의 기본 클래스를 대신하고 글자 크기 토큰은 글자 색에 지워지지 않는다
    Given 웹의 클래스 합치기와 tokens.css의 그림자·모서리·글자 크기·간격·곡선·움직임·길이 토큰이다
    When 토큰 클래스 뒤에 같은 축의 클래스를 주고 글자 크기 토큰 뒤에 글자 색을 준다
    Then 뒤의 클래스만 남아 적는 줄에 칸의 그림자가 남지 않고 글자 크기와 글자 색은 둘 다 남으며 합치기가 아는 이름은 tokens.css의 이름과 같다

  # canon: {"schema":1,"at":"2026-11-30T15:14:27Z","actor":{"agent_id":"Redesign3","role":"implementer","session_id":"Redesign3"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F7
  @app.design.78
  Scenario: 루틴 관리의 줄을 손잡이로 두 칸 아래에 놓으면 줄이 들리고 지나간 줄이 자리를 내주며 놓은 곳의 순서가 한 번 간다
    Given 412px 화면에 운동, 독서, 물 마시기, 일기 네 줄의 순서를 바꾸는 목록이 있다
    When 운동 줄의 손잡이를 손가락으로 눌러 물 마시기 줄의 가운데까지 끌고 뗀다
    Then 끄는 동안 운동 줄은 카드 면으로 들리고 지나간 독서 줄이 위로 자리를 내주며 뗀 뒤에 순서 독서, 물 마시기, 운동, 일기가 한 번만 간다

  # canon: {"schema":1,"at":"2026-11-30T15:14:33Z","actor":{"agent_id":"Redesign3","role":"implementer","session_id":"Redesign3"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F7
  @app.design.79
  Scenario: 루틴 관리와 감정 관리의 순서는 키보드만으로도 바뀌고 다시 열어도 남으며 맨 위로 간 줄의 포커스는 남은 단추에 있다
    Given 루틴 관리와 감정 관리에 줄이 셋 이상 있다
    When 키보드만으로 첫 루틴의 아래로를 두 번 누르고 둘째 루틴의 위로를 누르며 감정 관리에서도 첫 감정의 아래로를 두 번 누른다
    Then 첫 루틴은 셋째에 서고 서버의 순서도 그렇고 다시 열어도 그 자리이며 맨 위로 간 줄에는 위로가 없고 포커스는 그 줄의 아래로에 있으며 감정도 다시 열어도 바꾼 순서다

  # canon: {"schema":1,"at":"2026-11-30T15:14:40Z","actor":{"agent_id":"Redesign3","role":"implementer","session_id":"Redesign3"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F8
  @app.design.80
  Scenario: 회고의 다음은 오른쪽에서 뒤로는 왼쪽에서 24px 안쪽으로 들어오고 점과 아래 단추는 움직이지 않는다
    Given 412px 화면의 회고 걸음과 그 위의 점, 그 아래의 뒤로와 다음 단추다
    When 다음을 누르고 뒤로를 누른다
    Then 다음 걸음은 오른쪽 8px에서 24px 사이에서 들어와 240ms 뒤에는 제자리이고 뒤로는 왼쪽에서 들어오며 어느 프레임에도 아래 단추는 처음 자리다

  # canon: {"schema":1,"at":"2026-11-30T15:14:45Z","actor":{"agent_id":"Redesign3","role":"implementer","session_id":"Redesign3"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F9
  @app.design.81
  Scenario: 사진 셋인 날의 더미를 눌러 다음 사진을 두 번 누르면 셋째 사진이 보이고 사진 한 장인 날에는 넘김 단추가 없다
    Given 지난달 17일에 사진 셋, 10일에 사진 하나, 20일에 일기만 있다
    When 사진첩에서 17일의 사진 더미를 눌러 다음 사진을 두 번 누르고 왼쪽 화살표 키를 누른 뒤 닫고 10일의 더미를 누른다
    Then 3장 중 1번째에서 3장 중 3번째가 되고 마지막 사진에는 다음 사진이 없으며 화살표 키로 2번째로 돌아오고 사진 한 장인 날에는 이전 사진과 다음 사진도 몇 번째인지도 없다

  # canon: {"schema":1,"at":"2026-11-30T15:14:51Z","actor":{"agent_id":"Redesign3","role":"implementer","session_id":"Redesign3"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F9
  @app.design.82
  Scenario: 순간들의 날은 가로로 흐르는 격자에 최근 날부터 서고 올리는 중인 사진은 실제로 간 만큼의 값을 고리와 글로 말한다
    Given 지난달 20일, 17일, 10일에 사진이나 일기가 있고 오늘 올리는 사진 하나는 40% 갔고 하나는 차례를 기다린다
    When 사진첩의 그 달을 열고 오늘의 사진 칸을 본다
    Then 벽돌은 20일, 17일, 10일 순서로 행을 따라 놓이는 격자이고 세로로 흐르는 단이 아니며 보내는 사진의 고리 값과 글은 40%이고 75%가 되면 75%이며 기다리는 사진은 올리는 중이라고만 말한다

  # canon: {"schema":1,"at":"2026-11-30T15:14:56Z","actor":{"agent_id":"Redesign3","role":"implementer","session_id":"Redesign3"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F11
  @app.design.83
  Scenario: 움직임 줄이기에서는 회고의 걸음이 첫 프레임부터 제자리에 있고 사진 더미는 중간 각도를 거치지 않는다
    Given 움직임 줄이기를 켠 기기의 412px 화면에 회고 걸음과 사진 셋의 더미가 있다
    When 다음을 누르고 더미를 본다
    Then 걸음은 누른 뒤 어느 프레임에도 제자리이고 더미의 뒤 사진 둘은 첫 프레임부터 6도와 -6도로 서 있다

  # canon: {"schema":1,"at":"2026-11-30T15:45:33Z","actor":{"agent_id":"Redesign3","role":"implementer","session_id":"Redesign3"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F9
  @app.design.84
  Scenario: 사진 다섯 장인 날의 더미를 열면 사진이 읽히기 전부터 다섯 장으로 세고 읽기가 와도 장 수와 보던 자리가 바뀌지 않는다
    Given 지난달 24일에 사진이 다섯 장 있어 사진첩 카드는 세 장의 더미와 +2이고 그날의 사진 목록은 늦게 온다
    When 더미를 눌러 크게 열고 다음 사진을 세 번 누른 뒤 목록이 온다
    Then 연 첫 프레임부터 5장 중 1번째와 썸네일 다섯이고 아직 안 온 사진의 자리는 기다리는 자리이며 4번째로 간 뒤 목록이 와도 5장 중 4번째이고 썸네일은 다섯이다

  # canon: {"schema":1,"at":"2026-11-30T15:44:13Z","actor":{"agent_id":"Redesign4","session_id":"Redesign4"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F10
  @app.design.85
  Scenario: 동네 찾기에 마포를 적으면 마포구만 남고 화살표와 Enter로 고르면 날씨의 동네가 마포구가 된다
    Given 412px 화면의 설정에서 날씨의 동네를 고르는 화면이 열려 있다
    When 동네 찾기 칸에 마포를 적고 아래 화살표와 Enter를 누른다
    Then 목록에는 서울특별시의 마포구 한 줄만 남고 칸의 포커스는 그대로이며 Enter 뒤 날씨 설정의 동네가 마포구이고 다시 열면 마포구 줄이 고른 모양이다

  # canon: {"schema":1,"at":"2026-11-30T15:44:24Z","actor":{"agent_id":"Redesign4","session_id":"Redesign4"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F10
  @app.design.86
  Scenario: 로그인 화면은 가운데 카드에 Google 단추 하나만 있고 이메일과 비밀번호 칸이 없으며 초대받지 않은 계정은 원인을 말하는 알림 카드를 본다
    Given 로그아웃한 사람과 초대받지 않은 Google 계정으로 돌아온 사람이다
    When 로그인 화면을 연다
    Then 가운데 카드에 앱 이름과 Google 단추 하나만 있고 이메일과 비밀번호 칸과 가입 줄이 없으며 초대받지 않은 사람에게는 원인을 말하는 알림 카드와 다른 계정으로 로그인 단추가 있다

  # canon: {"schema":1,"at":"2026-11-30T15:44:34Z","actor":{"agent_id":"Redesign4","session_id":"Redesign4"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F10
  @app.design.87
  Scenario: 설정은 이름 카드 아래 줄 묶음 카드이고 하루 시작 시각은 시간 칸에서 화살표 키만으로 오전 5시로 바꿔 저장하면 설정 줄과 하루의 축이 오전 5시가 된다
    Given 설정이 열려 있고 하루 시작 시각이 오전 6시이다
    When 이름 카드와 줄 묶음 카드를 보고 하루 시작 시각을 열어 시간 칸에서 위 화살표를 한 번 누르고 저장을 누른다
    Then 설정 맨 위는 이름이 든 카드이고 줄은 묶음마다 카드이며 시간 칸은 오전 5시를 고른 줄로 읽히고 설정의 줄과 하루 보기의 첫 시각이 오전 5시가 된다

  # canon: {"schema":1,"at":"2026-11-30T15:44:42Z","actor":{"agent_id":"Redesign4","session_id":"Redesign4"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F10
  @app.design.88
  Scenario: 만든 접근 키의 복사가 막히면 직접 복사하는 길을 말하고 복사되면 단추가 복사했어요라고 말한 뒤 2초 뒤 돌아온다
    Given 접근 키를 막 만들어 값이 보이고 한 번은 기기가 복사를 막는다
    When 복사를 누른다
    Then 막히면 값을 눌러 직접 복사하라는 안내가 보이고 복사되면 단추가 복사했어요로 바뀌었다가 2초 뒤 복사로 돌아오며 복사한 뒤 닫으면 묻지 않는다

  # canon: {"schema":1,"at":"2026-11-30T15:44:51Z","actor":{"agent_id":"Redesign4","session_id":"Redesign4"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:avara-redesign.F10
  @app.design.89
  Scenario: 설정을 주소로 여는 동안 이름 카드와 줄 묶음 자리의 틀이 서고 가져오기는 걸음마다 한 화면이며 머리의 점이 몇째 걸음인지 말한다
    Given 서버의 답이 늦고 가져오기에 고를 파일이 있다
    When 설정을 주소로 열고 가져오기에서 파일을 고른다
    Then 설정의 틀은 이름 카드와 줄 묶음 자리의 스켈레톤이고 가져오기의 머리 점은 4단계 중 1단계에서 미리보기의 2단계로 바뀌며 걸음마다 한 화면만 보인다

  # canon: {"schema":1,"at":"2026-11-30T15:45:06Z","actor":{"agent_id":"Redesign4","session_id":"Redesign4"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:avara-redesign.F12
  @app.design.90
  Scenario: 공용 부품 폴더가 내보내는 부품 가운데 화면이 쓰지 않는 것이 생기면 검사가 실패한다
    Given 공용 부품 폴더의 내보내는 이름들과 화면 코드다
    When 화면이 하나도 쓰지 않는 부품을 내보내는 목록에 넣는다
    Then 검사가 그 이름을 쓰는 곳이 없는 부품으로 알린다
