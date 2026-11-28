Feature: insight moments
  # canon: {"schema":1,"at":"2026-11-25T16:36:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}

  # canon: {"schema":1,"at":"2026-11-25T16:36:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:moments-gallery.F1
  @insight.moments.01
  Scenario: 사진이나 일기가 있는 날이 최신순 카드로 나오고 사진은 셋과 남은 수다
    Given 사진 2장과 일기가 있는 날과 사진 5장만 있는 날이 있다
    When moments를 포함해 읽는다
    Then 카드 둘이 최신순이고 둘째는 사진 셋에 남은 수 2다

  # canon: {"schema":1,"at":"2026-11-25T16:36:46Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:moments-gallery.F1
  @insight.moments.02
  Scenario: 감정이나 한 줄만 있는 날과 지운 날은 카드가 없고 일기가 없으면 한 줄이 대신 나온다
    Given 감정만 한 줄만 공백 일기만 있는 날과 사진을 뗀 날이 있다
    When moments를 포함해 읽는다
    Then 카드가 없고 사진만 있는 날의 카드에는 한 줄이 있다

  # canon: {"schema":1,"at":"2026-11-25T16:36:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:moments-gallery.F1
  @insight.moments.03
  Scenario: 내리면 이전 달이 이어지고 기록이 없는 사람은 목록이 비어 있다
    Given 여러 달에 사진이나 일기가 있다
    When hasMoments로 한 번에 한 달씩 읽는다
    Then 최신 달부터 이어지고 기록 없는 사람은 빈 목록이다

  # canon: {"schema":1,"at":"2026-11-25T16:36:47Z","actor":{"agent_id":"Impl1","role":"implementer","session_id":"ses_ad8c514fc0ffcc6596fd1412"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:moments-gallery.F4
  @insight.moments.04
  Scenario: 로그인하지 않은 요청은 읽지 못하고 다른 사람의 기록은 나오지 않는다
    Given 한 사람의 기록과 다른 사람이 있다
    When 각자 읽고 로그인 없이 읽는다
    Then 각자 자기 것만이고 로그인 없이는 401이다

  # canon: {"schema":1,"at":"2026-11-25T22:03:00Z","actor":{"agent_id":"canon-scaffold","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:moments-gallery.F2
  @insight.moments.05
  Scenario: 카드를 누르면 성장 탭에서 왔다는 표시와 함께 그 날의 하루 페이지가 열린다
    Given 사진과 일기가 있는 날의 카드가 있다
    When 카드를 누른다
    Then 그 날이 속한 달과 날짜가 성장 탭에서 왔다는 표시와 함께 주소가 되어 하루 페이지가 열린다

  # canon: {"schema":1,"at":"2026-11-26T01:21:00Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:moments-gallery.F2
  @insight.moments.06
  Scenario: 읽을 수 없는 사진은 그 자리에 이유가 보이고 카드는 남아 그 날을 연다
    Given 사진 넷과 일기가 있는 날의 카드가 있다
    When 카드의 사진 하나를 브라우저가 열지 못하고 카드를 누른다
    Then 그 사진 자리에 사진을 열지 못했다는 이유가 보이고 카드는 날짜와 함께 남으며 누르면 그 날의 하루 페이지가 열린다

  # canon: {"schema":1,"at":"2026-11-26T01:21:01Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:happy
  @flow:moments-gallery.F3
  @insight.moments.07
  Scenario: 사진을 모두 뗀 날과 일기를 모두 지운 날은 카드가 없어진다
    Given 사진 하나만 있는 날과 일기만 있는 날과 사진과 일기가 있는 날이 있다
    When 사진을 떼고 일기를 모두 지운 뒤 성장 탭을 다시 연다
    Then 사진을 뗀 날과 일기를 지운 날의 카드는 없고 사진과 일기가 남은 날의 카드는 그대로 있다

  # canon: {"schema":1,"at":"2026-11-26T01:21:02Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:edge
  @flow:moments-gallery.F1
  @insight.moments.08
  Scenario: 감정만 남은 날은 캘린더에는 있고 카드는 없다
    Given 감정만 있는 날과 사진과 일기가 있는 날이 있다
    When 그 달의 캘린더와 성장 탭을 연다
    Then 감정만 있는 날은 캘린더에 감정이 있는 칸으로 보이고 성장 탭에는 카드가 없다

  # canon: {"schema":1,"at":"2026-11-26T01:27:49Z","actor":{"agent_id":"WebUI","role":"implementer"}}
  @subject:insight
  @lane:behavior
  @case:failure
  @flow:moments-gallery.F3
  @insight.moments.09
  Scenario: 서버가 일기를 비우는 쓰기를 받지 않으면 그 날의 카드는 그대로 남는다
    Given 일기만 있는 날과 사진과 일기가 있는 날의 카드가 있고 서버가 이제 쓰기를 받지 않는다
    When 일기만 있는 날의 일기를 모두 지우고 성장 탭을 다시 연다
    Then 지우는 쓰기가 반영하지 못한 기록으로 남고 일기만 있는 날의 카드는 그대로 있으며 다른 카드도 그대로 있다
