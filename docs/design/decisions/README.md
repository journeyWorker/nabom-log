# 나봄로그 설계 결정 데이터

나봄로그의 제품과 디자인 결정의 정본 데이터 폴더다. 결정 목록 정본은 `decisions.json`에 두고, 읽기용 표는 [decisions.gen.md](decisions.gen.md)로 생성한다.

## 갱신 절차

새 결정은 `decisions.json`에 추가한다. `bunx @kantoregion/pack-docs@<판> render`(판은 `.agent-packs.yaml`의 `packs.docs.version`)로 [결정 표](decisions.gen.md)를 다시 만든다. 사용자 시험에서 뒤집힌 결정은 남겨 두고 새 결정에서 대체 대상을 적는다.

## 주요 항목

- 첫 결정: [D1 "얼마나 했는지" 보여주기](decisions.gen.md#decision-d1)
- 디자인 시스템과 바탕 컴포넌트: [D38](decisions.gen.md#decision-d38), [D55](decisions.gen.md#decision-d55), [D92](decisions.gen.md#decision-d92)
- 달력과 하루 보기: [D42](decisions.gen.md#decision-d42), [D45](decisions.gen.md#decision-d45), [D63](decisions.gen.md#decision-d63), [D65](decisions.gen.md#decision-d65), [D100](decisions.gen.md#decision-d100)
- 감정과 돌아보기: [D129](decisions.gen.md#decision-d129), [D130](decisions.gen.md#decision-d130), [D138](decisions.gen.md#decision-d138)
- 최신 결정: [D145 폰의 하루는 앱 바 아래가 한 스크롤](decisions.gen.md#decision-d145), [D148 840px 이상의 하루 배치](decisions.gen.md#decision-d148)
