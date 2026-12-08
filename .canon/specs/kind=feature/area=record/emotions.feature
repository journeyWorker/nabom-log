Feature: 감정 여섯 개 더
  # canon: {"schema":1,"at":"2026-12-02T07:11:03Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}

  # canon: {"schema":1,"at":"2026-12-02T07:11:03Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}
  @subject:record
  @case:happy
  @flow:emotion-more.F1
  @record.emotions.01
  Scenario: 감정을 더한 적 없는 계정은 열네 개이고 즐거움이 아홉째이며 즐거움을 고르면 그날의 대표 감정이 된다
    Given 감정을 더한 적 없는 계정이다
    When 감정 목록을 읽고 즐거움을 오늘의 감정으로 고른다
    Then 열네 개가 1부터 14까지 서고 아홉째가 즐거움이며 모두 표정 그림 감정이고 오늘의 감정이 즐거움이다

  # canon: {"schema":1,"at":"2026-12-02T07:11:09Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}
  @subject:record
  @case:happy
  @flow:emotion-more.F1
  @record.emotions.02
  Scenario: 고르는 곳에 표정 그림 열네 개가 있고 즐거움이 아홉째이며 고르면 오늘 칸에 emotion-cell-9 얼굴이 있다
    Given 감정을 더한 적 없는 계정으로 하루 돌아보기의 감정 단계를 연다
    When 즐거움을 골라 이 감정으로를 누르고 달력을 연다
    Then 고르는 곳의 열네 개가 모두 그림이고 아홉째가 즐거움 그림이며 오늘 칸에 emotion-cell-9 얼굴이 있다

  # canon: {"schema":1,"at":"2026-12-02T07:11:14Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}
  @subject:record
  @case:failure
  @flow:emotion-more.F1
  @record.emotions.03
  Scenario: 서버가 목록에 없는 감정이라고 답하면 선택이 서버의 모습으로 돌아오고 이유가 보인다
    Given 서버가 즐거움을 목록에 없는 감정이라고 답한다
    When 즐거움을 골라 이 감정으로를 누른다
    Then 오늘의 감정은 비어 있고 반영하지 못한 기록 목록이 목록에 없는 감정이라 원래대로 돌렸다고 말한다

  # canon: {"schema":1,"at":"2026-12-02T07:11:19Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}
  @subject:record
  @case:failure
  @flow:emotion-more.F1
  @record.emotions.04
  Scenario: 새 여섯의 큰 얼굴과 칸용 머리가 기존 여덟과 같은 크기와 모양이고 목록 차례대로 있다
    Given 앱이 그리는 감정 얼굴 목록이 있다
    When 열네 개의 큰 얼굴과 칸용 머리 파일을 읽는다
    Then 모두 투명한 모서리를 가진 WebP이고 큰 얼굴은 256×256, 칸용은 96×96이며 목록 차례대로 놓여 있다

  # canon: {"schema":1,"at":"2026-12-02T07:11:24Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}
  @subject:record
  @case:failure
  @flow:emotion-more.F2
  @record.emotions.05
  Scenario: 피곤함을 숨기고 설렘을 맨 위로 옮기고 뿌듯함을 뿌듯으로 고친 계정은 그대로이고 새 여섯이 끝에 있다
    Given 새 여섯이 나오기 전에 설렘을 맨 위로 옮기고 뿌듯함을 뿌듯으로 고치고 피곤함을 숨긴 계정이다
    When 감정 목록을 읽고 피곤함과 불안함을 고른다
    Then 차례와 이름과 숨김이 그대로이고 새 여섯이 아홉째부터 있으며 숨긴 피곤함은 409이고 불안함은 고를 수 있다

  # canon: {"schema":1,"at":"2026-12-02T07:11:29Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}
  @subject:record
  @case:failure
  @flow:emotion-more.F2
  @record.emotions.06
  Scenario: 산책과 카페를 더한 계정에서 새 여섯은 열한째부터 열여섯째이고 지금 더한 감정은 그 뒤에 선다
    Given 새 여섯이 나오기 전에 산책과 카페를 차례 9와 10으로 더한 계정이다
    When 감정 목록을 읽고 고마움을 더한다
    Then 새 여섯이 열한째부터 열여섯째이고 고마움이 17로 맨 끝이며 차례가 겹치는 감정이 없다

  # canon: {"schema":1,"at":"2026-12-02T07:11:34Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}
  @subject:record
  @case:edge
  @flow:emotion-more.F2
  @record.emotions.07
  Scenario: 새 여섯이 나오기 전의 기록을 처음부터 다시 접으면 저장된 줄이 주는 목록과 같다
    Given 새 여섯이 나오기 전의 기록(산책 추가, 순서 바꾸기, 카페 추가, 피곤함 숨김)이 있다
    When 그 기록을 처음부터 다시 접는다
    Then 그 기록이 남긴 줄로 놓은 목록과 같고 새 여섯은 산책과 카페 뒤에 선다

  # canon: {"schema":1,"at":"2026-12-02T07:11:39Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}
  @subject:record
  @case:edge
  @flow:emotion-more.F2
  @record.emotions.08
  Scenario: 화남을 이미 더한 계정에는 화남이 둘 있고 둘 다 고를 수 있다
    Given 새 여섯이 나오기 전에 화남을 더한 계정이다
    When 감정 목록을 읽고 두 화남을 각각 다른 날에 고른다
    Then 화남이 둘이고 목록이 열다섯 개이며 두 날이 각자의 화남을 가진다

  # canon: {"schema":1,"at":"2026-12-02T07:11:44Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}
  @subject:record
  @case:failure
  @flow:emotion-more.F2
  @record.emotions.09
  Scenario: 새 여섯이 나오기 전의 내보내기 파일을 가져오면 감정 기록이 그대로 읽히고 산책이 새 여섯 앞에 선다
    Given 새 여섯이 나오기 전에 산책을 차례 9로 더한 내보내기 파일이 있다
    When 새 계정에 그 파일을 가져온다
    Then 가져오기가 끝나고 지난 날의 감정이 그대로이며 산책이 새 여섯 앞에 서고 기록을 다시 접은 것과 줄이 같다

  # canon: {"schema":1,"at":"2026-12-02T07:11:49Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}
  @subject:record
  @case:failure
  @flow:emotion-more.F3
  @record.emotions.10
  Scenario: 불안함을 숨기면 고를 수 없고 다시 보이면 돌아오며 무념무상을 무념으로 고치면 지난 날에도 무념이고 아홉 자 이름은 저장되지 않는다
    Given 감정을 더한 적 없는 계정이다
    When 불안함을 숨겼다 다시 보이고 무념무상을 무념으로 고치고 우울함을 아홉 자로 고친다
    Then 숨긴 동안 불안함은 409이고 다시 보이면 고를 수 있으며 지난 날의 감정이 무념이고 아홉 자 이름은 400이다

  # canon: {"schema":1,"at":"2026-12-02T07:11:55Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}
  @subject:record
  @case:failure
  @flow:emotion-more.F3
  @record.emotions.11
  Scenario: 감정 관리에서 생각많음은 이름만 고치고 이모지를 적는 칸이 없으며 아홉 자 이름은 저장되지 않는다
    Given 감정 관리를 연다
    When 생각많음을 열어 아홉 자 이름과 생각을 차례로 저장한다
    Then 이모지 칸이 없고 아홉 자는 칸이 잘못됐다고 표시되며 저장되지 않고 생각은 저장된다

  # canon: {"schema":1,"at":"2026-12-02T07:12:00Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}
  @subject:record
  @case:failure
  @flow:emotion-more.F3
  @record.emotions.12
  Scenario: 여덟만 아는 사본이 설렘을 맨 위로 옮기면 저장되고 새 여섯은 끝에 있으며 같은 감정을 두 번 적은 순서는 거절된다
    Given 감정을 더한 적 없는 계정이다
    When 여덟만 담아 설렘을 맨 위로 둔 순서를 보내고 즐거움을 두 번 적은 순서를 보낸다
    Then 첫 순서는 저장되어 설렘이 맨 위이고 새 여섯이 끝이며 둘째는 400이고 목록은 그대로다

  # canon: {"schema":1,"at":"2026-12-02T07:12:05Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}
  @subject:record
  @case:happy
  @flow:emotion-more.F4
  @record.emotions.13
  Scenario: 우울함을 남긴 달의 감정 분포에 우울함과 날 수가 있고 숨긴 뒤에도 세며 같은 날 수면 새 여섯 앞의 산책이 대표다
    Given 새 여섯 전에 산책을 차례 9로 더한 계정이 이 달에 우울함, 즐거움, 산책을 이틀씩 남겼다
    When 우울함을 숨기고 이 달의 감정 분포를 읽는다
    Then 셋이 이틀씩 세어지고 대표 감정은 새 여섯 앞에 선 산책이다

  # canon: {"schema":1,"at":"2026-12-02T07:12:10Z","actor":{"agent_id":"EmotionMore","role":"implementer","session_id":"emotion-more"}}
  @subject:record
  @case:failure
  @flow:emotion-more.F4
  @record.emotions.14
  Scenario: 숨긴 우울함을 남긴 날이 있는 달의 성장 탭 감정 분포에 우울함 표정 그림과 날 수가 있다
    Given 우울함을 남긴 날이 있고 우울함을 숨긴 계정이다
    When 성장 탭을 연다
    Then 감정 분포에 우울함 표정 그림(emotion-11)과 1일이 있다

  # canon: {"schema":1,"at":"2026-12-02T10:42:36Z","actor":{"agent_id":"Fix027","role":"implementer","session_id":"review-027"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:emotion-more.F2
  @record.emotions.15
  Scenario: 감정 관리를 연 채 기기에 남은 여덟 줄이 서버의 열여섯 줄로 바뀌어도 감정 추가 줄이 이미 선 줄 위로 지나가지 않는다
    Given 기기에 남은 감정 목록이 앞의 여덟 개뿐이고 하루 전 것이며 서버에는 열여섯 개가 있다
    When 390×844 창에서 감정 관리를 열어 여덟 줄이 열여섯 줄로 바뀌는 동안 프레임마다 마지막 줄과 감정 추가 줄의 자리를 잰다
    Then 여덟 줄이 먼저 보였다가 열여섯 줄이 되고 어느 프레임에서도 감정 추가 줄이 마지막 줄 위에 겹치지 않는다

  # canon: {"schema":1,"at":"2026-12-02T10:42:42Z","actor":{"agent_id":"Fix027","role":"implementer","session_id":"review-027"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:emotion-more.F4
  @record.emotions.16
  Scenario: 감정이 열네 개를 넘어도 폰의 감정 고르기에서 감정 관리가 얼굴 칸의 끝에 있어 첫 화면에 보이고 아래 단추에 가리지 않는다
    Given 감정이 열여섯 개인 계정으로 384×854, 411×866, 390×844 창과 펼친 폴드 859×870 창에서 지난 날의 회고 감정 단계를 연다
    When 감정 관리의 자리를 잰다
    Then 감정 관리는 얼굴 칸의 끝 칸이라 창 안에 있고 이 감정으로 단추 줄 위에 있으며 그 자리를 누르면 감정 관리가 눌린다

  # canon: {"schema":1,"at":"2026-12-02T16:35:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r2"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:release-judge.F1
  @record.emotions.17
  Scenario: 감정 고치기 옆의 탭은 바꾼 것이 있으면 먼저 묻고 나가기로 그 탭에 간다
    Given 1440×900 창에서 감정 관리 위에 감정 하나의 양식을 열고 이름을 고쳤다
    When 옆 내비게이션의 성장 탭을 누른다
    Then 저장하지 않고 나갈까요가 먼저 뜨고 감정 관리에 머물며 나가기를 누르면 성장 탭으로 간다

  # canon: {"schema":1,"at":"2026-12-02T16:35:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r2"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:release-judge.F1
  @record.emotions.18
  Scenario: Esc는 감정 고치기 한 층만 닫고 바꾼 것이 있으면 먼저 묻는다
    Given 1440×900과 390×844 창에서 감정 관리 위에 감정 하나의 양식을 연다
    When Esc를 누르고, 다시 열어 이름을 고친 뒤 Esc를 누른다
    Then 처음에는 양식만 닫혀 감정 관리 목록이고 고친 뒤에는 저장하지 않고 나갈까요가 뜨며 그 질문의 Esc는 양식을 그대로 둔다

  # canon: {"schema":1,"at":"2026-12-02T16:35:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r2"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:release-judge.F1
  @record.emotions.19
  Scenario: 감정 고치기 양식은 이름 칸 위에 그 감정의 얼굴을 보인다
    Given 390×844 창의 감정 관리다
    When 여유로움을 눌러 양식을 연다
    Then 이름 칸 위에 여유로움의 얼굴 그림이 있다

  # canon: {"schema":1,"at":"2026-12-03T09:00:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r3"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:release-judge.F1
  @record.emotions.20
  Scenario: 감정 고치기를 어떻게 닫아도 초점은 연 감정 줄에 있다
    Given 1440×900과 390×844 창의 감정 관리에서 첫 감정 줄에 초점을 두고 Enter로 감정 고치기를 연다
    When Esc로 닫거나 이름을 고친 뒤 머리의 뒤로와 나가기로 닫는다
    Then 감정 관리 목록이고 초점이 연 감정 줄에 있다

  # canon: {"schema":1,"at":"2026-12-03T09:00:00Z","actor":{"agent_id":"Design7r2","role":"implementer","session_id":"design-7r3"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:release-judge.F1
  @record.emotions.21
  Scenario: 불안함의 바탕은 회보라라 20px에서도 피곤함과 갈린다
    Given 불안함과 피곤함과 무념무상의 타일 색이 있다
    When 색을 OKLab으로 잰다
    Then 불안함은 피곤함과도 무념무상의 회색과도 0.015 넘게 떨어져 있다

  # canon: {"schema":1,"at":"2026-12-03T03:33:03Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:happy
  @flow:emotion-more-2.F1
  @record.emotions.22
  Scenario: 감정을 더한 적 없는 계정은 열여섯 개이고 기분좋음이 열다섯째 그럭저럭괜찮음이 열여섯째이며 기분좋음을 고르면 그날의 대표 감정이 된다
    Given 감정을 더한 적 없는 계정이다
    When 감정 목록을 읽고 기분좋음을 오늘의 감정으로 고른다
    Then 열여섯 개가 1부터 16까지 서고 열다섯째가 기분좋음, 열여섯째가 그럭저럭괜찮음이며 둘 다 표정 그림 감정이고 오늘의 감정이 기분좋음이다

  # canon: {"schema":1,"at":"2026-12-03T03:33:11Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:happy
  @flow:emotion-more-2.F1
  @record.emotions.23
  Scenario: 돌아보기 감정 단계에 표정 그림 열여섯 개가 있고 기분좋음을 고르면 오늘 칸에 emotion-cell-15 얼굴이 있다
    Given 감정을 더한 적 없는 계정으로 하루 돌아보기의 감정 단계를 연다
    When 기분좋음을 골라 이 감정으로를 누르고 달력을 연다
    Then 고르는 곳의 열여섯 개가 모두 그림이고 열다섯째가 기분좋음 그림이며 오늘 칸에 emotion-cell-15 얼굴이 있다

  # canon: {"schema":1,"at":"2026-12-03T03:33:16Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:failure
  @flow:emotion-more-2.F1
  @record.emotions.24
  Scenario: 새 둘의 큰 얼굴과 칸용 머리가 기존 열넷과 같은 크기와 모양이고 새 두 타일은 빛과 어둠 모두 다른 타일과 OKLab 0.0158 이상 떨어져 있다
    Given 앱이 그리는 감정 얼굴 목록과 타일 색이 있다
    When 열여섯 개의 큰 얼굴과 칸용 머리 파일을 읽고 타일 색을 OKLab으로 잰다
    Then 모두 투명한 모서리의 WebP이고 큰 얼굴은 256×256, 칸용은 96×96으로 목록 차례대로 있으며 새 두 타일은 빛과 어둠 모두 다른 타일과 0.0158 이상 떨어져 있다

  # canon: {"schema":1,"at":"2026-12-03T03:33:21Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:failure
  @flow:emotion-more-2.F2
  @record.emotions.25
  Scenario: 이미 쓰던 계정의 순서 숨김 이름은 그대로이고 새 둘은 그때 있던 모든 감정 뒤에 선다
    Given 새 둘이 나오기 전에 설렘을 맨 위로 옮기고 뿌듯함을 뿌듯으로 고치고 피곤함을 숨긴 계정, #79 전에 산책과 카페를 더한 계정, #79 뒤에 몽글몽글을 더한 계정이 있다
    When 각 계정의 감정 목록을 읽는다
    Then 차례와 숨김과 이름이 그대로이고 새 둘은 각각 맨 끝(17·18, 16·17)에 서며 숨긴 피곤함은 고를 수 없다

  # canon: {"schema":1,"at":"2026-12-03T03:33:26Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:edge
  @flow:emotion-more-2.F2
  @record.emotions.26
  Scenario: 기분좋음을 이미 더한 계정에는 기분좋음이 둘 있고 둘 다 고를 수 있으며 새 둘이 나오기 전의 기록을 다시 접어도 저장된 줄과 같다
    Given 기분좋음을 이미 더한 계정이 있고 새 둘이 나오기 전의 일지가 있다
    When 감정 목록을 읽고 두 기분좋음을 고르며 그 일지를 처음부터 다시 접는다
    Then 기분좋음이 둘이고 둘 다 오늘의 감정이 될 수 있으며 다시 접은 목록이 저장된 줄이 주는 목록과 같다

  # canon: {"schema":1,"at":"2026-12-03T03:33:31Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:failure
  @flow:emotion-more-2.F3
  @record.emotions.27
  Scenario: 그럭저럭괜찮음은 숨기고 다시 보이고 이름을 고치며 양식에 이모지 칸과 삭제가 없고 아홉 자 이름은 저장되지 않는다
    Given 그럭저럭괜찮음을 남긴 지난 날이 있는 계정이다
    When 그럭저럭괜찮음을 숨겼다가 다시 보이고 그럭저럭으로 고치고 감정 관리에서 그 양식을 열며 기분좋음의 이름을 아홉 자로 적는다
    Then 숨긴 동안은 고를 수 없고 다시 보이면 고를 수 있으며 지난 날도 그럭저럭이고 양식에 이모지 칸과 삭제가 없고 아홉 자 이름은 저장되지 않는다

  # canon: {"schema":1,"at":"2026-12-03T03:33:37Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:happy
  @flow:emotion-more-2.F4
  @record.emotions.28
  Scenario: 더한 감정을 삭제하면 목록 읽기에 삭제 표시로 남고 다시 고르거나 고치거나 숨길 수 없으며 두 번 삭제해도 바뀌는 것이 없다
    Given 몽글몽글 🫧을 더하고 지난 날에 남긴 계정이다
    When 몽글몽글을 삭제하고 다시 고르고 고치고 숨기고 다시 보이고 한 번 더 삭제한다
    Then 목록 읽기에 삭제 표시로 남고 감정 관리 목록에는 없으며 지난 날은 몽글몽글이고 고르기와 고치기와 숨기기와 다시 보이기는 목록에 없는 감정으로 거절되며 두 번째 삭제는 바뀌는 것이 없다

  # canon: {"schema":1,"at":"2026-12-03T03:33:42Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:failure
  @flow:emotion-more-2.F4
  @record.emotions.29
  Scenario: 기본 감정의 삭제는 서버가 거절하고 숨긴 더한 감정은 삭제된다
    Given 감정을 더한 적 없는 계정과 산책을 더해 숨긴 계정이다
    When 설렘과 기분좋음을 삭제하고 숨긴 산책을 삭제한다
    Then 기본 감정의 삭제는 EMOTION_CONFLICT로 거절되어 목록이 그대로이고 숨긴 산책은 삭제된다

  # canon: {"schema":1,"at":"2026-12-03T03:33:47Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:edge
  @flow:emotion-more-2.F4
  @record.emotions.30
  Scenario: 산책을 삭제해도 카페와 새 감정들의 차례는 그대로이고 같은 이름으로 다시 더하면 끝에 새 감정이 선다
    Given #79 전에 산책(9)과 카페(10)를 더하고 산책을 지난 날에 남긴 계정이다
    When 산책을 삭제하고 같은 이름과 이모지로 산책을 다시 더한다
    Then 카페와 #79의 여섯과 새 둘의 차례가 그대로이고 새 산책은 맨 끝의 다른 감정이며 지난 날은 처음 산책을 가리킨다

  # canon: {"schema":1,"at":"2026-12-03T03:33:51Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:happy
  @flow:emotion-more-2.F4
  @record.emotions.31
  Scenario: 감정 관리에서 몽글몽글을 삭제하면 확인 창이 묻고 삭제를 고르면 목록과 고르는 곳에서 빠지며 알림이 뜨고 초점이 아래 줄로 간다
    Given 몽글몽글을 더한 계정으로 감정 관리를 연다
    When 몽글몽글을 열어 삭제를 누르고 확인 창에서 삭제를 고른다
    Then 확인 창이 '몽글몽글' 삭제를 묻고, 고른 뒤 목록과 돌아보기의 고르는 곳에서 몽글몽글이 빠지고 삭제했다는 알림이 뜨며 초점이 아래 줄에 있다

  # canon: {"schema":1,"at":"2026-12-03T03:33:56Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:failure
  @flow:emotion-more-2.F4
  @record.emotions.32
  Scenario: 삭제 확인 창에서 취소나 Esc나 뒤로가기를 고르면 양식과 적던 이름이 그대로이고 이름을 고치던 중 삭제하면 나가기를 묻지 않고 저장된 이름으로 묻는다
    Given 몽글몽글을 더한 계정으로 감정 관리에서 몽글몽글을 연다
    When 확인 창을 취소, Esc, 뒤로가기로 닫고, 이름을 고치던 중 삭제를 확정한다
    Then 닫으면 양식과 적던 이름이 그대로이고 몽글몽글이 남으며, 이름을 고치던 중에도 확인 창은 저장된 이름으로 묻고 삭제 뒤 나가기를 묻지 않는다

  # canon: {"schema":1,"at":"2026-12-03T03:34:01Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:happy
  @flow:emotion-more-2.F5
  @record.emotions.33
  Scenario: 삭제한 감정을 남긴 날은 그대로이고 그 달의 감정 분포가 날 수를 세며 내보낸 파일을 가져와도 삭제가 그대로다
    Given 몽글몽글을 사흘 남긴 계정이다
    When 몽글몽글을 삭제하고 그 달의 숫자를 읽고 내보낸 파일을 새 계정에 가져온다
    Then 사흘이 몽글몽글이고 그 달의 감정 분포에 몽글몽글이 날 수 3이며 가져온 계정에서도 몽글몽글은 삭제된 채 사흘에 남는다

  # canon: {"schema":1,"at":"2026-12-03T03:34:06Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:edge
  @flow:emotion-more-2.F5
  @record.emotions.34
  Scenario: 오늘의 감정이 삭제한 감정이면 돌아보기에 남아 감정 빼기로 뺄 수 있고 뺀 뒤에는 고르는 곳에 없다
    Given 오늘의 감정이 몽글몽글인데 몽글몽글이 삭제된 계정으로 돌아보기의 감정 단계를 연다
    When 고르는 곳을 보고 감정 빼기를 누른 뒤 다시 본다
    Then 처음에는 몽글몽글이 고르는 곳에 있고 감정 빼기 뒤에는 고르는 곳에 없다

  # canon: {"schema":1,"at":"2026-12-03T03:34:11Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:failure
  @flow:emotion-more-2.F5
  @record.emotions.35
  Scenario: 삭제한 감정을 남긴 달의 성장 탭 감정 분포에 그 이모지와 날 수가 있고 카드가 읽는 중으로 멈추지 않는다
    Given 몽글몽글을 이틀 남기고 삭제한 계정으로 성장 탭을 연다
    When 그 달의 감정 분포 카드를 본다
    Then 🫧와 몽글몽글과 날 수 2가 있고 카드가 읽는 중으로 남지 않는다

  # canon: {"schema":1,"at":"2026-12-03T03:34:16Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:failure
  @flow:emotion-more-2.F6
  @record.emotions.36
  Scenario: 삭제를 모르는 사본이 삭제한 감정을 고르면 서버가 목록에 없는 감정으로 거절하고 반영하지 못한 기록에 이유가 남는다
    Given 몽글몽글을 삭제한 계정이고 앱에 삭제를 모르는 사본이 있다
    When 그 사본으로 몽글몽글을 하루의 감정으로 고른다
    Then 서버가 EMOTION_NOT_FOUND로 거절하고 그날은 비어 있으며 반영하지 못한 기록이 목록에 없는 감정이라 원래대로 돌렸다고 말한다

  # canon: {"schema":1,"at":"2026-12-03T03:34:21Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:failure
  @flow:emotion-more-2.F6
  @record.emotions.37
  Scenario: 계약 12의 앱은 거절되어 새 앱을 받고 기기의 읽기 사본 버전은 13이다
    Given 몽글몽글을 삭제한 계정이다
    When 계약 12와 13의 앱이 감정 목록을 읽는다
    Then 12는 CLIENT_UNSUPPORTED로 거절되고 13은 삭제 표시가 붙은 목록을 읽으며 기기의 읽기 사본 버전은 13이다

  # canon: {"schema":1,"at":"2026-12-03T03:34:26Z","actor":{"agent_id":"Brief81","role":"implementer","session_id":"emotion-more-2"}}
  @subject:record
  @case:failure
  @flow:emotion-more-2.F4
  @record.emotions.38
  Scenario: MCP의 감정 삭제는 확인 없이 거절되고 확인과 함께 보내면 삭제된다
    Given 몽글몽글을 더한 계정과 쓰기 접근 키가 있다
    When MCP의 record 도구로 emotions.delete를 확인 없이 보내고 확인과 함께 다시 보낸다
    Then 확인 없는 것은 /confirm 입력 오류로 거절되어 몽글몽글이 남고 확인과 함께 보낸 것은 삭제한다

  # canon: {"schema":1,"at":"2026-12-03T14:15:08Z","actor":{"agent_id":"QA9Fix","role":"implementer","session_id":"qa9-fix"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:emotion-more.F4
  @record.emotions.39
  Scenario: 키보드가 올라온 한 줄 단계에서 돌아와 키보드가 내려가도 큰 얼굴은 키보드 없는 창 높이의 크기로 그려지고 바뀌지 않는다
    Given 411×980 폰에서 돌아보기의 한 줄 단계 글 칸을 눌러 키보드가 올라와 창이 604px이다
    When 머리의 ←로 감정 단계에 돌아오고 키보드가 내려가 창이 980px로 돌아온다
    Then 감정 단계가 처음 그려진 프레임부터 큰 얼굴 타일은 키보드 없는 980px 창의 크기(96px보다 큼)이고 키보드가 내려가는 동안 한 번도 바뀌지 않는다

  # canon: {"schema":1,"at":"2026-12-03T14:30:02Z","actor":{"agent_id":"QA9Fix","role":"implementer","session_id":"qa9-fix"}}
  @subject:record
  @lane:behavior
  @case:edge
  @flow:emotion-more.F4
  @record.emotions.41
  Scenario: 넓고 낮은 창에서는 큰 얼굴과 이름이 격자 왼쪽에 서서 모든 얼굴과 감정 관리가 이 감정으로 줄 위에 보인다
    Given 감정이 열여섯 개인 계정으로 가로 태블릿 1280×744 창과 1440×900 창에서 지난 날의 회고 감정 단계를 연다
    When 큰 얼굴과 격자와 감정 관리의 자리를 잰다
    Then 큰 얼굴은 208px로 격자 왼쪽에 서고 모든 얼굴과 감정 관리가 이 감정으로 줄 위에 있으며 그 자리를 누르면 감정 관리가 눌린다
    And 폰과 펼친 폴드(859×870)는 큰 얼굴이 격자 위에 선다

  # canon: {"schema":1,"at":"2026-12-05T03:51:13Z","actor":{"agent_id":"P3fix047","role":"implementer","session_id":"p3-047"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:emotion-more.F4
  @record.emotions.42
  Scenario: 처음 화면에서 감정 빼기와 감정 관리가 모두 보인다
    Given 감정이 열일곱 개에서 열아홉 개 사이인 계정으로 감정을 고른 날의 돌아보기 감정 단계를 연다
    When 스크롤하지 않고 처음 화면을 본다
    Then 감정 빼기 단추와 감정 관리 칸 전체가 이 감정으로 줄 위에 보인다
    And 그 자리에서 감정 빼기를 누르면 그날의 감정이 빠진다

  # canon: {"schema":1,"at":"2026-12-05T03:52:39Z","actor":{"agent_id":"P3fix047","role":"implementer","session_id":"p3-047"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:emotion-more-2.F1
  @record.emotions.43
  Scenario: 그럭저럭괜찮음은 두 단어 사이에서 줄을 나눈다
    Given 384px와 411px 창에서 돌아보기 감정 단계를 연다
    When 그럭저럭괜찮음이 두 줄로 놓인다
    Then 그럭저럭과 괜찮음 사이에서 줄이 바뀌고 같은 줄에 놓인 카드의 높이는 모두 같다
    And 큰 얼굴 아래와 감정 관리에서도 같은 자리에서 줄을 나눌 수 있다

  # canon: {"schema":1,"at":"2026-12-08T14:45:01Z","actor":{"agent_id":"Emotions88","role":"planner","session_id":"emotions-88"}}
  @subject:record
  @lane:behavior
  @case:happy
  @flow:emotion-more-2.F7
  @record.emotions.44
  Scenario: 무기력과 답답함을 기존 기본 감정처럼 고른다
    Given 직접 더한 감정이 없는 계정으로 돌아보기의 감정 단계를 연다
    When 무기력이나 답답함을 고른다
    Then 두 감정은 그럭저럭괜찮음 뒤에 이 순서로 있고, 고른 감정이 그날에 남는다
    And 달력과 감정 관리에도 그 표정이 보인다

  # canon: {"schema":1,"at":"2026-12-08T14:45:04Z","actor":{"agent_id":"Emotions88","role":"planner","session_id":"emotions-88"}}
  @subject:record
  @lane:behavior
  @case:failure
  @flow:emotion-more-2.F7
  @record.emotions.45
  Scenario: 직접 더한 감정이 같은 이름이어도 중복과 기록 이동이 없다
    Given 계정에 직접 더한 무기력과 숨긴 답답함이 있고 각 감정을 남긴 날이 있다
    When 돌아보기와 감정 관리를 연다
    Then 무기력은 직접 더한 항목만, 답답함은 기본 항목만 고를 수 있다
    And 감정 관리의 직접 더한 답답함에 숨김 표시가 남아 있고, 지난 날의 감정과 이모지는 그대로다
    And 직접 더한 무기력을 지우면 기본 항목이 나타나고, 지난 날은 전에 남긴 감정을 가리킨다
