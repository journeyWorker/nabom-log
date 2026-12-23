Feature: app review
  # canon: {"schema":1,"at":"2026-11-29T01:43:23Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-11-29T01:43:46Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:evening-review.F2
  @app.review.01
  Scenario: 스티커가 없는 날의 회고는 감정에서 시작한다
    Given 해낸 것이 없는 날의 회고를 연다
    When 처음 화면을 본다
    Then 감정 단계가 열려 있다

  # canon: {"schema":1,"at":"2026-11-29T01:43:59Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:evening-review.F2
  @app.review.02
  Scenario: 스티커가 붙은 날의 회고는 오늘 한 일에서 시작해 다음이 감정이다
    Given 오늘 해낸 계획이 있는 날의 회고를 연다
    When 오늘 한 일을 본다
    Then 스티커 줄이 보이고 다음이 감정이다

  # canon: {"schema":1,"at":"2026-11-29T01:44:09Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:evening-review.F3
  @app.review.03
  Scenario: 얼굴 줄에서 고르고 이 감정으로를 누르면 저장되고 한 줄 단계가 열린다
    Given 감정 단계의 얼굴 줄이 있다
    When 얼굴을 고르고 이 감정으로를 누른다
    Then 그 감정이 저장되고 한 줄 단계가 열린다

  # canon: {"schema":1,"at":"2026-11-29T01:44:18Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:evening-review.F1
  @app.review.04
  Scenario: 머리의 뒤로는 앞 단계이고 첫 단계에서는 회고를 닫는다
    Given 한 줄 단계가 열려 있다
    When 머리의 뒤로를 두 번 누른다
    Then 감정 단계를 지나 회고가 닫힌다

  # canon: {"schema":1,"at":"2026-11-29T01:44:27Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:evening-review.F4
  @app.review.05
  Scenario: 한 줄을 비워도 넘어가 일기 다음에 한 장이 만들어진다
    Given 한 줄 단계에서 아무것도 적지 않았다
    When 다음을 두 번 누른다
    Then 한 장이 열리고 오늘도 한 장 남겼어요가 보인다

  # canon: {"schema":1,"at":"2026-11-29T01:44:35Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:happy
  @flow:evening-review.F6
  @app.review.06
  Scenario: 남긴 날은 한 장에서 시작하고 얼굴을 누르면 감정 단계로 가 감정 빼기가 된다
    Given 감정과 한 줄을 남긴 오늘의 회고를 연다
    When 한 장의 얼굴을 누르고 감정 빼기를 누른다
    Then 감정 단계가 열렸다가 그날의 감정이 없어진다

  # canon: {"schema":1,"at":"2026-11-29T01:44:43Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:evening-review.F4
  @app.review.07
  Scenario: 한 줄은 100자까지이고 글자 수는 한도의 90%를 넘을 때만 보인다
    Given 회고의 한 줄 단계가 열려 있다
    When 100자를 넘게 적는다
    Then 100자에서 멈추고 글자 수는 90자를 넘을 때부터만 보인다

  # canon: {"schema":1,"at":"2026-11-29T04:24:14Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:evening-review.F1
  @app.review.08
  Scenario: 주소로 직접 연 회고는 읽는 동안 자리 표시를 바로 그리고 읽은 뒤 첫 단계가 나온다
    Given 해낸 계획이 있는 날의 회고 주소를 기기에 아무것도 없이 직접 연다
    When 읽기가 답하기를 기다린다
    Then 먼저 불러오는 중 자리 표시가 보이고 그 뒤 오늘 한 일 단계와 다음 버튼이 나온다

  # canon: {"schema":1,"at":"2026-11-29T04:24:18Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:evening-review.F6
  @app.review.09
  Scenario: 감정을 남긴 날을 주소로 직접 열면 자리 표시 뒤에 한 장이 나온다
    Given 감정을 남긴 날의 회고 주소를 기기에 아무것도 없이 직접 연다
    When 읽기가 답하기를 기다린다
    Then 먼저 자리 표시가 보이고 한 장이 한 줄과 함께 나온다

  # canon: {"schema":1,"at":"2026-11-29T04:33:52Z","actor":{"agent_id":"DayDoorsUI","role":"implementer"}}
  @subject:app
  @case:failure
  @flow:evening-review.F6
  @app.review.10
  Scenario: 복원된 옛 감정이 있어도 서버가 답하기 전에는 첫 단계를 정하지 않고 답한 대로 시작한다
    Given 기기가 감정을 남긴 날을 옛 읽기로 들고 있고 서버에서는 그 감정이 없다
    When 회고 주소를 다시 열고 서버가 느리게 답한다
    Then 한 장은 한 번도 보이지 않고 감정 단계로 시작한다

  # canon: {"schema":1,"at":"2026-12-02T10:42:24Z","actor":{"agent_id":"Fix027","role":"implementer","session_id":"review-027"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F1
  @app.review.11
  Scenario: 회고는 어느 단계에서나 Esc로 ×처럼 닫히고 초점은 연 돌아보기 단추로 돌아간다
    Given 하루 화면의 돌아보기 단추로 회고를 열어 한 줄 단계에 있다
    When Esc를 누른다
    Then 회고가 ×를 누른 것처럼 닫혀 그 날의 하루 화면이고 초점이 돌아보기 단추에 있다

  # canon: {"schema":1,"at":"2026-12-02T10:42:31Z","actor":{"agent_id":"Fix027","role":"implementer","session_id":"review-027"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:evening-review.F1
  @app.review.12
  Scenario: 폰에서 회고의 머리는 어느 단계에서나 날짜와 단계 이름과 번호가 한 줄이고 번호만 다음 줄로 떨어지지 않는다
    Given 384×854와 390×844 창에서 지난해 12월 31일의 회고를 연다
    When 감정, 한 줄, 사진 & 일기, 한 장 단계를 차례로 지나며 머리를 잰다
    Then 머리는 12/31 · 단계 이름 · 번호가 늘 한 줄이고 읽는 이에게는 요일까지 든 날짜를 말한다

  # canon: {"schema":1,"at":"2026-12-02T16:35:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r2"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F1
  @app.review.13
  Scenario: 실제 브라우저에서 회고를 Esc나 닫기로 닫으면 초점이 연 돌아보기 단추에 있다
    Given 1440×900 창의 하루 화면에서 돌아보기 단추에 초점을 두고 Enter로 회고를 연다
    When Esc를 누르거나 한 장의 닫기 또는 머리의 ×를 누른다
    Then 하루 화면이고 초점이 돌아보기 단추에 있다

  # canon: {"schema":1,"at":"2026-12-02T16:35:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r2"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F3
  @app.review.14
  Scenario: 감정 단계에서 감정 관리에 다녀오면 감정 단계다
    Given 1440×900 창에서 회고의 감정 단계에 있다
    When 격자 끝의 감정 관리를 누르고 감정 관리의 뒤로를 누른다
    Then 회고가 떠나기 전과 같은 감정 단계와 같은 머리로 열린다

  # canon: {"schema":1,"at":"2026-12-03T09:00:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r3"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F3
  @app.review.15
  Scenario: 주소로 바로 연 돌아보기를 닫아도 초점은 그날의 돌아보기 단추에 있다
    Given 1440×900 창에서 오늘의 돌아보기를 주소로 바로 연다
    When Esc로 닫는다
    Then 그날 하루 화면이고 초점이 돌아보기 단추에 있다

  # canon: {"schema":1,"at":"2026-12-03T09:00:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r3"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:evening-review.F3
  @app.review.16
  Scenario: 동작 줄이기에서 다른 감정을 고르면 큰 얼굴이 제자리에서 페이드한다
    Given 동작 줄이기를 켠 390×844 창에서 돌아보기의 감정 단계다
    When 다른 감정을 누른다
    Then 옛 얼굴이 옅어지는 동안 같은 자리에 새 얼굴이 또렷해지고 두 얼굴은 이동하거나 커지지 않는다

  # canon: {"schema":1,"at":"2026-12-03T12:00:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"review-followups"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F3
  @app.review.17
  Scenario: 주소로 연 돌아보기를 닫으며 넘긴 초점은 한 번만이다
    Given 1440×900 창에서 주소로 연 돌아보기를 Esc로 닫아 초점이 그날의 돌아보기 단추에 있다
    When 초점을 놓고 다른 탭에 갔다가 뒤로 돌아오고 그 화면을 새로 고친다
    Then 어느 때도 초점이 돌아보기 단추로 끌려가지 않는다

  # canon: {"schema":1,"at":"2026-12-03T14:10:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"review-followups"}}
  @subject:app
  @lane:behavior
  @case:edge
  @flow:evening-review.F3
  @app.review.18
  Scenario: 감정 단계가 열린 동안 동작 줄이기를 켜면 그 뒤의 큰 얼굴은 제자리에서 페이드한다
    Given 390×844 창에서 돌아보기의 감정 단계가 열려 있다
    When 동작 줄이기를 켜고 다른 감정을 누른다
    Then 옛 얼굴이 옅어지는 동안 같은 자리에 새 얼굴이 또렷해지고 두 얼굴은 이동하거나 커지지 않는다

  # canon: {"schema":1,"at":"2026-12-05T03:49:38Z","actor":{"agent_id":"P3fix047","role":"implementer","session_id":"p3-047"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F1
  @app.review.19
  Scenario: 새로 고쳐도 보던 단계와 적던 글이 남고 앞 단계로 돌아갈 수 있다
    Given 스티커와 감정이 있는 날의 돌아보기에서 한 줄 단계(3/5)에 글을 쓰고 있다
    When 폴드를 펼친 크기로 바꾸고 열려 있던 페이지를 새로 고친다
    Then 적던 글과 한 줄 단계(3/5)가 그대로이고 화면의 뒤로가기로 감정과 오늘 한 일에 차례로 돌아간다

  # canon: {"schema":1,"at":"2026-12-06T08:26:03Z","actor":{"agent_id":"ReviewBack","role":"implementer","session_id":"review-back"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:evening-review.F1
  @app.review.20
  Scenario: 남긴 돌아보기는 기기의 뒤로가기로 앞 단계에 차례로 돌아간다
    Given 스티커와 감정이 있는 날의 돌아보기를 열어 한 장을 보고 있다
    When 브라우저나 기기의 뒤로가기를 한 번씩 누른다
    Then 사진 & 일기, 한 줄, 감정, 오늘 한 일 순으로 돌아가고, 오늘 한 일에서 뒤로가면 닫힌다

  # canon: {"schema":1,"at":"2026-12-06T08:26:08Z","actor":{"agent_id":"ReviewBack","role":"implementer","session_id":"review-back"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F6
  @app.review.21
  Scenario: 남긴 돌아보기에서 잘못 넘어가도 돌아가 고칠 수 있다
    Given 사진, 일기, 한 줄, 감정을 남긴 돌아보기를 다시 열었다
    When 한 장에서 앞 단계로 돌아가 사진을 떼고 일기, 한 줄, 감정을 고친 뒤 다시 한 장까지 간다
    Then 고친 내용이 한 장에 보이고 그날 기록에도 남는다

  # canon: {"schema":1,"at":"2026-12-06T08:26:10Z","actor":{"agent_id":"ReviewBack","role":"implementer","session_id":"review-back"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F5
  @app.review.22
  Scenario: 사진을 줄이지 못했을 때 다시 해볼 수 있다
    Given 사진 & 일기에서 고른 사진을 줄이는 중 오류가 났다
    When 다시 해보기를 누른다
    Then 같은 사진을 다시 줄여 사진 칸에 붙일 수 있다

  # canon: {"schema":1,"at":"2026-12-22T23:05:17Z","actor":{"agent_id":"ReviewClose","role":"implementer"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F1
  @app.review.23
  Scenario: 닫기를 두 번 누르거나 닫으면서 뒤로가기를 눌러도 연 화면에서 멈춘다
    Given 성장과 캘린더를 지나 온 하루 화면에서 돌아보기를 열어 감정 단계에 있다
    When Esc나 ×를 두 번 누르거나 ×와 기기의 뒤로가기를 함께 누른다
    Then 돌아보기를 연 하루 화면에서 멈추고 그 앞의 캘린더나 성장으로 가지 않는다

  # canon: {"schema":1,"at":"2026-12-22T23:48:35Z","actor":{"agent_id":"FaceFade","role":"implementer","session_id":"mood-face-fade"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F3
  @app.review.24
  Scenario: 보통 화면에서 다른 감정을 고르면 새 얼굴이 그려질 때까지 앞 얼굴이 남는다
    Given 움직임 줄이기를 켜지 않은 돌아보기의 감정 단계에 큰 얼굴이 서 있다
    When 다른 감정을 골랐는데 새 얼굴의 그림이 늦게 준비된다
    Then 새 얼굴이 그려질 때까지 앞 얼굴이 그대로 있고 칸이 비지 않는다

  # canon: {"schema":1,"at":"2026-12-23T01:21:14Z","actor":{"agent_id":"FaceFade","role":"implementer","session_id":"mood-face-follow"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F3
  @app.review.25
  Scenario: 폰이 바빠 새 얼굴이 늦게 나타나도 큰 칸이 비지 않는다
    Given 390×844 창에서 돌아보기의 감정 단계에 큰 얼굴이 서 있고, 새 얼굴의 등장 애니메이션이 늦게 시작한다
    When 다른 감정을 누른다
    Then 새 얼굴이 보이기 시작할 때까지 앞 얼굴이 그대로 있고 큰 칸이 비지 않는다

  # canon: {"schema":1,"at":"2026-12-23T01:21:18Z","actor":{"agent_id":"FaceFade","role":"implementer","session_id":"mood-face-follow"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F3
  @app.review.26
  Scenario: 긴 감정 이름은 있던 자리에서 그대로 옅어진다
    Given 돌아보기의 감정 단계에서 긴 이름의 감정이 골라져 있다
    When 이름이 더 짧은 감정을 누른다
    Then 옅어지는 긴 이름은 누르기 전 자리와 줄 수 그대로 남는다

  # canon: {"schema":1,"at":"2026-12-23T01:21:21Z","actor":{"agent_id":"FaceFade","role":"implementer","session_id":"mood-face-follow"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F3
  @app.review.27
  Scenario: 새 얼굴을 기다리는 동안 동작 줄이기를 켜도 얼굴은 제 크기다
    Given 390×844 창에서 다른 감정을 누른 뒤 새 얼굴의 그림을 기다리는 중이다
    When 기기의 동작 줄이기를 켜고 그 그림이 준비된다
    Then 새 얼굴은 큰 칸 안에 줄어들지 않은 제 크기로 선다

  # canon: {"schema":1,"at":"2026-12-23T04:24:14Z","actor":{"agent_id":"SecondPress","role":"implementer","session_id":"second-press"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F1
  @app.review.28
  Scenario: × 를 빠르게 두 번 눌러도 돌아보기를 연 하루에서 멈춘다
    Given 12/22 하루에서 돌아보기를 열어 머리에 ×가 있다
    When ×를 손가락으로 0.12초 간격으로 두 번 눌러 둘째 누름이 하루 화면의 `다음 주` 자리에 닿는다
    Then 하루 12/22에 머물고 다음 주가 열리지 않는다

  # canon: {"schema":1,"at":"2026-12-23T04:24:42Z","actor":{"agent_id":"SecondPress","role":"implementer","session_id":"second-press"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:evening-review.F1
  @app.review.29
  Scenario: 주 넘기기를 빠르게 여러 번 누르면 누른 만큼 넘어간다
    Given 돌아보기를 닫고 하루 화면에 있다
    When `다음 주`를 손가락으로 0.12초 간격으로 세 번 누르고, 이어 앞 주가 그려지기 전에 세 번 더 누른다
    Then 누를 때마다 한 주씩 넘어가 여섯 주 뒤가 열린다

  # canon: {"schema":1,"at":"2026-12-23T04:25:02Z","actor":{"agent_id":"SecondPress","role":"implementer","session_id":"second-press"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:evening-review.F1
  @app.review.30
  Scenario: 동그라미를 빠르게 이어 누르면 누를 때마다 바뀐다
    Given 하루에 아직 안 한 계획이 있다
    When 그 계획의 동그라미를 손가락으로 0.12초 간격으로 두 번 누른다
    Then 함으로 바뀌었다가 안 함으로 돌아온다

  # canon: {"schema":1,"at":"2026-12-23T04:25:13Z","actor":{"agent_id":"SecondPress","role":"implementer","session_id":"second-press"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:evening-review.F3
  @app.review.31
  Scenario: 같은 감정을 빠르게 이어 눌러도 두 번 다 눌린다
    Given 돌아보기의 감정 단계를 열었다
    When 고르지 않은 감정 하나를 손가락으로 0.12초 간격으로 두 번 누른다
    Then 두 누름이 모두 그 감정에 닿고 그 감정이 골라져 있다

  # canon: {"schema":1,"at":"2026-12-23T04:25:20Z","actor":{"agent_id":"SecondPress","role":"implementer","session_id":"second-press"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F1
  @app.review.32
  Scenario: 닫은 바로 뒤의 키보드와 낭독기 누름은 그대로 눌린다
    Given 돌아보기의 ×를 손가락으로 눌러 하루로 돌아왔다
    When 0.12초 뒤 ×가 있던 자리의 `다음 주`를 키보드의 Enter나 낭독기가 보내는 누름으로 누른다
    Then 거르지 않고 다음 주가 열린다

  # canon: {"schema":1,"at":"2026-12-23T04:25:25Z","actor":{"agent_id":"SecondPress","role":"implementer","session_id":"second-press"}}
  @subject:app
  @lane:behavior
  @case:happy
  @flow:evening-review.F1
  @app.review.33
  Scenario: 닫은 바로 뒤에 새 화면의 다른 자리를 누르면 바로 눌린다
    Given 돌아보기를 열어 머리에 ×가 있다
    When ×를 손가락으로 누르고 0.12초 뒤 새 화면의 다른 자리에 있는 날짜를 누른다
    Then 전환 중에도 바로 눌려 그 날짜가 열린다

  # canon: {"schema":1,"at":"2026-12-23T05:18:00Z","actor":{"agent_id":"SecondPress","role":"implementer","session_id":"second-press"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F3
  @app.review.34
  Scenario: 감정 고치기의 ← 를 빠르게 두 번 눌러도 감정 관리에 머문다
    Given 감정 관리에서 감정 하나의 고치기를 열었다
    When 머리의 ← 를 손가락으로 0.12초 간격으로 두 번 눌러 둘째 누름이 감정 관리의 ← 자리에 닿는다
    Then 방문 기록을 새로 쓰지 않은 채 감정 관리에 머문다

  # canon: {"schema":1,"at":"2026-12-23T06:02:00Z","actor":{"agent_id":"SecondPress","role":"implementer","session_id":"second-press"}}
  @subject:app
  @lane:behavior
  @case:failure
  @flow:evening-review.F1
  @app.review.35
  Scenario: 달 넘기기를 빠르게 여러 번 누르면 누른 만큼 넘어간다
    Given 캘린더, 성장, 사진첩 가운데 한 화면이 이번 달을 보이고 있다
    When 옮긴 달이 그려지기 전에 ‹ 를 두 번 누른다
    Then 두 달 전이 열린다
