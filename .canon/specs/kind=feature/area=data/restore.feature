Feature: data restore
  # canon: {"schema":1,"at":"2026-11-25T17:06:39Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T17:06:39Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:backup-restore.F1
  @data.restore.01
  Scenario: 미리보기는 종류별 개수와 날짜 범위와 다른 계정 표시만 말하고 기록을 바꾸지 않는다
    Given 다른 계정에서 내보낸 3일치 번들이 있다
    When 미리보기를 본다
    Then 개수와 범위와 다른 계정 표시가 있고 제목과 글과 이메일이 없고 기록은 그대로다

  # canon: {"schema":1,"at":"2026-11-25T17:06:40Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:backup-restore.F2
  @data.restore.02
  Scenario: 빈 계정에 복원하면 내보낸 계정과 같은 화면이 되고 복원도 기록으로 남는다
    Given 내보낸 계정의 번들과 빈 계정이 있다
    When 확인 번호로 복원하고 끝까지 돌린다
    Then 일정과 루틴과 스티커와 일기와 숫자가 같고 복원한 사실이 기록에 있다

  # canon: {"schema":1,"at":"2026-11-25T17:06:40Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:backup-restore.F2
  @data.restore.03
  Scenario: 이미 기록이 있는 계정은 지금의 기록이 그대로이고 같은 파일을 다시 올리면 이미 있는 기록뿐이다
    Given 기록이 있는 계정에 파일을 복원했다
    When 같은 파일을 다시 미리본다
    Then 더해질 것은 없고 이미 있는 기록이 전부다

  # canon: {"schema":1,"at":"2026-11-25T17:06:42Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:backup-restore.F2
  @data.restore.04
  Scenario: 확인 번호가 다르거나 다른 계정 확인이 없거나 이미 진행 중이면 거절되고 같은 복원은 한 번만 적용된다
    Given 미리본 파일이 있다
    When 틀린 번호와 확인 없이 복원하고 같은 복원을 두 번 부른다
    Then 거절되고 한 번만 적용된다

  # canon: {"schema":1,"at":"2026-11-25T17:06:42Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:backup-restore.F3
  @data.restore.05
  Scenario: 닫은 미리보기와 7일 지난 미리보기로는 복원할 수 없고 아무것도 바뀌지 않는다
    Given 미리보기만 본 파일이 있다
    When 닫고 복원을 부르고 7일 뒤에 부른다
    Then 거절되고 기록은 그대로다

  # canon: {"schema":1,"at":"2026-11-25T17:06:43Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:backup-restore.F5
  @data.restore.06
  Scenario: 다른 형식이나 읽을 수 없는 파일이나 큰 파일은 이유와 함께 거절되고 저장되지 않는다
    Given 맞지 않는 파일들이 있다
    When 미리보기를 요청한다
    Then 이유가 있는 422나 413이고 작업이 없다

  # canon: {"schema":1,"at":"2026-11-25T17:06:44Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:backup-restore.F1
  @data.restore.07
  Scenario: 지금 기록과 충돌하거나 꺼진 기능의 기록은 이유별 개수로 들어오지 않는다
    Given 이미 있는 일정을 만드는 기록과 없는 일정의 기록과 자리가 찬 스티커와 모르는 기능의 기록이 있다
    When 미리보고 복원한다
    Then 이유별 개수가 있고 그 기록은 들어오지 않고 나머지는 들어온다

  # canon: {"schema":1,"at":"2026-11-25T17:06:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:backup-restore.F2
  @data.restore.08
  Scenario: 큰 파일은 나눠 차례로 쓰고 진행은 개수로 보인다
    Given 기록이 한 번에 쓰는 수보다 많은 파일이 있다
    When 복원하고 한 단계씩 돌린다
    Then 진행이 늘고 끝나면 모두 들어와 있다

  # canon: {"schema":1,"at":"2026-11-25T17:06:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:backup-restore.F5
  @data.restore.09
  Scenario: 복원 작업은 만든 사람의 것이라 다른 사람은 보거나 부르지 못한다
    Given 한 사람의 미리보기가 있다
    When 다른 사람이 읽고 복원하고 닫는다
    Then 모두 404이고 복원은 만든 사람의 기록에만 쓰인다

  # canon: {"schema":1,"at":"2026-11-25T22:02:39Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:happy
  @flow:backup-restore.F4
  @data.restore.10
  Scenario: 사진 묶음의 사진은 한 장씩 올라가고 올린 사진 수가 보인다
    Given 사진 둘이 있던 계정의 내보내기 파일을 다른 계정에 복원해 끝났고 서버에는 그 사진 파일이 아직 없으며 그 사진 둘이 든 묶음이 있다
    When 사진 묶음을 올린다
    Then 사진이 한 장씩 올라가 서버에 두 사진의 파일이 남고 올린 사진 2장과 올라가지 않은 사진 없음이 보인다

  # canon: {"schema":1,"at":"2026-11-25T22:02:40Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:data
  @lane:behavior
  @case:failure
  @flow:backup-restore.F4
  @data.restore.11
  Scenario: 위치 정보가 든 사진은 서버가 받지 않아 개수로 보이고 나머지 사진과 글 기록은 그대로다
    Given 같은 방식으로 복원이 끝났고 위치 정보가 남은 사진 하나와 깨끗한 사진 하나가 든 묶음이 있다
    When 사진 묶음을 올린다
    Then 서버가 위치 정보가 든 사진을 받지 않아 서버에는 깨끗한 사진의 파일만 남고 받지 않은 사진 1장으로 세어지며 복원한 기록은 그대로다
