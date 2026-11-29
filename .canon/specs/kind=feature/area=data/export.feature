Feature: data export
  # canon: {"schema":1,"at":"2026-11-25T17:06:32Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T17:06:32Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:backup-export.F1
  @data.export.01
  Scenario: 내보내기를 요청하면 만드는 중을 거쳐 받을 수 있음이 되고 같은 요청은 작업 하나다
    Given 내보낼 기록이 있다
    When 같은 번호로 두 번 요청하고 작업을 끝까지 돌린다
    Then 작업은 하나이고 상태는 받을 수 있음이다

  # canon: {"schema":1,"at":"2026-11-25T17:06:34Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:backup-export.F2
  @data.export.02
  Scenario: 번들에는 모든 변경 기록과 지금 상태가 있고 접으면 같으며 이메일과 이름이 없다
    Given 미룸 체인과 지운 일정과 루틴과 감정과 일기가 있다
    When 번들을 받아 변경 기록을 접는다
    Then 접은 결과가 지금 상태와 같고 체인과 지운 일정의 기록이 있고 이메일이나 이름이 없다

  # canon: {"schema":1,"at":"2026-11-25T17:06:35Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:backup-export.F1
  @data.export.03
  Scenario: 다른 사람과 로그인 없는 요청과 만들지 못한 번들과 7일 지난 번들은 열리지 않는다
    Given 한 사람의 번들이 있다
    When 다른 사람과 로그인 없이 열고 만드는 중에 열고 7일 뒤에 연다
    Then 모두 401이나 404다

  # canon: {"schema":1,"at":"2026-11-25T17:06:36Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:backup-export.F4
  @data.export.04
  Scenario: 캘린더 파일에는 일정이 할 일로 있고 31일 반복은 말일이며 안함은 취소가 아니다
    Given 일정과 31일 반복과 언젠가가 있다
    When 캘린더 파일과 언젠가 파일을 받는다
    Then 완료와 해야 함이 있고 말일 규칙이 있고 취소가 없고 언젠가는 날짜가 없다

  # canon: {"schema":1,"at":"2026-11-25T17:06:37Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:backup-export.F5
  @data.export.05
  Scenario: 주의 첫 일일 작업에서 사람마다 그 주의 사본이 생기고 같은 주에는 다시 시작하지 않는다
    Given 두 사람의 기록이 있다
    When 수요일과 일요일의 일일 작업을 돌린다
    Then 사람마다 그 주 일요일의 이름이 붙은 사본이 한 번씩 있고 같은 주를 다시 시작하지 않는다

  # canon: {"schema":1,"at":"2026-11-25T17:06:38Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:backup-export.F5
  @data.export.06
  Scenario: 한 사람의 사본이 실패해도 다른 사람의 사본은 만들어지고 8주가 지난 사본은 지워진다
    Given 한 사람의 기록이 읽히지 않는다
    When 일일 작업을 돌리고 8주 뒤에 다시 돌린다
    Then 다른 사람의 사본은 있고 8주 뒤에는 지워진다

  # canon: {"schema":1,"at":"2026-11-25T19:32:24Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:backup-export.F5
  @data.export.07
  Scenario: 주간 사본은 한 번에 정해진 수만 시작하고 다음 날들이 나머지를 이어 사람마다 한 번씩만 만든다
    Given 한 번에 시작하는 수보다 많은 사람의 기록이 있다
    When 일요일과 그다음 날들의 일일 작업을 돌린다
    Then 한 번에 정해진 수만 시작하고 나머지는 다음 날에 이어져 사람마다 사본 하나가 한 번씩 생긴다

  # canon: {"schema":1,"at":"2026-11-25T19:32:25Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:backup-export.F5
  @data.export.08
  Scenario: 일요일에 일일 작업이 돌지 않은 주는 다음 날의 작업이 그 일요일의 이름으로 시작하고 다음 일요일이 다음 주를 시작한다
    Given 일요일에 일일 작업이 돌지 않은 주가 있다
    When 그 주의 월요일부터 토요일까지 일일 작업을 돌린다
    Then 월요일의 작업이 그 일요일 이름의 사본을 사람마다 시작하고 나머지 날은 다시 시작하지 않으며 다음 일요일에 새 주의 사본이 생긴다

  # canon: {"schema":1,"at":"2026-11-25T21:54:01Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:backup-export.F3
  @data.export.09
  Scenario: 사진 받기는 사진 3장의 본을 기기에서 한 파일로 묶는다
    Given 사진 3장이 올라간 계정의 내보내기가 받을 수 있음이다
    When 사진 받기를 눌러 기기에서 묶는다
    Then 한 파일에 3장의 본이 번들의 파일 이름대로 담기고 사진 3장을 받았다고 보인다

  # canon: {"schema":1,"at":"2026-11-25T22:02:36Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:backup-export.F3
  @data.export.10
  Scenario: 기기의 한도를 넘으면 사진은 여러 파일로 나뉘고 올라가지 않은 사진은 담지 않고 개수를 알린다
    Given 한 파일에 다 담기지 않는 사진과 아직 올라가지 않은 사진이 있다
    When 사진 받기를 누른다
    Then 사진이 여러 파일로 나뉘어 빠짐없이 담기고 올라가지 않은 사진은 담기지 않으며 그 개수가 보인다

  # canon: {"schema":1,"at":"2026-11-25T22:02:37Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:backup-export.F2
  @data.export.11
  Scenario: 받을 수 없는 번들은 파일을 저장하지 않고 지난 번들이면 다시 내보내라고 한다
    Given 서버가 모르는 번들의 번호가 기기에 남아 있다
    When 내보내기 화면을 열고 기록 파일을 받으려 한다
    Then 서버는 번들을 찾을 수 없다고 거절하고 화면은 받을 수 있는 기간이 지났다며 다시 내보내기를 권한다

  # canon: {"schema":1,"at":"2026-11-25T22:02:38Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:backup-export.F4
  @data.export.12
  Scenario: 연결이 없으면 캘린더 파일 받기는 눌리지 않고 이유가 보이며 끊긴 요청은 파일을 만들지 않는다
    Given 받을 수 있는 내보내기가 있다
    When 연결이 없는 채 캘린더 파일 받기를 본다
    Then 단추가 꺼지고 연결이 없다는 말이 보이며 끊긴 요청은 연결 오류로 끝나 저장할 파일이 없다
