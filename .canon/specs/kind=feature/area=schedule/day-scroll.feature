Feature: schedule day-scroll
  # canon: {"schema":1,"at":"2026-12-22T22:59:22Z","actor":{"agent_id":"DayContent","role":"implementer"}}

  # canon: {"schema":1,"at":"2026-12-22T22:59:22Z","actor":{"agent_id":"DayContent","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-one-scroll.F5
  @schedule.day-scroll.11
  Scenario: 오늘의 날짜 줄은 해낸 수 옆에 지금 하는 일정을, 없으면 다음 일정을 말하고, 끝내거나 미룬 일정은 빠지며 남은 것이 없으면 해낸 수 줄이 전과 같다
    Given 오늘 14시 20분에 해낸 일정, 지금 하는 일정, 그보다 늦게 시작하는 미룬 일정, 뒤의 일정, 보너스 스티커가 있다
    When 폭 600px 미만에서 하루를 열고 지금 일정과 다음 일정을 차례로 해낸다
    Then 날짜 줄은 지금 일정, 다음 일정의 순서로 말하고 그동안 미룸과 보너스 스티커는 낭독에만 남으며, 남은 것이 없으면 그 줄이 사라지고 해낸 수 줄이 다시 다 적힌다

  # canon: {"schema":1,"at":"2026-12-22T22:59:28Z","actor":{"agent_id":"DayContent","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F5
  @schedule.day-scroll.12
  Scenario: 긴 제목은 지금 줄의 끝에서 줄고 해낸 수와 공휴일 이름은 잘리지 않으며 줄 높이가 그대로이고 오늘이 아닌 날에는 줄이 없다
    Given 공휴일인 오늘에 제목이 긴 일정이 지금 하는 시간이다
    When 360px 화면에서 날짜 줄을 읽고, 줄의 폭이 해낸 수와 공휴일 이름보다 좁아지게 하고, 다른 날을 연다
    Then 제목만 줄 끝에서 줄고 해낸 수는 온전하며 줄 높이는 20px이고, 좁은 줄에서는 공휴일 이름이 먼저 줄며, 다른 날에는 지금 줄이 없다

  # canon: {"schema":1,"at":"2026-12-22T22:59:31Z","actor":{"agent_id":"DayContent","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-one-scroll.F5
  @schedule.day-scroll.26
  Scenario: 하루 시작 전의 새벽 일정은 그날의 끝이라 저녁 일정보다 뒤의 다음이고, 겹치면 늦게 시작한 일정이 지금이다
    Given 하루 시작이 오전 6시인 날에 저녁 일정과 새벽 1시 30분 일정이 있고, 시간이 겹치는 두 일정이 있다
    When 저녁 전, 저녁 뒤, 새벽에 지금 일을 고르고, 겹친 시간에 고른다
    Then 저녁 전에는 저녁 일정이, 저녁 뒤에는 새벽 일정이 다음이고 새벽에는 그 일정이 지금이며, 겹친 시간에는 늦게 시작한 일정이 지금이다

  # canon: {"schema":1,"at":"2026-12-22T22:59:36Z","actor":{"agent_id":"DayContent","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-one-scroll.F6
  @schedule.day-scroll.13
  Scenario: 사진 줄의 썸네일을 누르면 그 사진의 크게 보기가 떼기와 사진 추가와 함께 열리고, 사진을 고르면 새 첫 사진이 보이게 줄이 가로로 한 번 옮는다
    Given 사진이 있는 오늘을 폭 600px 미만에서 열었다
    When 썸네일을 눌러 크게 보기에서 떼고, 사진을 새로 고른다
    Then 누른 사진이 떼기와 사진 추가와 함께 열리고 뗀 사진은 줄에서 빠지며, 고른 뒤에는 새 사진이 보이게 줄이 가로로 옮아 있다

  # canon: {"schema":1,"at":"2026-12-22T22:59:40Z","actor":{"agent_id":"DayContent","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F6
  @schedule.day-scroll.14
  Scenario: 사진이 0장, 2장, 10장이거나 늦게 읽히거나 그림을 못 읽어도 사진 줄의 높이와 아래 자리는 그대로이고 360px과 384px에서 썸네일 2장이 온전하며 앞날에는 줄이 없다
    Given 사진이 0장, 2장, 10장인 오늘, 그림 파일이 없는 사진이 있는 오늘, 읽기가 1.5초 늦는 오늘, 앞날이 있다
    When 360px과 384px 화면에서 각각 연다
    Then 사진 줄의 높이는 모두 같고 썸네일은 44px이며 처음 2장이 흐림 밖에 온전히 있고, 늦게 읽혀도 줄의 자리와 높이가 그대로이며, 앞날에는 줄이 없다

  # canon: {"schema":1,"at":"2026-12-22T22:59:45Z","actor":{"agent_id":"DayContent","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-one-scroll.F7
  @schedule.day-scroll.15
  Scenario: 목록에서 시각이 있는 일정은 시각 뒤에 장소를 적고 화면 낭독기도 함께 읽는다
    Given 장소가 있는 시각 일정, 장소가 없는 시각 일정, 장소가 있는 시각 없는 일이 있다
    When 폭 600px 미만의 목록을 읽는다
    Then 장소가 있는 시각 일정만 시각 뒤에 장소가 적히고 낭독기도 같은 글을 읽는다

  # canon: {"schema":1,"at":"2026-12-22T22:59:50Z","actor":{"agent_id":"DayContent","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F7
  @schedule.day-scroll.16
  Scenario: 긴 장소는 둘째 줄로 넘어가지 않고, 아래 끝의 흐림은 끝의 줄과 끝에 놓기 자리를 가리지 않는다
    Given 장소가 긴 저녁 일정이 있다
    When 360px 화면의 목록을 읽고 끝까지 내린다
    Then 시각 줄은 한 줄이고 끝에서 잘리며, 아래 끝의 흐림은 끝의 줄과 끝에 놓기 자리를 가리지 않는다

  # canon: {"schema":1,"at":"2026-12-22T23:57:31Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-one-scroll.F1
  @schedule.day-scroll.01
  Scenario: 384×778 폰에서 목록과 시간표 모두 주 띠부터 설치 배너까지 앱 바 아래가 한 번에 스크롤되고 앱 바와 탭 막대만 남는다
    Given 일정이 많은 오늘과 늦지 않게 뜨는 설치 배너가 있고, 384×778 화면에 하루가 목록이나 시간표로 열려 있다
    When 맨 위에서 끝까지 민다
    Then 주 띠, 날짜 줄, 사진 줄, 본문이 함께 올라가고 설치 배너가 본문 끝에 있으며, 앱 바와 탭 막대는 제자리에 있고 시간표의 끝 시각도 접힌 줄 아래까지 올라온다

  # canon: {"schema":1,"at":"2026-12-22T23:57:38Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F1
  @schedule.day-scroll.02
  Scenario: 키보드가 올라와 373px만 남아도 앱 바와 주 띠와 사진 줄은 접히지 않고 적는 줄이 온전히 보이며, 끝의 줄을 위 끝으로 끌면 머리가 다시 들어와 놓은 자리에 선다
    Given 384×778 화면에 긴 오늘의 목록이 열려 있고 끝의 적는 줄에 포커스가 있다
    When 키보드가 올라와 373px만 남았다가 내려가고, 끝의 줄을 손잡이로 잡아 위 끝에 머문다
    Then 키보드가 있는 동안에도 앱 바, 주 띠, 사진 줄의 높이가 그대로이고 적는 줄은 키보드 위에 온전히 보이며, 위 끝에서는 머리가 다시 내려오고 줄은 놓은 자리에 선다

  # canon: {"schema":1,"at":"2026-12-22T23:57:42Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F1
  @schedule.day-scroll.23
  Scenario: 키보드를 연 채 일정을 이어서 더해도 방금 더한 줄과 적는 줄이 함께 키보드 위에 보인다
    Given 384px 화면에서 하루의 끝까지 내려 적는 줄에 포커스가 있고 키보드가 올라와 373px, 437px, 495px이 남아 있다
    When 제목을 적고 Enter를 누르기를 세 번 잇는다
    Then 누를 때마다 방금 더한 줄과 적는 줄이 함께 앱 바 아래, 키보드 위에 온전히 보인다

  # canon: {"schema":1,"at":"2026-12-22T23:57:45Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-one-scroll.F2
  @schedule.day-scroll.03
  Scenario: 날짜 줄이 다 지나가면 앱 바 제목이 주와 날짜와 요일이 되고, 누르면 주 띠가 있는 맨 위로 돌아가며, 움직임 줄이기에서는 바로 간다
    Given 384×778 화면에 긴 오늘의 목록이 열려 있고 앱 바 제목은 주의 이름이다
    When 날짜 줄이 다 지나갈 때까지 내린 뒤 앱 바 제목을 누르고, 움직임 줄이기를 켠 기기에서 한 번 더 한다
    Then 아주 천천히 되돌려도 날짜 줄이 조금이라도 보이면 제목은 주의 이름이고 다 지나가면 주와 날짜와 요일이며, 누르면 주 띠가 앱 바 아래에 있는 맨 위로 가고, 움직임 줄이기에서는 미끄러지지 않고 바로 간다

  # canon: {"schema":1,"at":"2026-12-22T23:57:49Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F2
  @schedule.day-scroll.04
  Scenario: 360px에서 오늘 단추가 함께 있어도 지나간 제목은 잘리지 않은 한 줄이고 앱 바 높이가 그대로다
    Given 360px과 384px 화면에 Android 글꼴로 오늘이 아닌 날의 목록이 열려 있어 앱 바에 오늘 단추가 있다
    When 날짜 줄이 다 지나갈 때까지 내린다
    Then 바뀐 제목은 잘리지 않은 한 줄이고 오늘 단추와 겹치지 않으며 앱 바의 높이는 그대로다

  # canon: {"schema":1,"at":"2026-12-22T23:57:52Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-one-scroll.F3
  @schedule.day-scroll.05
  Scenario: 주 띠, 주 넘기기, 오늘, 다음 날 보기, 달력, 다시 연 앱으로 새로 연 하루는 목록이면 맨 위, 시각 일정이 있는 시간표면 축 자리, 없으면 맨 위다
    Given 시각 일정이 있는 오늘과 내일, 시각 일정이 없는 모레가 있고 지금은 오늘 14시 20분이다
    When 주 띠, 주 넘기기, 오늘, 다음 날 보기, 달력의 날짜로 하루를 열고 앱을 다시 연다
    Then 목록은 언제나 맨 위에서 시작하고, 시간표는 오늘이면 지금 한 시간 전, 다른 날이면 첫 일정 한 시간 전이 축 위의 줄 아래에 있으며, 시각 일정이 없는 날의 시간표는 맨 위에서 시작한다. 날을 바꿀 때 머리가 보이고 있었으면 머리는 그 자리에 있고 같은 시각이 접힌 한 줄 아래에 있다

  # canon: {"schema":1,"at":"2026-12-22T23:57:56Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-one-scroll.F3
  @schedule.day-scroll.06
  Scenario: 일정이나 돌아보기를 닫거나 다른 탭에서 돌아오면 접힌 줄을 펼쳤는지까지 떠난 자리 그대로다
    Given 오늘을 목록이나 시간표로 열어 내려 두었거나, 시간표를 눌러 묶음이 접혔거나, 보기를 눌러 펼쳤다
    When 일정을 열었다가 닫고, 돌아보기를 열었다가 닫고, 할 일 탭에 갔다가 하루로 돌아온다
    Then 스크롤 자리와 보이는 것의 자리가 떠날 때와 같고, 접힌 묶음은 접힌 채, 펼친 묶음은 펼친 채다

  # canon: {"schema":1,"at":"2026-12-22T23:57:59Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F3
  @schedule.day-scroll.07
  Scenario: 내려 둔 날을 떠났다가 주 띠로 다시 열면 앞서 보던 자리가 남지 않는다
    Given 오늘을 목록이나 시간표로 열어 한참 내려 두었다
    When 주 띠로 내일을 열어 내린 뒤 주 띠로 오늘을 다시 연다
    Then 내일도 오늘도 그 보기의 여는 자리에서 시작하고 앞서 내려 둔 자리는 쓰지 않는다

  # canon: {"schema":1,"at":"2026-12-22T23:58:02Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-one-scroll.F3
  @schedule.day-scroll.25
  Scenario: 켜진 하루 탭을 다시 누르면 다른 날에서는 오늘을 새로 열고 오늘에서는 맨 위로 간다
    Given 내일이 목록이나 시간표로 열려 내려져 있고 하루 탭이 켜져 있다
    When 하루 탭을 누르고, 열린 오늘을 내린 뒤 하루 탭을 한 번 더 누른다
    Then 처음에는 오늘이 여는 자리에서 새로 열리고, 다음에는 오늘의 맨 위로 간다. 주소가 그 날짜인 오늘에서도 맨 위로 가서 그대로 있고, 이미 맨 위인 접힌 시간표에서 눌러도 일정이나 다른 탭에서 돌아온 자리는 그대로다

  # canon: {"schema":1,"at":"2026-12-22T23:58:05Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-one-scroll.F4
  @schedule.day-scroll.08
  Scenario: 시각 일정이 있는 날에 시간표와 목록을 번갈아 눌러도 날짜 줄은 1px도 움직이지 않고, 시간표는 접힌 한 줄 아래에 지금 한 시간 전부터 보이며 보기를 누르면 그 자리에서 묶음이 펼쳐진다
    Given 시각 일정과 시각 없는 일이 있는 오늘 14시 20분에 384×778이나 859×898 화면에서 목록이 맨 위거나 조금 내려져 있다
    When 시간표를 누르고, 위아래로 밀어 보고, 보기를 누르고, 목록을 누른다
    Then 누를 때 날짜 줄은 어느 프레임에서도 움직이지 않고 묶음은 날짜 줄 아래의 한 줄로 접히며 그 아래에 지금 한 시간 전이 보이고, 위로 밀면 앞 시각이 나오며, 보기를 누르면 그 자리에서 묶음이 펼쳐진다

  # canon: {"schema":1,"at":"2026-12-22T23:58:08Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-one-scroll.F4
  @schedule.day-scroll.09
  Scenario: 시각 일정이 없는 날은 시간표를 눌러도 접지 않고 날짜 줄 제자리 아래에 펼친 묶음과 축이 있다
    Given 시각 일정이 하나도 없는 날이 목록으로 열려 있다
    When 시간표를 누른다
    Then 날짜 줄은 제자리에 있고 그 아래에 펼친 묶음이, 그 아래에 시간 축이 있으며 접힌 줄은 없다

  # canon: {"schema":1,"at":"2026-12-22T23:58:11Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F4
  @schedule.day-scroll.10
  Scenario: 읽는 중에 시간표를 눌러도 머리는 그 자리에 보이고, 늦게 온 읽기는 보던 시각을 옮기지 않는다
    Given 그날의 읽기가 1.5초 늦는 기기가 있다
    When 읽는 중에 시간표를 누르고, 다른 때에는 시간표를 내려 둔 채 늦은 읽기를 받는다
    Then 읽는 동안에도 날짜 줄이 보이고 읽기가 온 뒤에도 그 자리이며, 내려 둔 시간표에서는 위의 묶음이 커져도 보던 시각이 그 자리다

  # canon: {"schema":1,"at":"2026-12-22T23:58:15Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:happy
  @flow:day-one-scroll.F8
  @schedule.day-scroll.17
  Scenario: 859px과 1280px에서 앱 바와 주 띠는 고정이고 설치 배너는 본문 끝이며, 날짜 줄이나 사진 줄에 놓은 줄은 제자리로 가고, 할 일을 손에 들거나 끌어 오면 접힌 묶음이 펼쳐진다
    Given 859×898과 1280×800 화면에 오늘이 열려 있고 옆 칸에 언젠가 할 일이 있다
    When 본문을 끝까지 내리고, 언젠가 줄을 날짜 줄과 사진 줄에 놓아 보고, 묶음이 접힌 시간표에서 할 일을 손에 들거나 끌어 온다
    Then 앱 바와 주 띠와 제목은 그대로이고 설치 배너가 본문 끝에 있으며, 날짜 줄과 사진 줄에 놓은 줄은 제자리로 돌아가고, 접힌 묶음은 펼쳐져 시간 없이 놓은 할 일이 그 끝에 선다

  # canon: {"schema":1,"at":"2026-12-22T23:58:20Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:edge
  @flow:day-one-scroll.F8
  @schedule.day-scroll.18
  Scenario: 617px의 하루는 지금처럼 설치 배너와 주 띠와 날짜 줄이 고정이고 목록만 스크롤된다
    Given 617×960 화면에 설치 배너가 있는 오늘이 목록으로 열려 있다
    When 목록을 내리고 시간표를 누른다
    Then 설치 배너, 주 띠, 날짜 줄은 움직이지 않고 목록만 스크롤되며, 시간표는 접지 않고 묶음을 지난 축 자리에서 열리고, 지금 줄과 썸네일과 아래 끝의 흐림은 없다. 밤 10시에 연 시간표는 지금 한 시간 전이 띠 줄 아래에 있고 끝까지 내리면 다음 날 보기가 화면 맨 아래에서 끝난다

  # canon: {"schema":1,"at":"2026-12-22T23:58:24Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F8
  @schedule.day-scroll.19
  Scenario: 폰과 859px과 617px을 넘나들며 접고 펴도 열린 일정과 적던 글이 남고 보이던 첫 항목이 그대로 첫 항목이다
    Given 폰 폭에서 목록이나 시간표를 내려 두었거나 묶음이 접혔거나, 859px에서 일정을 열어 글을 적던 중이다
    When 창의 폭을 859px, 617px, 384px로 바꾼다
    Then 보이던 첫 항목이나 시각이 그대로 처음에 있고 맨 위였으면 맨 위이며, 열린 일정과 적던 글과 적는 줄의 글이 남는다

  # canon: {"schema":1,"at":"2026-12-22T23:58:27Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F9
  @schedule.day-scroll.20
  Scenario: 읽기가 1.5초 늦어도 처음 보인 것은 그 뒤로 움직이지 않는다
    Given 모든 읽기가 1.5초 늦는 기기가 있다
    When 앱을 목록으로 열고, 목록과 시간표에서 주 띠의 다른 날을 누른다
    Then 저마다 처음 보인 자리에서 움직이지 않고, 시간표로 연 날도 주 띠와 날짜 줄은 제자리에 있으며 시각과 접힌 한 줄은 그 아래에 한 번에 그려진다

  # canon: {"schema":1,"at":"2026-12-22T23:58:31Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F9
  @schedule.day-scroll.21
  Scenario: 연결이 없고 그날의 읽기가 기기에 없으면 주 띠와 날짜 줄 아래에 오류 한 줄과 다시 불러오기가 있다
    Given 오늘을 본 기기의 연결이 끊겼고 내일의 읽기는 기기에 없다
    When 주 띠에서 내일을 누른다
    Then 주 띠와 날짜 줄 아래에 읽지 못했다는 한 줄과 다시 불러오기가 있고 시간 축은 없다

  # canon: {"schema":1,"at":"2026-12-22T23:58:34Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F9
  @schedule.day-scroll.22
  Scenario: 설치할 수 있다는 것을 늦게 알면 이번 하루에는 배너가 들어오지 않고 다음에 하루를 열 때 끝에 있다
    Given 하루가 이미 열린 뒤에야 브라우저가 앱을 설치할 수 있다고 알린다
    When 그대로 두고, 보기를 바꾸고, 다른 날을 누른 뒤, 다른 탭에 갔다가 하루를 다시 연다
    Then 열려 있던 하루에는 배너가 들어오지 않아 아무것도 밀리지 않고, 다시 연 하루의 본문 끝에 배너가 있다

  # canon: {"schema":1,"at":"2026-12-22T23:58:38Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F6
  @schedule.day-scroll.24
  Scenario: 사진을 올리지 못하면 탭 막대 위의 줄에서 다시 하거나 닫을 수 있고, 그 줄이 뜨고 사라질 때 스크롤 자리가 그대로이며 떠 있는 저녁의 한 줄과 겹치지 않는다
    Given 384×778 화면에 저녁의 한 줄이 떠 있는 오늘이 120px 내려져 있다
    When 사진을 골랐는데 기기가 줄이지 못하고, 뜬 줄에서 다시 해보기를 누르고, 닫기를 누른다
    Then 실패를 알리는 줄은 탭 막대 바로 위에 있고 저녁의 한 줄은 그 위에 서며, 줄이 뜨고 다시 뜨고 사라지는 동안 스크롤 자리와 날짜 줄의 자리가 그대로다

  # canon: {"schema":1,"at":"2026-12-23T02:21:39Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F3
  @schedule.day-scroll.27
  Scenario: 다른 날이나 다른 보기로 바꿀 때 나가는 하루는 있던 자리에서 옅어지고 튀지 않는다
    Given 384×778, 617×960, 859×898 화면에 오늘이 목록이나 시간표로 열려 맨 위, 가운데, 끝에 있다
    When 주 띠로 다른 날을 열고, 보기를 바꾸고, 그 뒤에 다시 다른 날을 연다
    Then 나가는 목록이나 시간 축과 그 안의 줄은 사라질 때까지 어느 프레임에서도 누를 때 있던 화면 자리에서 1px 넘게 움직이거나 폭이 달라지지 않는다. 다른 날을 연달아 눌러도 그렇고, 나가던 날을 바로 다시 누르면 그날이 여는 자리에서 새로 열린다

  # canon: {"schema":1,"at":"2026-12-23T02:22:05Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F8
  @schedule.day-scroll.28
  Scenario: 할 일을 손에 든 채 시간표를 눌러도 묶음이 접히지 않아 시간 없이 놓을 자리가 남는다
    Given 1280×800 화면에 오늘의 목록이 열려 있고 언젠가 할 일 하나를 손에 들었다
    When 시간표를 누른다
    Then 날짜 줄은 제자리이고 그 아래에 묶음이 펼쳐져 있으며 끝에 놓기를 누를 수 있다

  # canon: {"schema":1,"at":"2026-12-23T02:22:22Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F3
  @schedule.day-scroll.29
  Scenario: 아직 읽는 날에서 바로 오늘로 돌아와도 시간표의 오늘은 맨 위가 아니라 여는 자리에서 열린다
    Given 시각 일정이 있는 오늘이 시간표로 열려 있고 내일의 읽기가 늦다
    When 주 띠로 내일을 누르고 다 읽히기 전에 오늘을 누른다
    Then 오늘은 지금 한 시간 전이 축 위의 줄 아래에 있는 자리에서 열린다

  # canon: {"schema":1,"at":"2026-12-23T02:23:09Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F2
  @schedule.day-scroll.30
  Scenario: 키로 누른 제목이나 보기가 사라져도 초점은 데려간 자리에 남는다
    Given 384×778 화면에서 날짜 줄이 지나가 앱 바 제목이 날짜이거나, 시간표의 묶음이 한 줄로 접히거나 지나가 있다
    When 제목이나 보기에 초점을 두고 Enter를 누른다
    Then 제목은 `다섯째 주 · 30일 월요일, 맨 위로`로 읽히고 누르면 초점이 날짜로 가며, 보기를 누르면 펼친 묶음에서 처음 누를 것으로 간다

  # canon: {"schema":1,"at":"2026-12-23T04:18:11Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F3
  @schedule.day-scroll.31
  Scenario: 폰의 시간표에서 주 띠나 다음 날 보기로 날을 열어도 초점은 연 날에 남는다
    Given 384×778 화면에 오늘이 시간표로 열려 있고 주 띠가 시각과 함께 스크롤된다
    When 주 띠의 내일이나 다음 날 보기에 초점을 두고 Enter를 누르고, 마우스로도 주 띠의 날을 누른다
    Then 연 날이 여는 자리에 놓인 뒤 초점은 주 띠의 그날에 있고 스크롤은 움직이지 않으며, 마우스로 눌렀을 때는 초점 링이 보이지 않는다

  # canon: {"schema":1,"at":"2026-12-23T06:20:53Z","actor":{"agent_id":"DayFrame","role":"implementer"}}
  @subject:schedule
  @lane:behavior
  @case:failure
  @flow:day-one-scroll.F9
  @schedule.day-scroll.32
  Scenario: 시간표에서 아직 안 읽은 날로 넘겨도 보이던 머리는 제자리에서 새 날을 말한다
    Given 384×778 화면에 오늘이 시간표로 열려 있고 읽기가 1.5초 늦다. 머리가 다 보이거나 조금 올라갔거나, 묶음이 접혔거나, 머리가 지나갔다
    When 주 띠에서 다른 날을 누르고, 그날이 읽히기 전에 또 다른 날을 누른다
    Then 누른 때부터 매 프레임 주 띠와 날짜 줄과 접힌 한 줄이 제자리에 있고 고른 날과 날짜는 누른 날이며, 시각만 비어 있다가 그 아래 여는 자리에 한 번에 나온다. 머리가 지나갔으면 앱 바 제목이 새 날을 말하고 머리는 나오지 않으며, 떠난 날이 접혀 있었어도 첫 일정 한 시간 전이 띠 줄 아래에 있다
