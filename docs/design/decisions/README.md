# 나봄로그 설계 결정 데이터

나봄로그의 제품과 디자인 결정 D1부터 D139까지의 정본 데이터 폴더다. 결정 목록 정본은 `decisions.json`에 두고, 읽기용 표는 [decisions.gen.md](decisions.gen.md)로 생성한다.

## 갱신 절차

새 결정을 추가하거나 기존 결정을 대체할 때는 `decisions.json`에 항목을 추가하고 `bunx @kantoregion/pack-docs@2.0.0 render`로 [decisions.gen.md](decisions.gen.md)를 다시 만든다. 사용자 시험에서 뒤집힌 이전 결정은 지우지 않고 새 결정에서 대체 대상을 적는다.

## 주요 항목

- 첫 결정: [D1 "얼마나 했는지" 보여주기](decisions.gen.md#decision-d1)
- 디자인 시스템과 바탕 컴포넌트: [D38](decisions.gen.md#decision-d38), [D55](decisions.gen.md#decision-d55), [D92](decisions.gen.md#decision-d92)
- 달력과 하루 보기: [D42](decisions.gen.md#decision-d42), [D45](decisions.gen.md#decision-d45), [D63](decisions.gen.md#decision-d63), [D65](decisions.gen.md#decision-d65), [D100](decisions.gen.md#decision-d100)
- 감정과 돌아보기: [D129](decisions.gen.md#decision-d129), [D130](decisions.gen.md#decision-d130), [D138](decisions.gen.md#decision-d138)
- 최신 결정: [D139 사진을 붙이는 자리](decisions.gen.md#decision-d139)
