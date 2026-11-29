Feature: app plan
  # canon: {"schema":1,"at":"2026-11-28T11:25:43Z","actor":{"agent_id":"PlanPageUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-28T11:25:43Z","actor":{"agent_id":"PlanPageUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:plan-place.F1
  @app.plan.01
  Scenario: 장소를 적고 저장하면 블록의 시간 옆에 보이고 지도 열기가 그 글로 찾으며 비우면 지도 열기가 없다
    Given 오후 7:30 – 9:30 일정의 화면이다
    When 장소에 합정 책방을 적고 저장한다
    Then 하루 보기의 블록에 합정 책방이 보이고 지도 열기는 그 글로 찾으며 장소를 비우면 지도 열기가 없다

  # canon: {"schema":1,"at":"2026-11-28T11:26:00Z","actor":{"agent_id":"PlanPageUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:plan-place.F3
  @app.plan.02
  Scenario: 야외를 켜고 지역을 제주시로 골라 저장한 뒤 다시 열면 둘 다 그대로다
    Given 장소가 적힌 일정의 화면이다
    When 야외를 켜고 지역을 제주시로 골라 저장하고 다시 연다
    Then 야외는 켜져 있고 지역은 제주시다

  # canon: {"schema":1,"at":"2026-11-28T11:27:00Z","actor":{"agent_id":"PlanPageUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:plan-todos.F2
  @app.plan.03
  Scenario: 딸린 할 일 둘을 날짜 없이 적고 하나를 체크하면 1/2가 되고 일정의 동그라미는 그대로다
    Given 일정의 화면이다
    When 할 일 둘을 적고 하나를 체크한다
    Then 묶음의 머리가 1/2이고 일정은 안함 그대로다

  # canon: {"schema":1,"at":"2026-11-28T11:28:00Z","actor":{"agent_id":"PlanPageUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:actual-time.F3
  @app.plan.04
  Scenario: 함인 일정의 끝을 5분 뒤로 두 번 옮겨 저장하면 실제 시간과 계획 시간이 나란히 보이고 끝이 시작보다 앞서면 저장이 눌리지 않는다
    Given 오후 7:30 – 9:30에 함인 일정의 하루 보기다
    When 블록을 눌러 일정 화면을 열고 끝 줄에서 끝을 5분 뒤로 두 번 옮겨 저장한다
    Then 블록에 오후 7:30 – 9:40과 계획 오후 7:30 – 9:30이 보인다

  # canon: {"schema":1,"at":"2026-11-28T11:29:00Z","actor":{"agent_id":"PlanPageUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:place-on-date.F7
  @app.plan.05
  Scenario: 600px부터 오른쪽 단의 놓지 않은 할 일을 눌러 들고 시간 축의 빈 자리를 누르면 그 자리에 한 시간으로 놓인다
    Given 802px 창이고 놓지 않은 할 일이 있다
    When 줄을 누르고 오후 2시 자리를 누른다
    Then 그 할 일이 오후 2:00 – 3:00 블록으로 놓이고 목록에서 빠진다

  # canon: {"schema":1,"at":"2026-11-28T11:30:00Z","actor":{"agent_id":"PlanPageUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:actual-time.F2
  @app.plan.06
  Scenario: 끌기는 15분 단위로 붙고 15분보다 짧아지지 않으며 함인 블록은 실제 시간 자리에 계획 자리를 점선으로 남긴다
    Given 블록의 시간과 끌린 거리가 있다
    When 끝이나 시작이나 몸통을 끈 자리를 센다
    Then 15분 단위로 붙고 길이는 15분 아래로 줄지 않으며 실제 시간이 계획과 다른 함의 블록은 계획 자리를 갖는다

  # canon: {"schema":1,"at":"2026-11-28T11:31:00Z","actor":{"agent_id":"PlanPageUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:plan-todos.F1
  @app.plan.07
  Scenario: 한 일정에 할 일이 쉰 개이면 쉰한 번째는 적히지 않고 까닭이 한 줄로 보인다
    Given 할 일이 쉰 개 딸린 일정의 화면이다
    When 할 일 적는 줄에 글을 적고 Enter를 누른다
    Then 새 줄은 생기지 않고 쉰 개까지라는 한 줄이 보인다

  # canon: {"schema":1,"at":"2026-11-29T01:00:00Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:actual-time.F3
  @app.plan.08
  Scenario: 시간 맞추기를 닫았다가 그사이 함이 된 일정을 다시 열면 실제 시간을 고치는 시트다
    Given 안함인 일정의 화면에서 끝 줄로 시간 맞추기를 열었다 닫았다
    When 일정을 체크하고 시작 줄을 다시 누른다
    Then 시트의 머리가 실제 걸린 시간이고 저장은 실제 시간을 쓴다

  # canon: {"schema":1,"at":"2026-11-29T02:00:59Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:actual-time.F3
  @app.plan.10
  Scenario: 일정 화면의 시작·끝 줄을 누르면 시간 맞추기가 열린다: 안함이면 계획 시간을, 함이면 실제 시간을 고친다
    Given 오후 7:30 – 9:30의 안함인 일정 화면이다
    When 끝 줄을 눌러 5분 뒤로 두 번 옮겨 저장하고 일정을 체크한 뒤 시작 줄을 누른다
    Then 처음엔 계획한 시간 시트가 열려 끝이 9:40이 되고 체크한 뒤엔 실제 걸린 시간 시트가 열린다

  # canon: {"schema":1,"at":"2026-11-29T02:11:39Z","actor":{"agent_id":"PlaceScreenUI","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:actual-time.F2
  @app.plan.09
  Scenario: 길게 누른 손가락이 그대로 움직이면 블록이 골라지고 몸통이 끌려 15분 단위로 통째로 옮겨 간다
    Given 손가락이 선택되지 않은 블록 몸통을 누르고 있다
    When 300ms 동안 움직이지 않다가 한 시간만큼 아래로 움직이고 뗀다
    Then 블록이 골라지고 같은 손가락으로 통째로 한 시간 뒤로 옮겨 가며 뗄 때의 클릭은 막힌다
