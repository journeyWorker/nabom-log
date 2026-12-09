Feature: app photo
  # canon: {"schema":1,"at":"2026-11-29T11:22:27Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-29T11:22:27Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:day-photo.F1
  @app.photo.01
  Scenario: 큰 사진도 폰의 브라우저에서 긴 변 2048로 빠르게 줄고 Exif 회전은 바로 선다
    Given 폰 크기의 Chrome에 1200만 화소와 1억 8백만 화소의 사진과 Exif 회전이 든 사진이 있다
    When 사진을 줄인다
    Then 긴 변이 2048이고 몇 초 안에 끝나며 서버의 JPEG 규칙에 맞고 회전한 사진은 세로로 서며 작은 사진은 커지지 않는다

  # canon: {"schema":1,"at":"2026-11-29T11:22:30Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:day-photo.F1
  @app.photo.02
  Scenario: 브라우저가 열 수 없는 파일은 이유와 함께 바로 줄이지 못한 사진이 된다
    Given 브라우저가 열 수 없는 형식의 파일이다
    When 사진을 줄인다
    Then 시간을 끌지 않고 열 수 없는 형식이라는 이유와 함께 줄이지 못한 사진이 된다

  # canon: {"schema":1,"at":"2026-11-29T11:22:34Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:day-photo.F1
  @app.photo.03
  Scenario: 사진을 못 줄이면 이유가 한 줄로 보이고 다시 해서 될 일에만 다시 해보기가 있으며 나머지 사진은 이어 간다
    Given 사진 두 장을 골랐는데 한 장이 너무 커서 시간 안에 줄지 않거나 이 기기에서 열 수 없는 사진이다
    When 사진 추가에서 고르고 실패를 본다
    Then 이유가 한 줄로 보이고 닫기만 있고 다시 해보기는 없으며 줄어든 한 장은 하루에 올라간다. 줄이는 중 알 수 없는 문제가 생긴 사진에는 다시 해보기가 있어 못 줄인 사진을 다시 줄이고, 서버가 올리기를 받지 못한 사진에도 다시 해보기가 있다

  # canon: {"schema":1,"at":"2026-11-29T11:22:38Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:day-photo.F3
  @app.photo.04
  Scenario: 올라가는 사진은 브라우저가 알려 주는 만큼의 진행을 보인다
    Given 사진의 파일이 서버로 올라가고 있다
    When 브라우저가 보낸 만큼을 알려 준다
    Then 사진의 올리는 표시는 0에서 전체까지 앞으로만 차오르고 서버의 답으로 끝난다

  # canon: {"schema":1,"at":"2026-12-06T08:25:15Z","actor":{"agent_id":"PhotoEverywhere","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:day-photo.F7
  @app.photo.05
  Scenario: 사진이 보이는 화면에서 그날에 더한다
    Given 오늘과 지난 날을 열 수 있고 사진첩에 날짜 카드와 이 달의 한 장이 있다
    When 하루 화면, 사진첩, 날짜 카드, 이 달의 한 장, 사진 크게 보기에서 사진을 고른다
    Then 하루 화면과 날짜 카드는 그날에 붙고 사진 크게 보기는 보고 있던 날에 붙는다
    And 사진첩과 이 달의 한 장은 캘린더에서 고른 날짜에 붙고 그 날짜의 사진첩에서 볼 수 있다

  # canon: {"schema":1,"at":"2026-12-06T08:25:21Z","actor":{"agent_id":"PhotoEverywhere","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:day-photo.F7
  @app.photo.06
  Scenario: 아직 오지 않은 날로 사진을 추가하지 않는다
    Given 사진첩에서 사진을 붙일 날짜를 골랐다
    When 캘린더에서 아직 오지 않은 날을 누른 뒤 사진을 고른다
    Then 고른 날짜는 바뀌지 않고 사진은 먼저 고른 날에 붙는다

  # canon: {"schema":1,"at":"2026-12-08T15:32:50Z","actor":{"agent_id":"GalaxyRead","role":"implementer","session_id":"galaxy-read-20261209"}}
  @subject:app
  @case:failure
  @flow:day-photo.F1
  @app.photo.07
  Scenario: 고른 사진을 읽지 못하면 나머지는 붙고 다시 해보기로 사진을 고를 수 있다
    Given 사진 여러 장을 골랐는데 기기에서 그중 한 장을 읽을 수 없다
    When 사진을 더한다
    Then 읽을 수 있는 사진은 고른 순서대로 올라가고 읽지 못한 사진에는 이유가 보인다
    And 다시 해보기를 누르면 선택기가 열려 사진을 다시 고를 수 있다
    And 앞에서 붙인 사진은 다시 붙지 않는다

  # canon: {"schema":1,"at":"2026-12-08T16:54:36Z","actor":{"agent_id":"uppy-migrate","role":"implementer","session_id":"uppy-migrate"}}
  @subject:record
  @case:normal
  @flow:photo-upload-batch.F1
  @app.photo.08
  Scenario: 여러 사진의 업로드가 동시에 진행된다
    Given 한 날에 붙일 수 있는 사진이 여러 장 있다
    When 사진을 한 번에 고른다
    Then 첫 업로드 응답이 오기 전에 다른 사진의 업로드가 시작된다
    And 붙은 사진은 고른 날에서 볼 수 있다

  # canon: {"schema":1,"at":"2026-12-08T16:54:39Z","actor":{"agent_id":"uppy-migrate","role":"implementer","session_id":"uppy-migrate"}}
  @subject:record
  @case:failure
  @flow:photo-upload-batch.F1
  @app.photo.09
  Scenario: 한 장을 올리지 못해도 나머지는 붙는다
    Given 여러 장 중 한 장을 서버에서 일시적으로 받지 못한다
    When 사진을 한 번에 고른다
    Then 나머지 사진은 해당 날에 붙는다
    And 다시 해보기로 실패한 사진만 올라간다

  # canon: {"schema":1,"at":"2026-12-08T16:54:42Z","actor":{"agent_id":"uppy-migrate","role":"implementer","session_id":"uppy-migrate"}}
  @subject:record
  @case:failure
  @flow:photo-upload-batch.F2
  @app.photo.10
  Scenario: 앱이 종료되어도 대기 사진은 같은 계정에서 복구된다
    Given 오프라인에서 고른 사진이 기기에 대기 중이다
    When 앱을 종료하고 다시 연다
    Then 다른 계정에서는 대기 사진이 보이지 않고 전송되지 않는다
    And 고른 계정으로 다시 열고 연결하면 각 사진이 원래 날짜에 한 번씩 붙는다

  # canon: {"schema":1,"at":"2026-12-08T19:18:46Z","actor":{"agent_id":"uppy-migrate","role":"implementer","session_id":"uppy-migrate"}}
  @subject:record
  @case:failure
  @flow:photo-upload-batch.F1
  @app.photo.11
  Scenario: 사진을 고른 직후 다른 날로 가도 모두 처음 고른 날에 붙는다
    Given 한 날에서 사진 네 장을 골랐다
    When 사진이 다 줄어들기 전에 다른 날로 간다
    Then 네 장 모두 처음 고른 날에 한 번씩 붙는다
    And 이동한 날에는 붙지 않는다

  # canon: {"schema":1,"at":"2026-12-09T14:47:07Z","actor":{"agent_id":"uppy-migrate","role":"implementer","session_id":"uppy-migrate"}}
  @subject:record
  @case:failure
  @flow:photo-upload-batch.F1
  @app.photo.12
  Scenario: 날짜를 떠난 뒤 읽을 수 없는 사진은 안내하고 나머지는 고른 날에 붙인다
    Given 한 날에서 열 수 없는 사진과 열 수 있는 사진을 함께 골랐다
    When 줄이기가 끝나기 전에 다른 날로 간다
    Then 사진을 올리지 못했다는 안내를 지금 보고 있는 화면에서 확인한다
    And 열 수 있는 사진만 처음 고른 날에 붙는다
