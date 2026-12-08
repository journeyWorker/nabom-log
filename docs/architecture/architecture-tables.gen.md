<!-- 생성됨: architecture-tables.json에서 `pack-docs render`가 만든다. 손으로 고치지 않는다. -->

# 나봄로그 아키텍처 표 데이터

## 1. 영역별 설계 요약

| 영역 | 무엇을 하나 | 근거 | ADR |
| --- | --- | --- | --- |
| <a id="area-r01"></a>구조·lint | oqa의 layer package와 검사 장치를 첫 커밋부터 켠다 | 지정 | [0001](adr/0001-layers-and-lint.md) |
| <a id="area-r02"></a>kernel과 plugin | 작은 kernel 위에 제품 자신의 plugin 일곱 개를 setup에서 골라 꽂는다(better-auth 방식). kernel 계약 여섯 개의 모양은 effectrum에서 가져온다 | 지정(microkernel의 뜻), 제안(계약의 모양) | [0002](adr/0002-kernel-and-modules.md) |
| <a id="area-r03"></a>계약 | published port의 spec 하나가 API·CLI·MCP·웹 client의 원천이다. 읽기는 HTTP QUERY와 MongoDB 규격의 `where`, 경로는 `/v1/{collection}`. envelope와 failure code는 atip | 지정 | [0003](adr/0003-one-declaration-three-surfaces.md) |
| <a id="area-r04"></a>기록 | append-only journal과 projection. "모든 변경은 기록" | 지정(원칙), 제안(방법) | [0004](adr/0004-journal-and-projections.md) |
| <a id="area-r05"></a>시간·지표 | 달력 날짜와 기록 시각을 나눈다. 완료율·다시 챙긴 일·보너스 스티커는 순수 함수 | 제안 | [0005](adr/0005-time-and-metrics.md) |
| <a id="area-r06"></a>일정 모델 | 미룸은 상태가 아니라 link다. 반복은 규칙과 회차 override. 언젠가는 명시적 배치 | 지정(원칙), 제안(모델) | [0006](adr/0006-plan-model.md) |
| <a id="area-r07"></a>저장 | D1 하나가 기록원본, ORM은 drizzle. Neon + Hyperdrive는 전환 조건이 있는 B안이다. Durable Object는 허용된 선택지이고 지금은 쓸 이유가 없다 | 지정(Cloudflare, drizzle), 제안(D1) | [0007](adr/0007-d1-drizzle-storage.md) |
| <a id="area-r08"></a>동기화·PWA | 서버가 권위다. 기기는 command outbox와 조회 캐시만 가진다. 저장소는 Dexie다. iOS와 Android에 같은 코드 | 지정(두 플랫폼, Dexie 허용), 제안(구조) | [0008](adr/0008-sync-outbox-pwa.md) |
| <a id="area-r09"></a>인증 | better-auth + Google + 초대 allowlist | 지정 | [0009](adr/0009-auth-better-auth.md) |
| <a id="area-r10"></a>사진 | 장수 제한 없이 붙인다. 기기에서 줄이고 EXIF를 지운 뒤 R2에 쓴다. Cloudflare Images는 B안 | 지정(제한 없음, 압축), 제안(기기에서) | [0010](adr/0010-photo-pipeline.md) |
| <a id="area-r11"></a>프런트 | FSD, TanStack Router/Query, zustand, jotai, motion의 역할 경계 | 지정(도구), 제안(경계) | [0011](adr/0011-frontend-state.md) |
| <a id="area-r12"></a>durable 실행 | 끝나지 않은 일은 `pending`으로 답하고 Workflows가 끝낸다. 주기 일은 Cron | 지정(durable의 뜻), 제안(방법) | [0012](adr/0012-durable-execution.md) |
| <a id="area-r13"></a>제보 | 앱 안 제보가 서버를 거쳐 GitHub issue가 된다 | 지정 | [0013](adr/0013-feedback-to-github.md) |
| <a id="area-r14"></a>내보내기 | JSON 번들(journal + snapshot)이 정본, iCalendar는 상호운용용 | 제안 | [0014](adr/0014-backup-export.md) |
| <a id="area-r15"></a>관측·비용·개인 자료 | 내용 없는 구조화 로그, 무료 한도, 수집하지 않는 것의 목록 | 지정(원칙), 제안(방법) | [0015](adr/0015-observability-cost-privacy.md) |
| <a id="area-r16"></a>런타임 | Workers 하나. Containers와 Vercel Hobby는 전환 조건이 있는 B안 | 지정(Cloudflare), 제안(Workers 하나) | [0016](adr/0016-runtime-and-alternatives.md) |

## 1. 아키텍처 방향 원문과 뜻

| journey의 말 | 이 설계에서의 뜻 | 치르는 것 | 어디 |
| --- | --- | --- | --- |
| <a id="arch-quote-r01"></a>hexagonal | 업무 규칙은 port만 알고 기술은 adapter에 있다. D1, R2, better-auth, GitHub가 바뀌어도 규칙이 남는다 | port와 옮기는 코드 | 3.3 |
| <a id="arch-quote-r02"></a>microkernel | 작은 kernel 위에 제품 자신의 plugin을 setup에서 골라 꽂는다. 기능을 하나씩 더하고 뺀다 | plugin 계약의 칸은 바꾸기 어렵다 | 3.2, 4.1 |
| <a id="arch-quote-r03"></a>EDA | commit된 event와 사실이 projection, 동기화, 내보내기, 뒤에서 도는 일의 원천이다. 쓰는 쪽은 읽는 쪽을 모른다 | 같은 batch의 projection을 빼면 반응이 늦게 온다 | 4.3 |
| <a id="arch-quote-r04"></a>DDD | plugin이 bounded context이고 aggregate가 불변식의 경계다. 화면의 낱말과 code의 낱말이 같다 | 낱말 표를 지켜야 한다 | 4.4 |
| <a id="arch-quote-r05"></a>effect-ts | 위 넷을 type으로 적는 언어다: Schema(계약), `Context.Service`(port), Layer(조립), tagged error(failure) | 4.13의 검사 장치 | 4.2, 4.13 |
| <a id="arch-quote-r06"></a>rust | 계산이 무거운 부분의 언어다. 나봄로그에는 지금 그런 부분이 없어 쓰지 않는다. 옮길 조건을 적었다 | — | 4.14 |

## 1. 설계 보고 원문과 반영

| journey의 말 | 이 설계에서 | 근거 | 어디 |
| --- | --- | --- | --- |
| <a id="design-quote-r01"></a>"일단 PWA 는 ios, android 둘 다야. 그 나는 ios 지만 또뚱이는 android 를 쓰거든." | 코드는 하나다. 두 플랫폼의 차이 표와 시험 절차를 두었다. 확인은 두 기기에서 한다 | 지정 | 4.6, 4.7, 4.8, 8장 |
| <a id="design-quote-r02"></a>"그리고 durable 은.. 뭐 너가 해석한게 맞아. durable object 를 써도 되긴하지만." | durable은 "받은 일을 잃지 않는다"는 성질이다. Durable Object는 허용된 선택지이고 지금은 쓸 이유가 없다 | 지정 | 4.5, 0012, 0016 |
| <a id="design-quote-r03"></a>"첨부할 수 있는 이미지 수는 당장은 제한하지말고. 대신 클라이언트에서 미리 압축해서 주거나 서버에서 압축하는 cloudflare 의 image 관련 기능을 쓰든 해야겠지." | 장수 제한이 없다. 기기에서 압축한다. Cloudflare Images는 B안이다 | 지정(제한 없음), 제안(기기에서) | 4.8, 0010 |
| <a id="design-quote-r04"></a>"client server sync 는 linear-sync-engine 분석자료가 있을꺼야. 참고하면 되고." | 그 분석과 맞춰 봤다. 구조는 그대로이고 오래된 캐시를 버리는 규칙을 더했다 | 지정(참고), 제안(유지) | 4.6, 0008 |
| <a id="design-quote-r05"></a>"deps-cruiser 최신은 ts 7.1 beta 까지 지원해. deps 최신 상태로 봐야지. 쓰는 라이브러리들을." | 버전을 2026-11-25의 npm 기준으로 고정했다. TypeScript는 7.1.0-beta다 | 지정 | 4.13, 0001 |
| <a id="design-quote-r06"></a>"cf 에 workers 말고도 container 서비스도 있어." | Workers 하나로 간다. Containers는 B안이다 | 제안 | 0016 |
| <a id="design-quote-r07"></a>"그 cli, mcp, http 한 표면은 이미 구현해놓은게 있지 않아 다른데서?" | kino `apps/kino`의 구조를 선례로 삼는다. 콜론 경로는 따르지 않는다 | 지정 | 4.2, 0003 |
| <a id="design-quote-r08"></a>"내가 http 의 QUERY 메소드를 쓰라고 했는데 가이드 문서가 잘못된듯." "아니 :query 는 안쓰고. QUERY http method 로 하는게 맞지?" "쿼리 body 는 mongodb 규격인거 알지?" "내가 저거 콜론 쓰지말라고 했던거 같은데." | 읽기는 `GET`과 `QUERY`, 조건은 `{ where, sort, include }`, 경로에 콜론이 없다 | 지정 | 4.2, 0003 |
| <a id="design-quote-r09"></a>"음.. db 가 확실하지 않으면. neon 을 쓸까해. supabase 는 싫더라. 그냥 pg 가 아니여서." | D1의 불확실은 실험으로 풀렸다. D1을 유지하고 Neon을 B안으로 둔다(Workers에서 닿는 길은 Hyperdrive다). Supabase는 후보가 아니다 | 지정(조건, Supabase 제외), 제안(D1 유지) | 4.5, 0007 |
| <a id="design-quote-r10"></a>"free plan 기준 vercel 로 갈 수도 있고." | B안이다. 전환 조건을 적었다 | 제안 | 0016 |
| <a id="design-quote-r11"></a>"https://github.com/lucas-barake/effect-local 뭐 이런것도 있더라."와 awesome-effect 목록 | effect-local은 참고만 한다. Cloudflare용 Effect library는 의존에 넣지 않는다 | 제안 | 5.2, 5.4 |
| <a id="design-quote-r12"></a>"그리고 처음부터 설계는 나랑 또뚱이 둘만 올 수 있는 구조가 아니라 여러명이 쓸 수 있는 구조는 맞지?" | 맞다. 사람 수의 상한은 구조에 없다 | 지정 | 2.4 |
| <a id="design-quote-r13"></a>"그.. indexedDB. 써도 되는데, dexie 같은거 끼어서 써도 돼. 왠만하면 관리되면 좋으니까." | outbox와 캐시의 저장소는 Dexie다 | 지정(허용), 제안(채택) | 4.6, 0008 |

## 2.2 약속과 실패의 정의

| 약속 | 실패의 정의 | 확인 |
| --- | --- | --- |
| <a id="promise-r01"></a>적은 기록은 사라지지 않는다 | 서버가 받았다고 답한 command의 event가 journal에 없다. 기기 outbox에 있던 command가 답 없이 없어진다 | port conformance suite(쓰기와 commit 사이에 끊김), 두 기기 확인(Android Chrome, iOS Safari) |
| <a id="promise-r02"></a>모든 변경은 기록으로 남는다 | projection의 행이 journal을 처음부터 접은 결과와 다르다. journal의 행이 고쳐지거나 지워진다 | 주 1회 전체 재생과 비교, DB trigger |
| <a id="promise-r03"></a>옮긴 일은 원래 자리에 흔적이 남고, 한 번만 센다 | 한 옮김 chain에 열린 항목이 둘이다. 같은 일이 원래 날과 목적지 양쪽 분모에 들어간다 | domain property test, canon scenario |
| <a id="promise-r04"></a>쉬는 날과 미룬 일은 완료율을 깎지 않는다 | 쉬는 날이 분모에 있다. 미룬 일이 원래 날짜의 안함으로 세어진다 | canon scenario |
| <a id="promise-r05"></a>앱은 계획과 기록을 스스로 바꾸지 않는다 | 또뚱이가 하지 않은 변경이 그의 journal에 있다(자정 자동 이월, 자동 함, 추천 자동 적용) | journal의 actor 검사: 모든 event의 actor가 그 사람이거나 그가 승인한 가져오기다 |
| <a id="promise-r06"></a>다른 사람의 기록은 읽히지 않는다 | 응답에 요청한 사람의 것이 아닌 행이 있다 | port마다 conformance suite의 거절 사례 |
| <a id="promise-r07"></a>개인 자료는 수집하지 않는다 | 로그, 제보의 자동 첨부, GitHub issue 본문에 제목·일기·한 줄·감정이 들어 있다 | 로그와 자동 첨부의 Schema에 자유 글 필드가 없다(4.12) |
| <a id="promise-r08"></a>사진의 위치 정보는 저장되지 않는다 | R2 객체에 EXIF가 있다 | 업로드 때 검사해 거절 |
| <a id="promise-r09"></a>API·CLI·MCP는 같은 method에 같은 답을 한다 | 한 표면에만 있는 method가 있다. 같은 입력에 envelope이 다르다 | 세 표면이 한 표의 fold(type 검사), parity test |
| <a id="promise-r10"></a>화면은 계획을 평가하지 않는다 | 문구에 연체·실패·놓쳤·깨졌 같은 말이 있다 | 메시지 카탈로그의 금지어 검사 |

## 2.4 사용자 규모별 용량 추정

| 사람 | D1의 연 증가(사람당 약 70 MB. index와 projection 포함 추정) | R2의 연 증가(하루 3장, 장당 1.2 MB) | 먼저 닿는 것 |
| --- | --- | --- | --- |
| <a id="capacity-r01"></a>2 | 0.14 GB | 2.6 GB | 무료 그대로. D1 500 MB에 약 3.5년, R2 10 GB에 약 4년 |
| <a id="capacity-r02"></a>10 | 0.7 GB | 13 GB | 첫 해에 D1과 R2의 무료 한도를 넘는다. Workers Paid(월 $5)에서 D1은 DB당 10 GB, R2는 GB-월 $0.015다 |
| <a id="capacity-r03"></a>100 | 7 GB | 130 GB | D1 DB 하나의 10 GB에 1–2년. 저장을 사람별로 나눈다(4.5의 다시 볼 조건). Google 동의 화면의 Testing 상태는 test user 100명까지라 앱을 게시해야 한다(4.7) |

## 3.3 패키지와 의존 규칙

| 규칙 | 검사 | 어디서 왔나 |
| --- | --- | --- |
| <a id="dep-rule-r01"></a>kernel은 `effect`의 stable export만 import한다 | dependency-cruiser `kernel-only-stable-effect` | `effectrum/docs/design/kernel.md` "Form of a contract" |
| <a id="dep-rule-r02"></a>domain은 kernel, 자기 자신, `effect`의 data·Schema module만 import한다 | `domain-only-effect`, `domain-no-effect-runtime-modules` | `oqa/.dependency-cruiser.cjs` |
| <a id="dep-rule-r03"></a>contract는 kernel, domain, `effect`, `@journeykit/atip`만 import한다 | `contract-reads-only-domain`, `atip-validate-in-tests-only` | 같은 파일 |
| <a id="dep-rule-r04"></a>application은 adapter, `@effect/platform-*`, `node:`, `bun:`, `cloudflare:*`를 import하지 않는다 | `application-uses-ports-only`, `application-no-builtins` | 같은 파일 |
| <a id="dep-rule-r05"></a>adapter module은 서로 import하지 않는다 | `adapters-do-not-import-each-other` | 같은 파일 |
| <a id="dep-rule-r06"></a>adapter를 import하는 곳은 `apps/api/src/app-layer*.ts`뿐이다. binding(`env`)도 거기서만 읽는다 | `only-composition-root-imports-adapters`, `tools/arch-check` `env-only-at-entry` | 같은 파일, `oqa/.agent-packs.yaml`의 같은 규칙(팩 없이 직접 구현) |
| <a id="dep-rule-r07"></a>`apps/web`과 `apps/cli`는 contract와 domain만 import한다 | `web-talks-http-only`, `cli-talks-http-only` | 같은 파일 |
| <a id="dep-rule-r08"></a>순환이 없고, 풀리지 않는 import가 없고, src가 test를 import하지 않는다 | `no-circular`, `no-unresolvable`, `src-imports-no-tests` | 같은 파일 |
| <a id="dep-rule-r09"></a>domain module은 다른 module의 폴더를 import하지 않는다. 다른 module은 published port로만 만난다 | `modules-meet-through-ports` | `effectrum/docs/design/module.md` "A module never names another module, only ports" |
| <a id="dep-rule-r10"></a>module 코드는 SQL client를 import하지 않는다. 자기 module의 SQL facade만 쓴다 | `module-code-imports-no-sql-client` | `effectrum/docs/design/data.md` "How a module reaches its tables" |
| <a id="dep-rule-r11"></a>Effect의 HTTP·AI(MCP) module은 edge만 import한다 | `only-edges-import-transport` | `effectrum/docs/design/vocabulary.md` "Edge" |
| <a id="dep-rule-r12"></a>`drizzle-orm`은 `adapters/src/sql-d1`과 `adapters/src/account-better-auth`에만, `better-auth`와 `@better-auth/*`는 `adapters/src/account-better-auth`와 `apps/web/src/shared/auth`에만 | `drizzle-only-in-sql`, `better-auth-only-in-auth` | `kino/.dependency-cruiser.cjs`의 `application-does-not-import-adapters`가 drizzle을 막는 것 |
| <a id="dep-rule-r13"></a>spec의 operation과 구현의 키가 하나씩 짝이다 | tsc(완전성 type test), `tools/arch-check` `port-methods-implemented` | `kino/packages/contract/src/operations/table.ts`, `kino/apps/kino/test/operations/completeness.test-d.ts` |
| <a id="dep-rule-r14"></a>HTTP route는 spec의 fold로만 생긴다. 읽기는 `GET`·`QUERY`, 쓰기는 `POST`·`PATCH`·`DELETE`이고 경로에 콜론이 없다. collection은 복수 kebab-case다 | `tools/arch-check` `routes-follow-url-rules`(생성한 operation 목록을 검사한다) | 팀 URL 규칙(`…/2026-11-19-url-design/05-rules.md` 1절) |
| <a id="dep-rule-r15"></a>setup의 plugin, 서버와 웹의 `plugins` 배열, CLI가 접는 spec이 같다. event `type`의 첫 마디는 plugin id다. collection과 표는 한 plugin의 것이고 이름이 겹치지 않는다 | tsc(`defineApp`, `defineWeb`의 type), `tools/arch-check` `plugin-owns-its-names` | better-auth의 서버 plugin과 client plugin의 짝(https://www.better-auth.com/docs/concepts/plugins) |
| <a id="dep-rule-r16"></a>`dexie`는 `apps/web/src/shared/outbox`와 `shared/api`의 캐시 persister만 import한다 | `dexie-only-in-storage` | `pixel-forge/vite.config.ts`의 zustand import 제한과 같은 방식 |
| <a id="dep-rule-r17"></a>source 파일은 600줄, 웹 `ui/*.tsx`는 400줄을 넘지 않는다. 기준선 파일을 두지 않는다 | `tools/arch-check` `max-file-lines`, `max-component-size` | `oqa/.agent-packs.yaml`, `kino/tools/arch-check/config.ts` |
| <a id="dep-rule-r18"></a>생성물은 생성기로만 만든다 | `bun run gen:check`(바이트 비교) | oqa의 후회(Main이 전달), `kino/package.json` `outputs:check` |
| <a id="dep-rule-r19"></a>화면 문구는 `apps/web/messages/ko/*.json`에만 있고 Paraglide JS가 컴파일한 메시지 함수(`m.day_add()`)로 읽는다. 금지어가 없다 | tsc(없는 키와 빠진 매개변수는 compile되지 않는다), `bun run i18n:check`(컴파일러가 삼키는 경고, 파일 목록, 중괄호, 안 쓰는 문구), `tools/arch-check` `no-raw-korean`, `copy-denylist` | `oqa/tools/arch-check/rules-i18n.ts`, `kino/docs/agents/architecture-frontend.md` §5, `docs/design/system/copy.md` |
| <a id="dep-rule-r20"></a>화면의 상호작용은 `apps/web/src/shared/ui`의 component로만 한다. pages, widgets, features, entities, app은 생 `<button>`, `<input>`, `<select>`, `<textarea>`, `<a>`와 `onClick`을 쓰지 않는다 | `tools/arch-check` `interaction-via-shared-ui` | `docs/design/decisions.md`의 "컴포넌트의 바탕" 결정, `docs/design/system/components.md` |

## 3.4 배포 리소스와 무료 한도

| 리소스 | 이름 | 쓰임 | 한도(2026-11-24 무료 요금제) `[확인]` |
| --- | --- | --- | --- |
| <a id="deploy-resource-r01"></a>Worker | `nabom-log`(운영. `nabom.chorok.day`), `nabom-log-dev`(dev. workers.dev) | 정적 에셋(SPA), `/v1/*`, `/api/auth/*`, `/mcp`, `scheduled`, Workflow class | 하루 100,000 요청, 호출당 CPU 10 ms. 정적 에셋 요청은 무료 |
| <a id="deploy-resource-r02"></a>D1 | `nabom-log`(운영), `nabom-log-dev`(dev) | better-auth 표, journal, idempotency 기록, projection, 초대, 제보 | DB당 500 MB, 하루 쓰기 100,000행, 호출당 query 50개, Time Travel 7일 |
| <a id="deploy-resource-r03"></a>R2 | `nabom-log-media`(운영), `nabom-log-media-dev`(dev) | 사진, 백업, 제보 스크린샷. 공개하지 않는다 | 10 GB-월, egress 무료 |
| <a id="deploy-resource-r04"></a>Workflows | `FileFeedback`, `BuildExport`, `ApplyImport`, `RebuildProjections`, `PurgeAccount` | `pending`으로 답한 일을 끝낸다 | 하루 3,000 step, 상태 보존 3일 |
| <a id="deploy-resource-r05"></a>Cron Trigger | 하루 1회 | 붙이지 않은 업로드 정리, 보존 기간이 지난 idempotency 기록 지우기, 끝나지 않은 작업 행(제보, 내보내기, 가져오기, 계정 삭제) 다시 시작, 주간 백업·재생 비교 | 계정당 5개 |
| <a id="deploy-resource-r06"></a>Secret | `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `OPERATOR_EMAILS`, `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY`, `LINK_SIGNING_KEY`, `LOG_HASH_KEY` | `OPERATOR_EMAILS`는 이메일이라 설정 파일에 적지 않고 secret으로 넣는다 | 코드 배포가 secret을 건드리지 않는다(`eevee/packages/deploy/README.md`) |
| <a id="deploy-resource-r07"></a>Var | `PUBLIC_BASE_URL`, `GITHUB_REPO`, `APP_BUILD` | 공개 값만. 운영의 `PUBLIC_BASE_URL`은 `https://nabom.chorok.day`다 | — |

## 3.4 실행과 배포 환경

| 환경 | 주소 | Worker와 D1 | 웹 앱 | 띄우거나 배포하는 명령 |
| --- | --- | --- | --- | --- |
| <a id="deploy-env-r01"></a>로컬 | 웹 `http://localhost:5173`, API `http://localhost:5175` | `vp dev`가 띄운 workerd와 로컬 D1 `[INFERENCE: 로컬 D1의 자리는 확인하지 않았다]`. 루트 `.env`를 `apps/api/.dev.vars`로 링크해 읽는다 | 웹 dev server가 `/v1`과 `/api`를 API(5175)로 proxy한다 | `bun run dev`(API), `bun run dev:web`(웹) |
| <a id="deploy-env-r02"></a>dev | `nabom-log-dev.<subdomain>.workers.dev` | `nabom-log-dev`, D1 `nabom-log-dev` | 싣지 않는다. 에셋은 `apps/api/public`뿐이다 | `bun run deploy:dev` |
| <a id="deploy-env-r03"></a>운영 | `https://nabom.chorok.day`(custom domain. workers.dev는 끈다) | `nabom-log`, D1 `nabom-log` | `apps/web/dist`. SPA fallback이고 `/v1/*`, `/api/*`, `/mcp`는 Worker가 먼저 받는다 | `bun run deploy:prod` |

## 3.5 구조별 받치는 기능

| 구조 | 받치는 기능(canon change) |
| --- | --- |
| <a id="struct-feat-r01"></a>journal + projection | schedule-status(옮김 흔적, 미룸 취소), cloud-sync, backup-export, backup-restore, 전 기능의 "모든 변경은 기록" |
| <a id="struct-feat-r02"></a>옮김 link와 chain | schedule-status, someday-list, plan-suggest, growth-stats(다시 챙긴 일) |
| <a id="struct-feat-r03"></a>반복 규칙 + 회차 override | monthly-repeat, schedule-status(회차 하나 미루기) |
| <a id="struct-feat-r04"></a>루틴 회차(요일 이력)와 쉬는 기간 | routine-check, routine-manage, extra-sticker, growth-stats(루틴 성취) |
| <a id="struct-feat-r05"></a>달력 날짜와 기록 시각의 분리 | 전 기능의 소급 기록, growth-stats, month-banner |
| <a id="struct-feat-r06"></a>command outbox(Dexie) + idempotency key | cloud-sync, pwa-install(오프라인에서 적기) |
| <a id="struct-feat-r07"></a>port의 spec → 세 표면 | 전 기능의 API. journey의 CLI·MCP 운영 |
| <a id="struct-feat-r08"></a>R2 사진 경로 | day-photo, moments-gallery, calendar-month(사진 표시) |
| <a id="struct-feat-r09"></a>`pending` outcome + Workflows | feedback-report, backup-export, backup-restore |
| <a id="struct-feat-r10"></a>better-auth + 초대 | google-login |
| <a id="struct-feat-r11"></a>service worker + manifest | pwa-install |
| <a id="struct-feat-r12"></a>메시지 카탈로그 + 금지어 검사 | 전 화면의 문구, onboarding-empty |
| <a id="struct-feat-r13"></a>`shared/ui`: `react-aria-components`의 동작과 stationery token의 모양 | 전 화면의 상호작용 |

## 3.5 모듈별 기능과 구조

| module | canon change | 받치는 구조 |
| --- | --- | --- |
| <a id="mod-struct-r01"></a>`schedule` | schedule-crud, monthly-repeat, schedule-status, someday-list, plan-suggest | journal, 옮김 link, 반복 규칙, outbox |
| <a id="mod-struct-r02"></a>`routine` | routine-check, routine-manage, extra-sticker | journal, 루틴 회차, 쉬는 기간 |
| <a id="mod-struct-r03"></a>`record` | day-mood, day-diary, day-photo, calendar-month, empty-entry-rule | journal, R2 사진 경로 |
| <a id="mod-struct-r04"></a>`insight` | month-banner, growth-stats, moments-gallery | domain 지표 함수, plugin들이 `InsightSources` slot에 내는 사실 |
| <a id="mod-struct-r05"></a>`data` | backup-export, backup-restore, onboarding-empty | journal 읽기, `Restorers` slot, `pending` outcome, iCalendar adapter |
| <a id="mod-struct-r06"></a>`account` | google-login, cloud-sync | better-auth, 초대, 사람마다의 route(기록이 계정에 묶인다). cloud-sync의 pull은 `data`의 `events.summarize`가, push는 웹의 outbox가 한다(4.6) |
| <a id="mod-struct-r07"></a>`app` | pwa-install, feedback-report | service worker, GitHub adapter, Workflows |

## 4.1 effectrum 채택과 미검증 범위

| 구분 | effectrum에서 따르는 것 | 아직 검증되지 않은 것 |
| --- | --- | --- |
| <a id="effectrum-r01"></a>kernel 계약 | Ref, Call, Outcome, Event, Failure, Page 여섯 개의 모양과 보장·비보장 | effectrum의 kernel은 초안이다. idempotency 규칙과 event 소비 규칙만 Lean 모델과 Postgres에서 확인됐다(`effectrum/docs/design/kernel.md` "Checked by the trial") |
| <a id="effectrum-r02"></a>port 선언 | Schema로 쓴 method table 하나에서 service type, 설명, failure 목록이 나온다. 모든 method의 첫 인자는 `Call`. 다르게 가는 것: spec(contract)과 service tag(application)를 나눈다(4.2) | effect 4.1.5에서 compile된 spike다(`effectrum/spikes/module-types`). library는 없다 |
| <a id="effectrum-r03"></a>module 종류 | domain, adapter, bridge, edge | edge의 type 검사는 설계되지 않았다(`effectrum/docs/design/module.md` "Edge modules") |
| <a id="effectrum-r04"></a>조립 | 앱 코드의 값 하나에 module 목록, profile, 선택, commitment를 적는다. 다르게 가는 것: 고른 목록을 setup으로 떼어 서버·웹·CLI가 함께 읽는다 | `defineApp`은 없다(`effectrum/docs/design/composition.md` "Not verified") |
| <a id="effectrum-r05"></a>트랜잭션 | module 둘에 걸친 트랜잭션은 없다. published port는 스스로 commit한다 | Saga는 모델만 있다. 나봄로그 v1은 saga를 쓰지 않는다 |

## 4.1 kernel 계약 여섯 개

| 계약 | 모양 | 보장 | 비보장 |
| --- | --- | --- | --- |
| <a id="kernel-contract-r01"></a>Ref | id는 `<prefix>_<UUIDv7>`. `EntityRef { kind, id, route }`. `route`는 그 기록의 주인(사람)이다 | id와 route는 바뀌지 않는다. 순서와 원자성은 한 route 안에서 성립한다 | route 사이의 순서 |
| <a id="kernel-contract-r02"></a>Call | `{ principal, requestId, idempotencyKey? }`. published port의 모든 method가 첫 인자로 받는다. key는 UUIDv7이고, Workflow가 만든 key만 그 뒤에 `/<suffix>`가 붙는다(4.2) | 같은 principal·port·method·key의 command가 commit됐으면 저장된 결과를 돌려준다. 같은 key에 다른 입력은 거절한다. 보존 기간이 지난 key는 다시 실행하지 않고 거절한다 | 역할·권한은 principal에 없다. `Authorizer`가 정한다 |
| <a id="kernel-contract-r03"></a>Outcome | `done(value)` 또는 `pending(handle)` | handle은 보존 기간 동안 읽힌다 | 끝나는 시각 |
| <a id="kernel-contract-r04"></a>Event | `{ id, type, subject: EntityRef, occurredAt, recordedAt, actor, schemaVersion, data }`. `type`은 `<module>/<Name>` | command와 같은 트랜잭션에 기록된다. 한 route 안에서 순서가 있다. Schema는 더하기만 한다 | route 사이의 순서 |
| <a id="kernel-contract-r05"></a>Failure | code 표 `{ code, condition, retryable, meaning, fix }`와 tagged error → code registry | 예상한 실패는 code 하나에 대응한다. defect는 `INTERNAL`이 되고 원인은 로그에만 남는다 | 전송별 status(edge가 정한다) |
| <a id="kernel-contract-r06"></a>Page | `PageRequest { cursor?, limit }`, `Page<A> { items, nextCursor? }` | cursor는 그것을 만든 query에 묶인다 | 정확한 총계 |

## 4.1 모듈 목록과 소유 범위

| module | 종류 | published port | 필요한 것 | 소유하는 표 |
| --- | --- | --- | --- | --- |
| <a id="module-r01"></a>`schedule` | domain | `schedule/Schedule` | SQL facade, `Authorizer` | 계획 항목, 반복, 회차 override, 옮김 link |
| <a id="module-r02"></a>`routine` | domain | `routine/Routines` | SQL facade, `Authorizer` | 루틴, 스티커, 쉬는 기간 |
| <a id="module-r03"></a>`record` | domain | `record/Days` | SQL facade, `Authorizer`, `Blobs` | 하루 기록, 사진, 감정 목록 |
| <a id="module-r04"></a>`insight` | domain | `insight/Insight` | `InsightSources` slot(연다) | 없음 |
| <a id="module-r05"></a>`data` | domain | `data/Data`(내보내기, 가져오기, 동기화의 `events.summarize`) | `JournalReader`(한 사람의 head와 `seq` 범위 읽기), `Restorers` slot(연다), `Blobs`, `Jobs`, `data/CalendarWriter` | 내보내기·가져오기 작업 |
| <a id="module-r06"></a>`account` | domain | `account/Account`, kernel의 `Authenticator`·`Authorizer` | SQL facade, `account/Sessions` | 초대, 프로필 |
| <a id="module-r07"></a>`app` | domain | `app/App` | SQL facade, `Blobs`, `Jobs`, `app/IssueTracker` | 제보 |
| <a id="module-r08"></a>`sql-d1` | adapter(platform) | SQL client(읽기는 `drizzle-orm/effect-d1`, 원자적 쓰기는 `@effect/sql-d1`의 `D1Client.batch`), `JournalReader` | D1 binding | — |
| <a id="module-r09"></a>`blobs-r2` | adapter(platform) | `Blobs` | R2 binding | — |
| <a id="module-r10"></a>`runtime-cloudflare` | adapter(platform) | `Jobs`, `Scheduler` | Workflows binding, Cron | — |
| <a id="module-r11"></a>`account-better-auth` | adapter(`account`을 섬김) | `account/Sessions` | D1 binding(composition root가 넘긴다. `sql-d1`을 import하지 않는다), 초대 확인 함수 | `auth_*` |
| <a id="module-r12"></a>`app-issues-github` | adapter(`app`을 섬김) | `app/IssueTracker` | fetch | — |
| <a id="module-r13"></a>`data-ics` | adapter(`data`를 섬김) | `data/CalendarWriter` | — | — |
| <a id="module-r14"></a>`edge-http`, `edge-mcp` | edge | — | 모든 published port, `Authenticator` | — |

## 4.1 plugin 선언 칸

| 칸 | plugin이 적는 것 | 선언하는 곳 | 조립과 kernel이 하는 일 |
| --- | --- | --- | --- |
| <a id="plugin-field-r01"></a>`id`, `options` | 이름, setup에서 받는 값 | `application/src/<id>/plugin.ts`. option의 Schema는 contract | setup의 key와 맞는지 본다 |
| <a id="plugin-field-r02"></a>`ports` | published port의 spec(collection, operation, query registry. 계약의 leaf)과 구현(`prepare`, `body`) | spec은 `contract/src/<id>.ts`, 구현은 `application/src/<id>/` | port wrapper로 감싸 제공한다. edge와 CLI가 spec을 접어 HTTP route, CLI 명령, MCP tool, OpenAPI를 만든다 |
| <a id="plugin-field-r03"></a>`needs` | 필요한 하나짜리 port | `plugin.ts` | provider가 정확히 하나인지 본다 |
| <a id="plugin-field-r04"></a>`events` | journal event의 종류와 payload Schema | `domain/src/<id>/events.ts` | event registry에 넣는다. `type`은 `<id>/`로 시작한다 |
| <a id="plugin-field-r05"></a>`projections` | event → 표 변경(`evolve`) | 규칙은 `domain/src/<id>/`, SQL은 `adapters/src/sql-d1/<id>/` | commit batch와 재생에서 부른다 |
| <a id="plugin-field-r06"></a>`tables` | 소유하는 표의 이름과 사람을 가리키는 열 | drizzle 정의는 `adapters/src/sql-d1/schema/<id>.ts` | drizzle의 schema 목록과 migration에 넣는다. 계정 삭제가 지울 범위를 여기서 안다 |
| <a id="plugin-field-r07"></a>`failures` | failure code | `contract/src/<id>.ts` | registry에 넣는다. code → status 표가 빠짐없는지 본다 |
| <a id="plugin-field-r08"></a>`scopes` | 동기화 scope, event → scope 대응 | `contract/src/<id>.ts` | `events.summarize`가 쓴다 |
| <a id="plugin-field-r09"></a>`jobs` | Workflow와 주기 일 | `application/src/<id>/jobs/` | `Jobs`와 `Scheduler`에 건다 |
| <a id="plugin-field-r10"></a>`slots`, `contributes` | 여는 slot, 다른 slot에 내는 것 | slot의 type은 `application/src/ports` | slot마다 낸 것을 모아 service 하나로 제공한다 |
| <a id="plugin-field-r11"></a>웹 plugin | 화면(route), 탭, 하루 sheet의 구역, 달력의 층, 메시지 namespace | `apps/web/src/app/plugins.ts`와 그 subject의 FSD slice | route tree와 화면의 slot을 채운다 |

## 4.1 plugin slot 목록

| slot | 여는 쪽 | 내는 plugin | 내는 것 |
| --- | --- | --- | --- |
| <a id="plugin-slot-r01"></a>`InsightSources` | `insight` | `schedule`, `routine`, `record` | 기간의 사실: 계획과 결과, 스티커, 하루에 남은 기록. 지표 함수는 사실의 종류만 알고 plugin을 모른다 |
| <a id="plugin-slot-r02"></a>`Restorers` | `data` | `schedule`, `routine`, `record` | 번들에서 자기 event를 다시 넣는 `restore` command |
| <a id="plugin-slot-r03"></a>하루 sheet의 구역, 달력의 층 | 웹의 `shared/plugin` | 각 웹 plugin | 화면 조각 |

## 4.1 plugin별 구성과 끄기 여부

| plugin | 끌 수 있나 | port | event | 표 | 뒤에서 도는 일 | slot | 화면 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| <a id="plugin-cap-r01"></a>`account` | 못 끈다. kernel이 요구하는 `Authenticator`·`Authorizer`를 낸다 | `account/Account` | 없음 | `invites`, 프로필 | 계정 삭제(`PurgeAccount`) | — | 로그인, 초대(운영자), 설정의 계정 |
| <a id="plugin-cap-r02"></a>`data` | 못 끈다. 웹의 동기화가 `events.summarize`를 요구한다 | `data/Data` | `data/BundleImported` | `jobs` | `BuildExport`, `ApplyImport`, 주간 백업, `RebuildProjections` | `Restorers`를 연다 | 설정의 내보내기·가져오기, 빈 화면의 가져오기 |
| <a id="plugin-cap-r03"></a>`schedule` | 끈다 | `schedule/Schedule` | `schedule/*` | `plan_items`, `series`, `occurrence_overrides`, `move_links` | — | 두 slot에 낸다 | 하루의 일정, 미룸 sheet, 언젠가, 추천 카드 |
| <a id="plugin-cap-r04"></a>`routine` | 끈다 | `routine/Routines` | `routine/*` | `routines`, `stickers`, `rest_periods` | — | 두 slot에 낸다 | 루틴 줄, 루틴 관리, 쉬는 날 |
| <a id="plugin-cap-r05"></a>`record` | 끈다 | `record/Days` | `record/*` | `day_entries`, `photos`, `moods`, `uploads` | 붙이지 않은 업로드 정리 | 두 slot에 낸다 | 하루 sheet의 감정·한 줄·일기·사진 |
| <a id="plugin-cap-r06"></a>`insight` | 끈다 | `insight/Insight` | 없음 | 없음 | — | `InsightSources`를 연다 | 달 아래 한 줄, 성장, 순간, 이 달의 한 장 |
| <a id="plugin-cap-r07"></a>`app` | 끈다 | `app/App` | 없음 | `feedback` | `FileFeedback`, 끝나지 않은 제보 다시 시작 | — | 설치 안내, 제보, 내가 보낸 제안 |

## 4.1 routine plugin을 끌 때 빠지는 것

| 빠지는 것 | 어떻게 |
| --- | --- |
| <a id="routine-disable-r01"></a>HTTP `/v1/routines`·`/v1/stickers`·`/v1/rest-periods`, CLI `nabom routine …`·`nabom sticker …`·`nabom rest-period …`, MCP tool `routine`, OpenAPI와 `/v1/operations`의 그 항목 | 접을 spec이 없다. 생성물을 다시 만든다 |
| <a id="routine-disable-r02"></a>`routine/*` event | 새로 쓰이지 않는다. 이미 쓴 event는 journal에 남고 내보내기에 담긴다. 접지 않는다(4.3) |
| <a id="routine-disable-r03"></a>`routines`, `stickers`, `rest_periods` 표 | 갱신되지 않는다. 지우지 않는다(migration은 더하기만 한다). 처음부터 꺼져 있었으면 표가 없다 |
| <a id="routine-disable-r04"></a>달력의 루틴 스티커, 보너스 `more`, 루틴 성취 | `InsightSources`에 `routine`이 내는 사실이 없다. `insight`의 코드는 바뀌지 않는다 |
| <a id="routine-disable-r05"></a>루틴 줄, 루틴 관리, 쉬는 날 화면 | 웹 plugin이 없다. 달력과 하루 sheet의 slot에서 그 조각이 빠진다 |
| <a id="routine-disable-r06"></a>동기화 scope `routine:*` | `events.summarize`가 내지 않는다 |
| <a id="routine-disable-r07"></a>가져오기 | `Restorers`에 `routine`이 없다. 번들의 routine event는 미리보기에서 "들어오지 않는 기록"으로 세고 건너뛴다 |
| <a id="routine-disable-r08"></a>canon | routine-check, routine-manage, extra-sticker가 이 제품에 없다 |

## 4.2 operation과 HTTP 대응

| operation | HTTP |
| --- | --- |
| <a id="op-http-r01"></a>`list` | `GET /v1/{collection}?limit=…&cursor=…`. 조건이 있으면 `QUERY`에 같은 URL과 body `{ where, sort, include }`. 답은 둘 다 `{ items, nextCursor? }` |
| <a id="op-http-r02"></a>`get` | `GET /v1/{collection}/{id}` |
| <a id="op-http-r03"></a>`create`, `update`, `delete` | `POST /v1/{collection}`, `PATCH`와 `DELETE /v1/{collection}/{id}` |
| <a id="op-http-r04"></a>읽는 action | body가 있으면 `QUERY /v1/{collection}/{verb}`나 `…/{id}/{verb}`, 없으면 `GET` |
| <a id="op-http-r05"></a>바꾸는 action | 같은 경로에 `POST` |
| <a id="op-http-r06"></a>resource가 없는 operation | 뿌리에 둔다: `GET /v1/whoami`, `GET /v1/status`, `QUERY /v1/insights` |

## 4.2 HTTP·CLI·MCP 세 표면 대응

| 구분 | HTTP | CLI | MCP |
| --- | --- | --- | --- |
| <a id="surface-r01"></a>이름 | 위 표. plugin 이름은 경로에 없다 | `nabom <noun> <verb>`. 명사는 단수(`nabom plan-item move`) | plugin마다 tool 하나. `{ op: "plan-items.move", args }` |
| <a id="surface-r02"></a>item의 id | 경로의 `{id}` | operand | `args.id` |
| <a id="surface-r03"></a>조건(`where`, `sort`, `include`) | QUERY의 JSON body | `--filter`, `--sort`, `--include` 또는 `--input` 문서 | `args`의 같은 필드 |
| <a id="surface-r04"></a>`limit`, `cursor` | URL parameter. body에 넣지 않는다 | `--limit`, `--cursor`. `--input`에 넣지 않는다 | `args.limit`, `args.cursor` |
| <a id="surface-r05"></a>쓰기의 입력과 key | JSON body. `Idempotency-Key` header | option·operand 또는 `--input`. `--operation` | `args`. `args.idempotencyKey` |
| <a id="surface-r06"></a>출력 | `{ ok, data, meta }`. `meta`는 `requestId`, `schemaVersion`, `next?`, `warnings?`. 목록의 `data`는 `{ items, nextCursor? }` | atip envelope 그대로(`contract: "atip/1"`, `contractVersion: "1.6"`). 다음 page는 `meta.page.nextCursor` | HTTP와 같은 문서 |
| <a id="surface-r07"></a>발견 | `/v1/openapi.json`, `/v1/operations`. QUERY 응답의 `Accept-Query` | `nabom schema --json` | `server/discover`, `tools/list` |
| <a id="surface-r08"></a>검사 | 생성한 OpenAPI와 체크인된 파일 대조 | `atip check --level L1 --contract 1.6`, 생성한 `docs/cli/nabom.cli.json` 대조 | 같은 spec의 fold라 두 번째 schema가 없다 |

## 4.2 plugin별 collection과 operation

| plugin | collection과 뿌리의 operation |
| --- | --- |
| <a id="plugin-col-r01"></a>`schedule` | `plan-items`, `plan-series`, `occurrences`(`/v1/plan-series/{id}/occurrences/{date}`) |
| <a id="plugin-col-r02"></a>`routine` | `routines`, `stickers`, `rest-periods` |
| <a id="plugin-col-r03"></a>`record` | `days`, `photos`, `moods` |
| <a id="plugin-col-r04"></a>`insight` | 없음. 뿌리의 `QUERY /v1/insights` |
| <a id="plugin-col-r05"></a>`data` | `events`(동기화의 `summarize`), `exports`, `imports` |
| <a id="plugin-col-r06"></a>`account` | `members`, `invites`, 뿌리의 `GET /v1/whoami` |
| <a id="plugin-col-r07"></a>`app` | `feedback-reports`, 뿌리의 `GET /v1/status` |

## 4.2 오류 코드와 HTTP·outbox 대응

| effectrum 초안의 kernel code | 나봄로그의 code(atip) | HTTP | outbox가 하는 일 |
| --- | --- | --- | --- |
| <a id="failure-code-r01"></a>`invalid_input` | `INPUT_INVALID`(400. idempotency key의 형식과 앞선 시각도 여기다), `QUERY_INVALID`(읽기의 조건. 422) | 400, 422 | 반영하지 못한 기록으로 옮긴다. 읽기는 outbox에 없다 |
| <a id="failure-code-r02"></a>`unauthenticated` | `AUTH_REQUIRED`, `AUTH_EXPIRED` | 401 | 멈추고 로그인으로 보낸다. 버리지 않는다 |
| <a id="failure-code-r03"></a>`forbidden` | `ACCESS_DENIED`, `MEMBER_DENIED` | 403 | 멈춘다 |
| <a id="failure-code-r04"></a>`not_found` | `<SUBJECT>_NOT_FOUND` | 404 | 반영하지 못한 기록으로 옮긴다 |
| <a id="failure-code-r05"></a>`conflict` | `<SUBJECT>_CONFLICT` | 409 | 반영하지 못한 기록으로 옮기고 조회를 다시 읽는다 |
| <a id="failure-code-r06"></a>`idempotency_mismatch` | `OPERATION_REUSED`(atip core) | 409 | 반영하지 못한 기록으로 옮긴다 |
| <a id="failure-code-r07"></a>(없음) | `OPERATION_EXPIRED`(보존 기간이 지난 key. condition `EXPIRED`) | 409 | 반영하지 못한 기록으로 옮긴다. 같은 key로 다시 보내지 않는다. 다시 하려면 본인이 새 command로 한다 |
| <a id="failure-code-r08"></a>`rate_limited`, `unavailable` | `<SUBJECT>_UNAVAILABLE`(일시 장애. `FEEDBACK_UNAVAILABLE`도 여기다) | 503 + `Retry-After` | 그대로 두고 다시 보낸다 |
| <a id="failure-code-r09"></a>(없음) | `FEEDBACK_COUNT_TOO_LARGE`(한 사람이 하루에 제보 100건을 넘김. 하루는 프로필 시간대의 달력 하루. condition `TOO_LARGE`, retryable 아님) | 429. `Retry-After`를 싣지 않는다 | 반영하지 못한 기록으로 옮긴다. 다시 보내지 않는다 |
| <a id="failure-code-r10"></a>`outcome_unknown` | `STORE_FAILED`(retryable) | 500 | 같은 key로 다시 보낸다. 서버가 한 번만 적용한다 |
| <a id="failure-code-r11"></a>`internal` | `INTERNAL` | 500 | 그대로 둔다 |
| <a id="failure-code-r12"></a>(없음) | `CLIENT_UNSUPPORTED` | 422 | 멈추고 앱 갱신을 안내한다 |

## 4.2 멱등성 키 규칙

| 항목 | 규칙 | 어기면 |
| --- | --- | --- |
| <a id="idempotency-r01"></a>누가 만드나 | command를 만드는 쪽(웹의 outbox, CLI, agent)이 command마다 하나를 만들고 재시도에 그대로 쓴다. 서버가 대신 만들지 않는다 | — |
| <a id="idempotency-r02"></a>형식 | UUIDv7(RFC 9562 `[기억]`)의 소문자 36자. contract의 Schema `IdempotencyKey` 하나가 세 표면에서 검사한다 | 없거나 형식이 아니면 `INPUT_INVALID`(400). `field`는 `Idempotency-Key`, `--operation`, `/idempotencyKey` |
| <a id="idempotency-r03"></a>앞선 시각 | key의 앞 48 bit가 만든 시각(ms)이다. port wrapper가 `Clock`과 견준다. 서버보다 24시간 넘게 앞서면 받지 않는다 | `INPUT_INVALID`(400). hint가 기기의 시각을 확인하라고 말한다 |
| <a id="idempotency-r04"></a>만료 | 저장된 기록이 없고 key의 시각이 89일보다 오래됐으면 실행하지 않는다 | `OPERATION_EXPIRED`(409). 같은 key로 다시 보내지 않는다 |
| <a id="idempotency-r05"></a>보존 | 기록은 commit부터 90일 둔다. Cron이 지난 것을 지운다(4.5) | — |
| <a id="idempotency-r06"></a>내부 key | Workflow의 step은 `<UUIDv7>/<suffix>`를 쓴다(작업 id의 UUIDv7과 step 이름. 가져오기는 `imports.apply`의 key와 plugin id). 표면은 suffix가 붙은 key를 받지 않는다. 시각은 앞 36자에서 읽는다 | 표면에서 오면 `INPUT_INVALID` |

## 4.3 journal과 projection 보장

| 항목 | 보장 |
| --- | --- |
| <a id="journal-guar-r01"></a>순서 | 사람별 `seq` 전순서. command 하나가 낸 event는 연속한 `seq`를 받는다 |
| <a id="journal-guar-r02"></a>원자성 | command 하나의 event, idempotency 기록, projection 변경이 D1 batch 하나에 들어간다. D1의 batch는 트랜잭션이다 `[확인: https://developers.cloudflare.com/d1/worker-api/d1-database/]` |
| <a id="journal-guar-r03"></a>불변 | 쓴 event는 바뀌지 않는다. DB trigger가 `UPDATE`와 `DELETE`를 막는다. 예외는 둘이고 둘 다 표에 남긴 표식이 있어야 통과한다: "완전히 지우기"가 payload를 비우는 `UPDATE`, 계정 삭제가 그 사람의 행을 지우는 `DELETE`([0004](adr/0004-journal-and-projections.md)) |
| <a id="journal-guar-r04"></a>버전 | `schemaVersion` 정수. 필드는 더하기만 한다. 뜻이 바뀌면 새 `type`을 만든다 |
| <a id="journal-guar-r05"></a>재현 | module마다 "쓰기 때 적용한 projection = journal 전체를 접은 projection" test가 있다. 주 1회 실제 data로도 비교한다 |

## 4.3 commit된 사실과 반응

| 사실 | 반응 | 어떻게 받나 | 전달과 순서 | 실패하면 |
| --- | --- | --- | --- | --- |
| <a id="event-react-r01"></a>journal event | 그 plugin의 projection | 같은 commit batch | 정확히 한 번, `seq` 순 | command 전체가 되돌아간다 |
| <a id="event-react-r02"></a>journal event | 다른 기기의 화면 | `QUERY /v1/events/summarize`를 기기가 당긴다(마지막으로 본 `seq` 뒤를 scope로 묶은 것). event → scope 대응은 plugin의 `scopes` | at-least-once. 같은 scope를 다시 읽어도 해가 없다 | 다음에 당길 때 |
| <a id="event-react-r03"></a>journal event | 내보내기, 주간 백업 | `JournalReader`로 `seq` 범위를 읽는다 | `seq` 순 | Workflow가 다시 한다 |
| <a id="event-react-r04"></a>journal event | 재생 비교, `RebuildProjections` | 처음부터 다시 접는다 | `seq` 순 | Workflow가 다시 한다. 켠 plugin의 모르는 `type`이면 멈춘다 |
| <a id="event-react-r05"></a>journal event | 기기의 낙관적 화면 | 같은 `evolve`를 기기에서 돈다 | — | 서버의 답으로 덮는다 |
| <a id="event-react-r06"></a>제보 행 | `FileFeedback` → GitHub issue | command가 행을 commit한 뒤 `Jobs.start`. 시작을 놓치면 Cron이 끝나지 않은 행을 다시 시작한다 | at-least-once. marker로 한 번만 만든다 | Workflow가 다시 한다. 그래도 안 되면 하루 뒤 Cron |
| <a id="event-react-r07"></a>내보내기·가져오기·계정 삭제의 작업 행 | `BuildExport`, 가져오기 적용, `PurgeAccount` | 같다 | at-least-once. step마다 idempotency key | 같다 |
| <a id="event-react-r08"></a>업로드 행 | 붙이지 않은 업로드 정리 | Cron이 행을 읽는다 | — | 다음 날 |

## 4.4 도메인 aggregate와 불변식

| context | aggregate | 키 | 지키는 불변식 | 판단할 때 경계 밖에서 읽는 것 |
| --- | --- | --- | --- | --- |
| <a id="aggregate-r01"></a>`schedule` | 옮김 chain. 옮기지 않은 항목은 길이 1인 chain이다 | `chainRoot` | 열린 항목은 끝 하나다. 끝만 함이나 안함이 된다. 미룸 취소는 끝이 안함일 때 chain 전체를 되돌린다. 한 chain은 분모에 한 번만 들어간다 | 뿌리가 회차면 그 반복 |
| <a id="aggregate-r02"></a>`schedule` | 반복(규칙과 회차 override) | `seriesId` | override의 키는 규칙이 만든 원래 날짜다. 한 회차에 결과는 하나다. 제외한 회차에는 결과도 옮김도 없다. 규칙을 바꿔도 기록된 override는 남는다 | — |
| <a id="aggregate-r03"></a>`routine` | 루틴 목록(사람마다 하나) | 사람 | 이름은 8자 이하다. 순서는 겹치지 않는다. 보관한 루틴의 지난 스티커는 남는다. 요일 변경과 보관은 오늘이나 내일부터만 적용되고 지난 날의 회차는 바뀌지 않는다 | 오늘 그 루틴의 스티커 |
| <a id="aggregate-r04"></a>`routine` | 루틴의 하루 | `(routineId, date)` | 스티커는 하나다. 종류는 붙이는 순간에 정해지고 뒤에 바뀌지 않는다: 회차가 있으면 `planned`, 없으면 `more` | 그날에 적용되는 요일, 보관이 시작된 날, 쉬는 기간 |
| <a id="aggregate-r05"></a>`routine` | 쉬는 기간 | `restId` | `from`은 `to`보다 늦지 않다. 오늘부터만 정하고 스티커가 붙은 날을 포함하지 않는다. 끝을 정하지 않으면 다시 볼 날이 있다. 앱이 스스로 끝내지 않는다 | 그 기간의 스티커 |
| <a id="aggregate-r06"></a>`record` | 하루 | `LocalDate` | 대표 감정은 하나다. 사진은 몇 장이든 붙는다. 붙이는 사진은 그 사람이 올린 것이고 한 사진은 한 날에만 붙는다 | 감정 목록, 업로드 |
| <a id="aggregate-r07"></a>`record` | 감정 목록(사람마다 하나) | 사람 | 감정의 id는 바뀌지 않는다. 숨겨도 지난 기록에서 보인다 | — |
| <a id="aggregate-r08"></a>`insight` | 없다(상태가 없다) | — | 같은 사실에서 같은 숫자가 나온다. 한 일이 분모와 보너스에 함께 들지 않는다. 숫자를 저장하지 않고 볼 때마다 계산한다 | `InsightSources` |
| <a id="aggregate-r09"></a>`data` | 가져오기 작업 | 작업 id | 미리보기의 digest와 같을 때만 적용한다. 같은 event id는 한 번만 들어온다 | journal, `Restorers` |
| <a id="aggregate-r10"></a>`account` | 초대와 member | 이메일, user id | verified 이메일이 초대에 있거나 `OPERATOR_EMAILS`에 있을 때만 가입한다. 초대도 없고 운영자 목록에도 없으면 다음 요청부터 거절한다(4.7) | better-auth의 session |
| <a id="aggregate-r11"></a>`app` | 제보 | 제보 id | 제보 하나에 issue 하나다. 사용자에게 보이는 한도는 없고 서버 안전장치만 있다(한 사람 하루 100건. 4.9). 자동 첨부에 자유 글이 없다 | 프로필의 시간대 |

## 4.4 일정 상태 값

| 값 | 뜻 |
| --- | --- |
| <a id="item-status-r01"></a>`LocalDate` | `YYYY-MM-DD`. 시간대 없는 달력 날짜 |
| <a id="item-status-r02"></a>`Zone` | IANA 시간대. 프로필의 기본값(`Asia/Seoul`) |
| <a id="item-status-r03"></a>`Instant` | UTC 시각 |
| <a id="item-status-r04"></a>`OccurrenceRef` | `{ seriesId, originalDate }`. 회차의 불변 키(iCalendar의 RECURRENCE-ID와 같은 구실) |
| <a id="item-status-r05"></a>`Placement` | `{ kind: "date", on }` 또는 `{ kind: "someday" }` |

## 4.4 날짜와 시각 필드 규칙

| 필드 | 규칙 |
| --- | --- |
| <a id="time-field-r01"></a>감정 | 하루에 대표 감정 하나. 사람마다 있는 감정 목록의 항목이다 |
| <a id="time-field-r02"></a>한 줄, 일기 | 글. 키 입력마다가 아니라 멈춤 1.5초나 닫을 때 command 하나 |
| <a id="time-field-r03"></a>사진 | 여러 장. 장수의 한도가 없다(4.8) |

## 4.4 지표 정의

| 지표 | 정의 |
| --- | --- |
| <a id="metric-r01"></a>계획한 일 | `P`의 크기 |
| <a id="metric-r02"></a>해냄 | `P` 중 함의 수 |
| <a id="metric-r03"></a>완료율 | 해냄 / (해냄 + 안함). 미룬 일은 원래 날짜의 분모에서 빠지고 목적지에서 센다. 언젠가는 어디에도 들어가지 않는다 |
| <a id="metric-r04"></a>다시 챙긴 일(달 M) | `postponed` link가 하나 이상 있는 chain 중 끝 항목이 함이고 `doneOn`이 M에 드는 chain의 수 |
| <a id="metric-r05"></a>보너스 스티커(달 M) | `doneOn`이 M에 드는 `early`의 수 + `on`이 M에 드는 `more`의 수. `P`와 겹치지 않는다 |
| <a id="metric-r06"></a>루틴 성취 | `asOf`까지(그날 포함)의 회차 중 `planned` 스티커가 붙은 수 / 같은 범위의 회차 수. 회차는 그날에 적용되던 요일로 센다. 보관한 루틴은 보관 전의 회차까지 센다 |
| <a id="metric-r07"></a>기록한 날 | 위 규칙을 통과한 날의 수 |
| <a id="metric-r08"></a>대표 감정 | 최빈값. 감정 기록이 0이면 값도 문구도 없다 |

## 4.5 D1 표 무리와 drizzle schema

| 표 무리 | 누가 쓰나 | drizzle schema | migration |
| --- | --- | --- | --- |
| <a id="table-group-r01"></a>`auth_*` (user, session, account, verification) | better-auth | better-auth CLI가 생성한 파일(`schema/auth.gen.ts`). 손으로 고치지 않는다 | `drizzle-kit generate` |
| <a id="table-group-r02"></a>`journal`, `idempotency`, 표식 표 `erasures`와 `purges` | port wrapper만. 표식 표는 "완전히 지우기"와 계정 삭제만 | 손으로 쓴 표 정의. append-only trigger는 사용자 SQL migration | `drizzle-kit generate`, trigger는 `generate --custom` |
| <a id="table-group-r03"></a>projection (`plan_items`, `series`, `occurrence_overrides`, `move_links`, `routines`, `stickers`, `rest_periods`, `day_entries`, `photos`, `moods`) | 각 plugin의 SQL facade | plugin마다 파일(`schema/<plugin>.ts`). drizzle의 schema 목록은 켠 plugin의 파일이다 | `drizzle-kit generate` |
| <a id="table-group-r04"></a>운영 표 (`invites`, `feedback`, `uploads`, `jobs`) | `account`, `app`, `record`, `data` | module마다 파일 | `drizzle-kit generate` |

## 4.5 D1 제약과 닿는 곳

| 제약 | 값 | 닿는 곳 |
| --- | --- | --- |
| <a id="d1-limit-r01"></a>문장당 bound parameter | 100 | 한 문장에 넣는 행 수를 제한한다(열 10개면 10행). `ApplyImport`와 `RebuildProjections`가 닿는다 |
| <a id="d1-limit-r02"></a>쿼리 시간 | 30초(batch 전체) | `RebuildProjections`를 chunk로 나눈다 |
| <a id="d1-limit-r03"></a>쓰기 행 | 무료 하루 100,000. index도 행으로 센다 | command당 쓰기 행을 index까지 세어 약 15행으로 잡는다(4.12) |
| <a id="d1-limit-r04"></a>행 크기 | 2 MB | 사진은 R2에 있다. 일기 한 편은 닿지 않는다 |
| <a id="d1-limit-r05"></a>DB 하나의 처리량 | 단일 thread | 사람 수가 늘면 먼저 닿는 한도가 아니다. 크기가 먼저다(2.4) |

## 4.5 D1과 Neon + Hyperdrive 비교

| 구분 | D1(지금) | Neon + Hyperdrive(B안) |
| --- | --- | --- |
| <a id="storage-cmp-r01"></a>한 command의 원자성 | batch 하나. 읽기는 batch 밖 | 대화형 트랜잭션과 사람별 advisory lock |
| <a id="storage-cmp-r02"></a>append-only | trigger(안전망) | trigger와 role 권한(경계) |
| <a id="storage-cmp-r03"></a>지연과 CPU | binding 호출. driver가 없다 | Worker → Hyperdrive → Neon. APAC region은 싱가포르와 시드니뿐이다. 유휴 5분 뒤 꺼지고 다음 query에 수백 ms가 든다 |
| <a id="storage-cmp-r04"></a>무료 한도 | DB 500 MB, 쓰기 하루 10만 행 | Neon 1 GB와 월 100 CU-hour, Hyperdrive 하루 10만 query |
| <a id="storage-cmp-r05"></a>복구 | Time Travel 7일 | history 6시간 |
| <a id="storage-cmp-r06"></a>운영 | Cloudflare 한 곳 | 두 곳. secret 하나 더 |
| <a id="storage-cmp-r07"></a>옮길 때 다시 쓰는 것 | — | schema 파일(`sqliteTable` → `pgTable`, JSON 열, 날짜), `sql-d1` adapter를 Postgres adapter로, better-auth의 provider를 `pg`로, journal 옮기기. domain과 application은 그대로다 |

## 4.6 동기화 방향과 계약

| 방향 | 계약 |
| --- | --- |
| <a id="sync-contract-r01"></a>push | outbox가 넣은 순서대로 하나씩 보낸다. 앞 command가 답(성공이나 거절)을 받기 전에 다음을 보내지 않는다. 각 command는 만들 때 정한 idempotency key를 끝까지 쓴다. 여러 개를 한 요청에 싣지 않는다(하루 수백 개라 필요가 없다. 느리다는 측정이 나오면 그때 싣는다) |
| <a id="sync-contract-r02"></a>ack | 성공 envelope의 `meta`에 그 사람의 journal head와 이 command가 건드린 scope가 온다 |
| <a id="sync-contract-r03"></a>읽기 | 그 사람의 읽기에도 성공 envelope의 `meta.head`가 온다. 서버가 읽기 직전에 읽은 journal head라서, 그 읽기는 head까지의 쓰기를 모두 담는다. 기기는 남겨 둔 읽기를 이 head로 비교하고(시계는 쓰지 않는다), 다시 연 앱은 들은 head보다 뒤처진 읽기만 다시 묻는다 |
| <a id="sync-contract-r04"></a>pull | `QUERY /v1/events/summarize`에 `{ "where": { "seq": { "$gt": <마지막으로 본 seq> } }, "groupBy": ["scope"] }` → `{ items: [{ scope, count }] }`와 `meta.head`. event의 내용을 내려보내지 않는다. 웹은 scope에 해당하는 query를 다시 읽는다. `events`의 registry는 v1에 이 모양 하나만 허락한다 |
| <a id="sync-contract-r05"></a>시점 | 앱이 열릴 때, 보일 때, online이 될 때, command 성공 직후. 주기 polling과 WebSocket은 없다 |
| <a id="sync-contract-r06"></a>scope | `schedule:month:YYYY-MM`, `routine:month:YYYY-MM`, `record:month:YYYY-MM`, `schedule:someday`, `routine:list`, `record:moods`, `account:profile`, `app:feedback` |

## 4.6 기기 Dexie 저장소 표

| 표 | 담는 것 | 규칙 |
| --- | --- | --- |
| <a id="client-table-r01"></a>`outbox` | 보낼 command(쓴 사람, operation 이름, 입력, idempotency key) | 넣은 순서로 나간다. `put`은 transaction이 끝난 뒤에만 돌아온다. 로그인한 사람의 DB에 있는 행만 보낸다. 다른 사람은 그 DB를 열지 않는다(4.7의 로그아웃) |
| <a id="client-table-r02"></a>`rejected` | 거절된 command와 그 failure | 앱이 오래됐다는 이유로 지우지 않는다. "반영하지 못한 기록"으로 또뚱이가 보고 지운다. 로그아웃과 초대 취소에서만 같이 지워진다 |
| <a id="client-table-r03"></a>`photos` | 아직 올리지 못한 사진 bytes | 올라가면 지운다(4.8) |
| <a id="client-table-r04"></a>`queryCache` | TanStack Query의 영속 캐시 | 정본이 아니다. 버려도 된다 |

## 4.6 iOS와 Android PWA 차이

| 항목 | iOS(Safari, 홈 화면 앱). journey | Android(Chrome, WebAPK). 또뚱이 | 나봄로그에서 |
| --- | --- | --- | --- |
| <a id="pwa-platform-r01"></a>설치 | 공유 → "홈 화면에 추가". 설치 event가 없다. iOS 26부터 홈 화면에 추가한 사이트는 web app으로 열린다 | `beforeinstallprompt`로 자체 설치 버튼을 둘 수 있다 | 설치 안내만 다르다. Android는 버튼, iOS는 순서 안내 |
| <a id="pwa-platform-r02"></a>Background Sync | 없다 | 있다 | 어느 쪽에도 쓰지 않는다 |
| <a id="pwa-platform-r03"></a>저장소 영속(`persist()`) | 홈 화면 web app인지 같은 heuristic으로 허락한다 | 사용 이력으로 자동 허락한다 | 시작할 때 요청한다. `persisted()`의 결과를 제보의 자동 첨부에 넣는다 |
| <a id="pwa-platform-r04"></a>저장 한도 | origin당 디스크의 60%까지 | 같다 | 가장 큰 것은 올리지 못한 사진이다. 올라가면 지운다 |
| <a id="pwa-platform-r05"></a>7일 삭제 | Safari 탭에만 걸린다. 홈 화면 web app은 자기 사용 일수를 센다 | 해당 없음 | 설치해서 쓰도록 안내한다 |
| <a id="pwa-platform-r06"></a>브라우저와의 저장소 | 홈 화면 앱은 Safari와 분리된 컨테이너다. 추가하는 순간 cookie만 복사된다 | WebAPK은 Chrome을 껍데기로 쓴다 | 로그인은 설치한 앱 안에서 확인한다(4.7) |
| <a id="pwa-platform-r07"></a>파일 입력 | `accept`가 HEIC를 포함하지 않으면 JPEG로 바꿔 넘긴다 | JPEG가 기본이다 | `accept="image/jpeg,image/png"`(4.8) |
| <a id="pwa-platform-r08"></a>백그라운드 | 페이지가 예고 없이 죽을 수 있고 `pagehide`가 오지 않기도 한다 | — | 초안은 닫을 때가 아니라 멈출 때마다 기기에 적는다 |

## 4.6 PWA 결정

| 항목 | 결정 | 근거 |
| --- | --- | --- |
| <a id="pwa-dec-r01"></a>manifest와 icon | PNG 192·512·maskable, `apple-touch-icon` 180 PNG. `display: standalone`. manifest를 정적 파일로 둘지 PWA plugin이 만들지는 증분 0에서 정한다 | 프로토타입 결함 13(blob URL manifest, SVG icon) |
| <a id="pwa-dec-r02"></a>확대 | `user-scalable=no`를 쓰지 않는다 | 프로토타입 결함 15 |
| <a id="pwa-dec-r03"></a>service worker | 앱 shell(해시된 정적 파일)과 사진 bytes의 `GET`만 캐시한다. `/v1/*`의 다른 응답은 route로 잡지 않는다 | Cache API는 GET만 저장한다. 캐시가 둘이면 어느 것이 최신인지 모른다(4.2) |
| <a id="pwa-dec-r04"></a>저장소 | `navigator.storage.persist()`를 요청한다 | `[확인: https://webkit.org/blog/14403/updates-to-storage-policy/]` |
| <a id="pwa-dec-r05"></a>7일 삭제 | Safari의 7일 script 저장소 삭제는 Safari 사용 일수로 세고, 홈 화면 web app은 자기 counter를 갖는다 | `[확인: https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/]` |
| <a id="pwa-dec-r06"></a>알림 | 없다 | `docs/design/decisions.md`의 "알림" 결정 |
| <a id="pwa-dec-r07"></a>빌드 | vite-plus 1.8.0, `@cloudflare/vite-plugin` 1.70.1, `vite-plugin-pwa` 2.0.0이 함께 `vp build`를 통과한다 | 비공개 자료 `05-platform-and-sync` 4.4의 실험 |

## 4.7 인증 결정

| 항목 | 결정 | 근거 `[확인: better-auth 문서 1.7]` |
| --- | --- | --- |
| <a id="auth-dec-r01"></a>DB | `account-better-auth`가 composition root에서 받은 D1 binding을 `drizzle-orm/d1`(Promise)로 열어 `@better-auth/drizzle-adapter`의 `drizzleAdapter(db, { provider: "sqlite" })`에 넘긴다. 이 instance는 `auth_*` 표만 안다. `sql-d1`의 Effect client와 별개다. better-auth는 `drizzle-orm >=1.0.0-rc.1`을 받는다 | https://www.better-auth.com/docs/adapters/drizzle (adapter package 이름), npm `better-auth@1.7.28`의 peerDependencies |
| <a id="auth-dec-r02"></a>schema | better-auth CLI가 생성(`auth generate`), migration은 `drizzle-kit generate` | 같은 문서 |
| <a id="auth-dec-r03"></a>Workers | `nodejs_compat`(compatibility date 2026-08-04 이후 기본), secret은 `wrangler secret`, client IP는 `cf-connecting-ip`, 뒤 작업은 `waitUntil`. KV는 secondary storage로 쓸 수 없다 | https://www.better-auth.com/docs/guides/cloudflare |
| <a id="auth-dec-r04"></a>base URL | `baseURL`을 명시한다. 없으면 Google callback이 어긋난다 | https://www.better-auth.com/docs/authentication/google |
| <a id="auth-dec-r05"></a>초대 | `databaseHooks.user.create.before`에서 초대 목록에 없거나 `email_verified`가 아니면 거절한다. hook은 composition root가 넘긴 초대 확인 함수(Promise)를 부르고, 그 함수는 entry의 runtime으로 `account` module의 query를 돈다. adapter가 `invites` 표를 직접 읽지 않는다. 예외: `OPERATOR_EMAILS`에 든 인증된 이메일은 초대 없이 가입한다(승인된 brief `.canon/changes/google-login/brief.md`) | https://www.better-auth.com/docs/concepts/database (before hook이 `false`나 `APIError`로 중단) |
| <a id="auth-dec-r06"></a>초대 취소와 member의 자격 | 매 요청 `Authenticator`가 그 사람의 상태를 본다. 들어올 수 있는 사람은 취소되지 않은 초대로 가입한 사람과 `OPERATOR_EMAILS`에 든 인증된 이메일의 사람이다. 어느 쪽도 아니면 다음 요청부터 `MEMBER_DENIED`다. session cookie cache는 5분 이하 | https://www.better-auth.com/docs/concepts/session-management (cookie cache 동안 취소가 늦게 보인다) |
| <a id="auth-dec-r07"></a>session | cookie, 같은 출처. 30일, 쓸 때마다 연장 | https://www.better-auth.com/docs/concepts/cookies (Safari ITP 문제는 API가 다른 도메인일 때) |
| <a id="auth-dec-r08"></a>운영자 | `OPERATOR_EMAILS`에 든 사람만 초대와 제보 관리 method를 부른다. 목록에서 빠지면 운영자 권한만 잃는다. 초대가 없으면 위 행대로 다음 요청부터 `MEMBER_DENIED`다. `OPERATOR_EMAILS`는 Worker의 secret이다(3.4) | 같은 brief |
| <a id="auth-dec-r09"></a>로그아웃(증분 1) | better-auth의 sign-out endpoint로 session을 끝내고 로그인 화면으로 간다. 누르면 먼저 대기 쓰기를 올린다. 모두 올라가면 묻지 않는다. 올리지 못한 쓰기나 거절된 기록이 남으면 그 수와 함께 한 번 묻고, 확인하면 그 사람의 DB와 읽기 캐시와 사진 파일을 모두 지운다. 취소하면 아무것도 지우지 않는다. 초대 취소(403)는 묻지 않고 같이 지운다. 로그인 만료(401)는 읽기만 지우고 쓴 것은 그 사람의 DB에만 남아 그 사람이 다시 로그인하면 올라간다(4.6, ADR 0008 결정 18) | 승인된 brief `.canon/changes/google-login/brief.md`, `.canon/changes/cloud-sync/brief.md`, `.canon/changes/offline-cache/brief.md` |
| <a id="auth-dec-r10"></a>CLI·MCP | 웹 설정에서 발급한 개인 token. better-auth의 어느 plugin으로 낼지는 구현 때 정한다(bard는 `bearer`를 쓴다) | 9장 결정 10 |
| <a id="auth-dec-r11"></a>Google Cloud | 동의 화면은 External, 게시 상태는 Testing(test user 100명까지). scope는 `openid email profile`뿐 | `[확인: https://support.google.com/cloud/answer/15549945]` |

## 4.8 사진 저장 용량 추정

| 한 사람이 하루에 | 연 증가 | R2 무료 10 GB까지 |
| --- | --- | --- |
| <a id="photo-cap-r01"></a>1장 | 0.9 GB | 약 11년 |
| <a id="photo-cap-r02"></a>3장 | 2.6 GB | 약 4년 |
| <a id="photo-cap-r03"></a>10장 | 8.8 GB | 약 1년 |

## 4.8 기기 압축과 Cloudflare Images 비교

| 구분 | 기기에서 줄이기(지금) | Cloudflare Images(B안) |
| --- | --- | --- |
| <a id="photo-cmp-r01"></a>원본 | 서버에 닿지 않는다 | Worker가 원본을 받아 Images binding에 넘긴다. 위치 정보가 든 bytes가 서버를 지난다 |
| <a id="photo-cmp-r02"></a>한도 | 없다 | 월 5,000 unique 변환이 무료다. 사진마다 변환 둘이면 월 2,500장이다. 넘으면 과금 없이 새 변환이 오류가 된다 |
| <a id="photo-cmp-r03"></a>EXIF | 다시 인코딩하며 사라지고 서버가 검사한다 | binding은 `metadata` parameter를 노출하지 않는다 |
| <a id="photo-cmp-r04"></a>HEIC | OS가 JPEG로 바꿔 넘긴다 | 입력으로 받는다 |

## 4.9 제보 포함·제외 항목

| 구분 | 들어가는 것 | 들어가지 않는 것 |
| --- | --- | --- |
| <a id="feedback-scope-r01"></a>또뚱이가 쓰는 것 | 종류(제안, 불편), 글, 직접 고른 스크린샷(선택) | — |
| <a id="feedback-scope-r02"></a>자동 첨부 | 보고 있던 화면의 경로, 앱 build와 계약 버전, 기기 정보(OS 버전, 홈 화면 앱 여부, 화면 크기, 언어, 시간대), 아직 올리지 못한 기록 수, 최근 failure 5개의 code와 request id | 일정 제목, 일기, 한 줄, 감정, 사진, 이메일 |
| <a id="feedback-scope-r03"></a>보내기 전 | 기본 화면에는 함께 가는 정보의 종류와 개수만 보인다. `보낼 내용 보기`를 펼치면 서버로 가는 내용이 그대로 보인다. 화면에 펼쳐 보이는 것과 보내는 것은 같은 값이다(`docs/design/decisions.md`의 "제안·불편 보내기의 함께 가는 정보" 결정) | failure code 같은 내부 이름은 펼치기 전의 화면에 나오지 않는다 |

## 4.10 백업 층

| 층 | 무엇 | 얼마나 |
| --- | --- | --- |
| <a id="backup-layer-r01"></a>플랫폼 | D1 Time Travel(DB 전체를 분 단위로 되돌림) | 7일(무료) `[확인: https://developers.cloudflare.com/d1/reference/time-travel/]` |
| <a id="backup-layer-r02"></a>자체 백업 | 주 1회 Cron이 사람마다 journal을 R2 `backups/<owner>/<date>.json`에 쓴다 | 8주치 |
| <a id="backup-layer-r03"></a>내보내기 | `POST /v1/exports`가 `pending`으로 답하고 Workflow가 번들을 R2에 만든다. 상태는 `GET /v1/exports/{id}`, 번들은 `GET /v1/exports/{id}/bundle`이다. 사진을 담은 zip은 기기에서 묶는다(Worker CPU를 쓰지 않는다). 가져오기는 `POST /v1/imports`(미리보기)와 `POST /v1/imports/{id}/apply`다 | 요청할 때 |

## 4.10 kernel Event와 CloudEvents 대응

| kernel Event | CloudEvents attribute | type |
| --- | --- | --- |
| <a id="cloudevents-r01"></a>— | `specversion` = `"1.0"` | String |
| <a id="cloudevents-r02"></a>`id` | `id` | String |
| <a id="cloudevents-r03"></a>`type`의 module | `source` = `/nabom-log/<module>` | URI-reference |
| <a id="cloudevents-r04"></a>`type` | `type`(그대로. `schedule/ItemMoved`) | String |
| <a id="cloudevents-r05"></a>`subject.kind`, `subject.id` | `subject` = `<kind>/<id>` | String |
| <a id="cloudevents-r06"></a>`subject.route` | event마다 싣지 않는다. 번들의 `owner` 하나다 | — |
| <a id="cloudevents-r07"></a>`recordedAt` | `time` | Timestamp |
| <a id="cloudevents-r08"></a>`data` | `data`, `datacontenttype` = `application/json` | — |
| <a id="cloudevents-r09"></a>`seq` | `nabomseq` | Integer |
| <a id="cloudevents-r10"></a>`occurredAt` | `nabomoccurredat`(`YYYY-MM-DD`) | String |
| <a id="cloudevents-r11"></a>`schemaVersion` | `nabomschemaversion` | Integer |
| <a id="cloudevents-r12"></a>`cause` | `nabomcause` | String |
| <a id="cloudevents-r13"></a>`actor` | `nabomactor` = `<kind>/<id>` | String |

## 4.11 프런트엔드 상태 주인

| 상태 | 주인 | 예 | 넣지 않는 것 |
| --- | --- | --- | --- |
| <a id="fe-state-r01"></a>위치 | TanStack Router(URL) | 보는 달, 열린 날짜, 탭, 열린 sheet | 초안, 설정 |
| <a id="fe-state-r02"></a>서버 상태 | TanStack Query | 월 보기, 언젠가 목록, 지표, 내 제안. 기기 DB의 `queryCache`에 영속. key는 `[operation, query, page]` | 아직 보내지 않은 쓰기 |
| <a id="fe-state-r03"></a>보내지 않은 쓰기 | outbox(`shared/outbox`. Dexie의 `outbox`, `rejected`, `photos`) | command 대기열, 반영하지 못한 기록, 올리지 못한 사진 | 조회 결과 |
| <a id="fe-state-r04"></a>기기의 보기 설정 | zustand(`shared/prefs` 한 폴더, 동기 setter, 버전 있는 persist key) | 설치 안내 닫음, 이번 주 추천 카드 닫음, 움직임 줄이기 | 전이가 있는 값, 서버가 아는 값 |
| <a id="fe-state-r05"></a>화면 안의 초안과 상호작용 | jotai(`<slice>/model`의 atom, 화면 `Provider` 범위) | 일기·한 줄 초안, 미룸 sheet에서 고르는 목적지, 스티커 붙는 움직임의 대기열 | 새로고침 뒤에도 남아야 하는 값 |
| <a id="fe-state-r06"></a>한 component의 순간 상태 | React `useState` | popover 열림 | 두 component가 나누는 값 |

## 4.12 로그 포함·제외 항목

| 구분 | 남기는 것 | 남기지 않는 것 |
| --- | --- | --- |
| <a id="log-scope-r01"></a>서버 로그 | request id, operation 이름, 사람의 해시(user id를 `LOG_HASH_KEY`로 HMAC한 앞 8자), failure code, journal `seq`, 걸린 시간, CPU 시간 | 제목, 일기, 한 줄, 감정, 사진 key, 이메일, cookie, token, 요청 URL(경로의 날짜와 id), `where`의 값 |
| <a id="log-scope-r02"></a>기기 | 최근 failure 5개의 code와 request id(제보 첨부용, 기기 안에만) | 화면 기록, 입력 내용 |
| <a id="log-scope-r03"></a>밖으로 | Google: 로그인. GitHub: 제보 | 분석, 오류 수집 SaaS |

## 4.12 무료 한도와 두 사람 예상

| 자원 | 무료 한도 `[확인]` | 두 사람의 예상 | 여유 |
| --- | --- | --- | --- |
| <a id="free-tier-r01"></a>Worker 요청 | 하루 100,000 | 하루 약 1,000 | 100배 |
| <a id="free-tier-r02"></a>Worker CPU | 호출당 10 ms | 재지 않았다 | **위험**(9장 결정 4) |
| <a id="free-tier-r03"></a>D1 쓰기 | 하루 100,000행. index도 행으로 센다 | command 400개 × 약 15행 = 6,000행 | 약 16배 |
| <a id="free-tier-r04"></a>D1 호출당 query | 50 | command당 읽기 3 + batch 1회 = 4. `batch()`는 안의 문장 수와 무관하게 query 1개로 센다 | 12.5배 |
| <a id="free-tier-r05"></a>D1 크기 | DB당 500 MB | 사람당 연 약 70 MB(index와 projection 포함 추정) × 2명 = 연 140 MB | 약 3.5년 |
| <a id="free-tier-r06"></a>R2 | 10 GB-월 | 한 사람이 하루 3장이면 연 2.6 GB(4.8의 표) | 약 4년 |
| <a id="free-tier-r07"></a>Workflows | 하루 3,000 step | 제보 1건에 4 step | 충분 |
| <a id="free-tier-r08"></a>Workers Logs | 2026-11-30까지 하루 200,000건, 3일 보존. 2026-12-01부터 하루 0.5 GB 수집, 7일 보존(한도에 닿으면 그날의 수집이 멈춘다) | 하루 1,000건, 약 0.5 MB | 충분 |

## 4.13 층별 검사 장치

| 층 | 장치 | 잡는 것 | 출처 |
| --- | --- | --- | --- |
| <a id="check-tool-r01"></a>type과 Effect 진단 | `@effect/tsgo` patch + tsconfig의 language service plugin | `floatingEffect`, 서비스 id 형식, domain·application의 전역 시계·난수·fetch·env | `oqa/tsconfig.json` |
| <a id="check-tool-r02"></a>layer와 의존 방향 | dependency-cruiser | 3.3의 표 | `oqa/.dependency-cruiser.cjs` |
| <a id="check-tool-r03"></a>Effect 일반 규칙 | `tools/arch-check`(팩 없이 직접 구현. 사설 registry에 GitHub Actions가 닿지 못해서다) | 600줄, cast, tagged error의 tag, entry 밖의 `Effect.run*`과 env, 이유 없는 catch, `Effect.promise`, `JSON.parse`, port method의 `Effect.fn`, 주변 시간, tsconfig의 language service gate | `pack-effect-ts`의 규칙 13개를 같은 뜻으로 옮겼다 |
| <a id="check-tool-r04"></a>이 레포의 규칙 | `tools/arch-check` | route가 URL 규칙을 따르는지(`docs/api/operations.json`), plugin이 자기 이름만 갖는지, 웹 `ui/` 400줄, 한국어 literal, 금지어 | `oqa/tools/arch-check/rules*.ts` |
| <a id="check-tool-r05"></a>CLI 문법 | `pack-cli-design`, `atip check` | 동사 목록, option 이름, envelope, exit | `oqa/.agent-packs.yaml`, `oqa/docs/cli/atip.md` |
| <a id="check-tool-r06"></a>lint와 format | `vp lint --deny-warnings`, `vp fmt --check`(oxlint, oxfmt) | `vite.config.ts` 한 파일의 `lint { typeAware, typeCheck }`, `fmt` | `oqa/vite.config.ts` |
| <a id="check-tool-r07"></a>FSD | steiger | 웹의 layer와 slice | `oqa/docs/agents/architecture-frontend.md` |
| <a id="check-tool-r08"></a>검사의 검사 | `bun run check:seeded` | 위 검사마다 위반을 일부러 심어 실제로 실패하는지 | `oqa/tools/seeded-violations.ts` |
| <a id="check-tool-r09"></a>생성물 | `bun run gen:check` | OpenAPI, operation 목록, CLI 문서, auth schema가 생성기 출력과 같은지 | oqa의 후회 |

## 4.13 도구와 버전 고정

| 무엇 | 고정 | 이유 |
| --- | --- | --- |
| <a id="toolchain-r01"></a>TypeScript | 7.1.0-beta | dependency-cruiser 18.8+, `@effect/tsgo` 0.73.4, vite-plus 1.8.0이 모두 이 버전을 지원한다. latest인 7.0.2에서는 dependency-cruiser가 native compiler를 쓰지 못한다 |
| <a id="toolchain-r02"></a>effect와 `@effect/*` | 4.1.5 | 함께 올린다 |
| <a id="toolchain-r03"></a>`@effect/tsgo` | 0.73.4 | TypeScript 7.1.0-beta와 Oxlint 1.94까지 지원한다 |
| <a id="toolchain-r04"></a>vite-plus | 1.8.0 | oxlint 1.94.0, oxfmt 0.79.0, vitest 5.1.1을 pin한다. 이 셋을 따로 올리지 않는다 |
| <a id="toolchain-r05"></a>dependency-cruiser | 18.9.0 | 위 |
| <a id="toolchain-r06"></a>drizzle-orm, drizzle-kit | 1.0.0-rc.6 | latest인 0.45.4에는 Effect driver가 없다 |
| <a id="toolchain-r07"></a>better-auth, `@better-auth/drizzle-adapter` | 1.7.28 | drizzle rc를 peer로 받는다 |
| <a id="toolchain-r08"></a>`@cloudflare/vite-plugin`, wrangler, miniflare | 1.70.1, 4.164.0, 5.20261117.0-beta | 셋이 workerd 1.20261117.1 하나를 쓰는 조합이다. vite plugin 1.70.1이 wrangler 4.164.0과 miniflare 5.20261117.0-beta를 정확한 버전으로 의존한다 `[확인: 2026-11-25, npm registry의 manifest]`. wrangler의 latest(4.168.0)는 다른 miniflare를 묶어서 따르지 않는다. miniflare의 `latest` tag(4.x)는 지금의 wrangler가 쓰지 않는다. vite plugin의 2.0은 rc라 쓰지 않는다 |
| <a id="toolchain-r09"></a>dexie | 4.4.7 | 4.6 |

## 4.14 Rust 전환 후보와 조건

| 후보 | 크기 | 지금 | 이유 | Rust로 옮길 조건 |
| --- | --- | --- | --- | --- |
| <a id="rust-cand-r01"></a>반복 전개 | 한 달 보기에 반복 수십 개 × 31일. 규칙 종류는 `monthly` 하나 | TypeScript | 달력 계산 몇 백 번이다 `[INFERENCE]`. 웹도 같은 함수를 쓴다 | RRULE 전체(RFC 5545)를 지원해야 한다. 그때는 직접 쓰지 않고 검증된 구현을 싣는다 |
| <a id="rust-cand-r02"></a>지표 | 한 달 수백 행, 한 해 수천 행 | TypeScript | 세기와 나누기다. offline의 웹에서도 돈다 | 증분 6에서 잰 계산 시간이 요청 CPU 한도(10 ms)의 반을 넘는다. 여러 해의 통계나 검색을 기기에서 한다 |
| <a id="rust-cand-r03"></a>projection 재생 | 한 사람 한 해 약 7만 event | TypeScript | 주 1회 Workflow가 나눠서 돈다. 시간은 계산보다 D1 읽기와 쓰기가 쓴다 `[INFERENCE]` | 한 step(무료 CPU 10 ms)에 접는 event 수가 적어 재생이 하루 3,000 step 안에 끝나지 않는다 |
| <a id="rust-cand-r04"></a>사진 줄이기와 EXIF | 사진 한 장씩 | 기기의 `createImageBitmap`과 canvas(브라우저의 구현) | 서버 CPU를 쓰지 않는다(4.8) | 두 플랫폼 가운데 하나에서 방향이나 큰 사진을 다루지 못해 codec을 직접 실어야 한다. 그 전에 Cloudflare Images(4.8의 B안)와 견준다 |
| <a id="rust-cand-r05"></a>SHA-256, HMAC | — | WebCrypto | 이미 runtime의 구현이다 | — |
| <a id="rust-cand-r06"></a>CLI 문법 검사 | — | Rust(`atip check`) | journey의 Rust 도구를 CI에서 부른다 | — |

## 5.1 내부 선례 상속

| 관례 | 상속하는 모양 | 출처 파일 | 나봄로그에서 달라지는 점 |
| --- | --- | --- | --- |
| <a id="int-prec-r01"></a>계약 정의 위치 | 동작을 한 번 선언하고 표면은 그 fold | `kino/packages/contract/src/operations/{spec,catalog,table}.ts`, `apps/kino/src/{operations,http,mcp,app-layer}.ts`, `forca/crates/forca-cli/src/{cli,schema,mcp,docargs}.rs`, `atip/approaches/typescript.md` 3장 | 선언의 자리가 effectrum식 port의 spec이다. kino의 콜론 경로(`POST …:query`), operation마다의 MCP tool, stdio MCP는 따르지 않는다([0003](adr/0003-one-declaration-three-surfaces.md)) |
| <a id="int-prec-r02"></a>URL과 method | `/v1/{collection}`, 다섯 표준 연산, slash 뒤의 동사, 읽기는 `GET`·`QUERY` | 팀 URL 규칙 `…/agent-memory/2026-11-19-url-design/05-rules.md` | 같다 |
| <a id="int-prec-r03"></a>읽기 query | MongoDB 규격의 `where`, collection별 registry, server와 client가 같은 parser | `oqa/packages/contract/src/{query,query-collections}.ts`, `kino/packages/contract/src/query.ts` | HTTP에서는 QUERY의 body다. oqa의 GET + 문자열 filter와 kino의 `POST …:query`는 팀 규칙 이전의 것이다 |
| <a id="int-prec-r04"></a>envelope | `{ ok, data, meta }`, 없는 값은 생략, code는 `<SUBJECT>_<CONDITION>` | `atip/spec/atip-1.md` 6–7장, `atip/schema/{envelope,error}.schema.json`, `agent-memory/README.md`의 API 절, `agent-memory/src/http/errors.ts` | CLI는 atip 그대로, HTTP는 agent-memory의 모양 |
| <a id="int-prec-r05"></a>atip library | `@journeykit/atip`를 npm에서 정확한 버전으로. 복사본을 두지 않는다 | `oqa/docs/cli/atip.md`, `oqa/.dependency-cruiser.cjs`의 `atip-validate-in-tests-only` | 같다 |
| <a id="int-prec-r06"></a>package 경계 | layer package와 composition root | `oqa/docs/agents/architecture-backend.md` 1절, `oqa/.agent-packs.yaml`의 `layers` | `telemetry` 대신 `kernel`. composition root가 Worker entry |
| <a id="int-prec-r07"></a>kernel과 plugin | kernel 계약, port 선언, module 종류, app 정의, profile | `effectrum/docs/design/{kernel,module,composition,scale,vocabulary}.md` | library가 없어 모양만 따른다. plugin을 setup에서 고르는 방식은 better-auth를 따른다(4.1) |
| <a id="int-prec-r08"></a>Effect 결정 | `Schema.TaggedError`, port는 application이 모양만 선언, layer 이름 `<Port><Impl>`, `Effect.fn`, `Clock`, 이유 주석 없는 catch 금지 | `oqa/docs/agents/architecture-backend.md` 2절 | 같다 |
| <a id="int-prec-r09"></a>domain은 값으로 거절 | domain은 `Effect`를 돌려주지 않고 `Result`를 쓴다 | 같은 문서 2절 "Domain and Effect" | 같다 |
| <a id="int-prec-r10"></a>종류 registry | 작은 interface, 종류마다 파일, registry, 조립자 | `kino/AGENTS.md` 2절, `kino/docs/agents/architecture-backend.md` 3절 | 반복 규칙 종류, 내보내기 형식에 쓴다 |
| <a id="int-prec-r11"></a>쓰기의 idempotency | 같은 key와 입력은 저장된 결과, 다른 입력은 거절 | `kino/docs/agents/architecture-backend.md` 5절, `effectrum/docs/design/kernel.md`의 Call | key의 이름이 표면의 관례를 따른다 |
| <a id="int-prec-r12"></a>append-only 기록 | 쓰기는 journal 항목, 읽는 표는 fold, 쓰기 때 fold = 전체 재생 | `agent-memory/src/domain/{journal,projection}.ts` | hash chain과 번호 체계는 가져오지 않는다 |
| <a id="int-prec-r13"></a>outbox | 먼저 durable하게 쓰고, 순서대로 보내고, 거절은 옆에 둔다 | `oqa/packages/application/src/ports/state-client.ts` | 파일이 아니라 Dexie로 여는 IndexedDB |
| <a id="int-prec-r14"></a>drizzle | adapter 안에만, 표 정의는 domain Schema와 별개, `generate`만 | `kino/docs/agents/architecture-backend.md` 6절, `kino/packages/adapters/{drizzle.config.ts,src/sqlite/database.ts}` | driver가 D1 |
| <a id="int-prec-r15"></a>better-auth | `betterAuth` + `drizzleAdapter` + `bearer` | `bard/apps/gateway/src/auth.ts` | Postgres가 아니라 D1, Workers 위 |
| <a id="int-prec-r16"></a>GitHub issue | port와 HTTP adapter, token이나 App | `oqa/packages/application/src/ports/github.ts`, `oqa/packages/adapters/src/github-http/` | WebCrypto, Worker secret |
| <a id="int-prec-r17"></a>lint, format, 줄 수 | 4.13 | 4.13의 출처 | 기준선 없이 시작 |
| <a id="int-prec-r18"></a>웹 구조 | FSD + steiger, `ui/`는 그리기만 | `oqa/docs/agents/architecture-frontend.md` | vivid 역할 이름을 먼저 맞춘다. 공개 `@journeykit/vivid-ui` 설치 전까지 디자인 감사 항목은 남는다(D141). |
| <a id="int-prec-r19"></a>zustand | 기기의 보기 설정에만, 한 폴더, 안쪽 layer는 import 금지 | `pixel-forge/docs/research/effect-way/state-ownership.md`, `pixel-forge/vite.config.ts` | 같다 |
| <a id="int-prec-r20"></a>Cloudflare 배포 | Workers 정적 에셋 + SPA fallback, secret은 Worker에만, 고정 버전 `wrangler deploy` | `eevee/apps/<admin 앱>/wrangler.jsonc`, `eevee/packages/deploy/workers/asc-review-webhook/wrangler.jsonc` | D1, R2 binding, Workflows는 내부 선례가 없다. D1의 동작은 비공개 자료 `05-platform-and-sync` 1.1의 로컬 workerd 실험이 근거다 |
| <a id="int-prec-r21"></a>canon | brief, 승인, scenario, 구현, evidence, 다른 세션의 리뷰 | `nabom-log/AGENTS.md`, `nabom-log/canon.yaml`, `nabom-log/.canon/policy.yaml` | subject가 module 경계다 |

## 5.2 외부 선례

| 선례 | 버전·상태(2026-11-24. `[확인]`이 없는 것은 2026-11-25의 조사) | 푼 문제와 핵심 | 가져오는 것 | 버리는 것 |
| --- | --- | --- | --- | --- |
| <a id="ext-prec-r01"></a>Cloudflare D1 | — | Workers에 붙는 SQLite. batch가 트랜잭션, Time Travel `[확인]` | 기록원본 | 읽기 복제 |
| <a id="ext-prec-r02"></a>Durable Objects + SQLite | — | 사람·문서 단위의 단일 thread 객체에 SQLite. 객체당 10 GB, 30일 복구, 무료 요금제에서도 가능. 공식 문서가 "per-user SQL state"를 용도로 든다 `[확인]` | 허용된 선택지다. 옮길 조건과 adapter 자리를 적었다 | v1 사용 |
| <a id="ext-prec-r03"></a>Replicache | 15.3.0, 유지보수 모드 `[확인]` | mutation을 쌓아 push, 서버가 다시 실행, pull은 patch, poke는 힌트 | 의도 단위 command, 서버 권위, 순서 보장 | client의 rebase 엔진, library |
| <a id="ext-prec-r04"></a>Zero | 1.12.0, 2026-03 GA `[확인]` | query 단위 동기화 | 없음 | 전체. zero-cache와 Postgres가 필요하다 `[확인]` |
| <a id="ext-prec-r05"></a>Linear sync engine | — | 로컬 DB + 트랜잭션 큐 + 서버가 순번을 매긴 delta. 28일 넘은 로컬 data는 초기화한다 | 서버가 매기는 단조 순번(`seq`), 낙관적 적용, 오래된 캐시를 버리는 규칙 | 모델 전체의 로컬 복제, 쓰기 오류에 DB를 지우는 반응 |
| <a id="ext-prec-r06"></a>PartyServer | 0.5.10 `[확인]` | Durable Object에 room, WebSocket hibernation | 없음. DO로 옮길 때의 후보 | v1 사용 |
| <a id="ext-prec-r07"></a>LiveStore | 0.5.1 `[확인: 문서 색인]` | event sourcing + SQLite + Cloudflare 동기화. Effect 4 | event가 동기화 단위라는 구도 | 채택. 정본이 기기 쪽이다 |
| <a id="ext-prec-r08"></a>TanStack Query | 5.108.4 `[확인]` | paused mutation 저장과 재개, network mode | 조회 캐시 영속 | 쓰기 대기열로 쓰는 것 |
| <a id="ext-prec-r09"></a>TanStack DB | 1.0.0-rc.1.5 | 정규화 collection + live query | 없음 | v1 채택 |
| <a id="ext-prec-r10"></a>Effect `effect/eventlog` | effect 4.1.5에서도 `@stability unstable` | journal, IndexedDB 구현, 원격 동기화 | 모양이 같다는 확인 | 의존. 불안정 API를 기록원본에 쓰지 않는다 |
| <a id="ext-prec-r11"></a>better-auth | 1.7.28 | 인증을 package로, 조립은 앱 코드에서 | 4.7 | — |
| <a id="ext-prec-r12"></a>drizzle | 1.0.0-rc.6(latest tag는 0.45.4) `[확인]` | Effect driver(`effect-d1`, `effect-sqlite-do`) | 4.5 | `push` |
| <a id="ext-prec-r13"></a>`@effect/sql-d1` | 4.1.5 | `D1Client.batch`: 원자적 D1 batch | `commit`(4.5) | SqlClient의 transaction(D1에서 지원하지 않는다) |
| <a id="ext-prec-r14"></a>effect-local | npm에 없음. pre-v1, peer `effect ~4.0.0` | 서버가 순서를 정하는 mutation log를 Effect로 | receipt의 보존과 만료, 실패 분류를 한 곳에서, 거절된 command는 순서를 쓰지 않는다 | 의존. 서버가 SQL 트랜잭션에 기대어 D1에서 돌지 못한다 |
| <a id="ext-prec-r15"></a>Dexie | 4.4.7 | IndexedDB를 transaction과 schema 버전으로 | outbox와 캐시의 저장소 | Dexie Cloud |
| <a id="ext-prec-r16"></a>effect-cf | 0.59.0. 한 사람, minor마다 API가 바뀐다 | Cloudflare binding을 Effect로 감싼다 | Worker에서 `McpServer`를 내는 안내와 outbox 예제를 읽는다 | 의존 |
| <a id="ext-prec-r17"></a>Neon + Hyperdrive | — | Workers에서 Postgres를 쓴다 | B안과 전환 조건(4.5) | 지금 채택 |
| <a id="ext-prec-r18"></a>Cloudflare Containers | Workers Paid 전용 | Worker가 제어하는 Linux container. cold start 1–3초 | B안과 전환 조건([0016](adr/0016-runtime-and-alternatives.md)) | 지금 채택 |
| <a id="ext-prec-r19"></a>Vercel Hobby | 비상업 조건 | CPU를 호출당이 아니라 월 4 CPU-hour로 센다 | B안과 전환 조건(같은 ADR) | 지금 채택 |
| <a id="ext-prec-r20"></a>iCalendar, JSCalendar | RFC 5545, 7529, 8984, 9253 | 회차 키 = 원래 날짜, override, 말일, FIRST/NEXT | 모델의 모양과 내보내기 어휘 | RRULE 전체, 참가자 |
| <a id="ext-prec-r21"></a>Day One JSON | — | 번들 모양 | version, uuid, 미디어 분리 | 기기·날씨·위치 메타 |

## 5.3 외부 표준 결정

| 경계 | 표준(현재 버전) | 결정 | 제3자가 치르는 비용 |
| --- | --- | --- | --- |
| <a id="ext-std-r01"></a>CLI | atip/1 1.6 (spec 1.6.1) | 정본. level L1, 나중에 L2. CI에서 `atip check` | atip을 아는 호출자는 source 없이 쓴다 |
| <a id="ext-std-r02"></a>HTTP 응답 | atip envelope의 HTTP 모양 | 정본 | forca가 읽는 모양과 같다 |
| <a id="ext-std-r03"></a>idempotency | `Idempotency-Key` header (draft-ietf-httpapi-idempotency-key-header-09) | 지원 | 표준 header |
| <a id="ext-std-r04"></a>HTTP의 읽기 | HTTP QUERY, RFC 10008(2026-06, Standards Track) `[확인: https://www.rfc-editor.org/rfc/rfc10008.txt]` | 정본. 조건이 있는 읽기는 QUERY다 | 표준 method다. QUERY를 모르는 proxy를 사이에 넣으면 막힌다 |
| <a id="ext-std-r05"></a>읽기의 조건 | MongoDB 규격의 `where`(팀 지침) | 정본. 연산자의 부분집합만 받는다 | Mongo의 query 문법을 아는 사람과 도구가 읽는다 |
| <a id="ext-std-r06"></a>URL | 팀 URL 규칙(Google AIP-122·130–136에서 온 것) | 정본 | collection의 이름으로 다섯 연산을 안다 |
| <a id="ext-std-r07"></a>API 기술 | OpenAPI 3.1, JSON Schema 2020-12 | Effect `HttpApi`가 생성한다. QUERY는 3.1에서 `x-oai-additionalOperations` 아래에 나온다. 3.2의 `query` 키로 옮길지는 증분 0에서 정한다 | 표준 client 생성기. QUERY를 모르는 생성기는 읽기를 놓친다 |
| <a id="ext-std-r08"></a>agent 도구 | MCP 2026-07-28, Streamable HTTP | `/mcp`로 제공. Effect 4.1.5의 `McpServer.layerHttpRequestScoped` | MCP client면 붙는다. 인증은 OAuth 2.1 resource server를 요구한다(9장 결정 10) |
| <a id="ext-std-r09"></a>event | CloudEvents 1.0 (읽은 것은 1.0.2. spec 저장소는 1.0.3-wip) | 내보내기 번들의 event 형식. 대응표는 4.10 | 표준 도구가 읽는다. `nabom*` 확장 attribute는 나봄로그만 안다 |
| <a id="ext-std-r10"></a>로그인 | OAuth 2.0, OpenID Connect | better-auth | — |
| <a id="ext-std-r11"></a>일정 교환 | iCalendar RFC 5545 + RFC 9253 + RFC 7529 | 가장자리 adapter로 내보내기만 | 표준 캘린더가 읽는다. 미룸의 뜻은 `X-NABOM-*`를 아는 도구만 |
| <a id="ext-std-r12"></a>사진 저장 | S3 API | 쓰지 않는다. R2 binding만 | — |
| <a id="ext-std-r13"></a>관측 | OpenTelemetry | span 이름만 붙이고 내보내기는 끈다 | 켜면 표준 backend로 간다 |

## 5.4 가져오지 않는 것

| 무엇 | 어디의 것 | 이유 |
| --- | --- | --- |
| <a id="not-adopted-r01"></a>hash chain, 번호 체계, 분류와 심사 | agent-memory | 변조 증명과 사서 업무는 개인 기록에 필요 없다 |
| <a id="not-adopted-r02"></a>224개 dependency-cruiser 규칙 | kino | 영역이 커진 결과다. oqa 규모에서 시작한다 |
| <a id="not-adopted-r03"></a>telemetry package, ClickHouse, 파일 서버, Postgres | oqa | 해당 없음 |
| <a id="not-adopted-r04"></a>XState actor, `@effect/atom-react` | sprix | 편집기 수명주기가 없다 `[INFERENCE]` |
| <a id="not-adopted-r05"></a>`@vivid/ui` | kino, oqa | 사내 배포판은 공개 CI에서 설치할 수 없다. 공개 `@journeykit/vivid-ui`가 나오면 설치한다(ADR 0011). |
| <a id="not-adopted-r06"></a>Saga, bridge module, composite, registry, tracer | effectrum | v1에 module 둘을 함께 바꾸는 쓰기가 없고, module이 일곱 개다 |
| <a id="not-adopted-r07"></a>사람 전용 command와 위임 기록 | kino | 감독과 agent 승인 흐름이 없다 |
| <a id="not-adopted-r08"></a>연체, 감점, 연속 기록, 자동 이월, 행동 추천 | 다른 제품들 | 비공개 자료 `00-synthesis` 4절 |
| <a id="not-adopted-r09"></a>콜론 경로(`POST …:query`), operation마다의 MCP tool, stdio MCP | kino | 이전 방식이다(journey). Worker에는 오래 사는 process가 없다 |
| <a id="not-adopted-r10"></a>Cloudflare용 Effect library(effect-cf 등) | awesome-effect 목록 | core의 `@effect/sql-d1`, `HttpRouter.toWebHandler`, `McpServer`로 된다. 0.x이고 자주 바뀐다(비공개 자료 `04-effect-ecosystem` 4장) |
| <a id="not-adopted-r11"></a>better-auth-effect | 같은 목록 | D1에는 pool도 트랜잭션도 없어 이점이 없다(같은 문서 6장) |
| <a id="not-adopted-r12"></a>effect-local의 기기 쪽 SQLite 복제본, Cluster 서버 | effect-local | 기기가 정본의 복제본을 가지면 정본이 둘로 보인다. 서버가 D1에서 돌지 못한다 |

## 6. 버린 옵션

| 옵션 | 지금 | 이유와 그것이 기대는 근거 | 다시 볼 조건 |
| --- | --- | --- | --- |
| <a id="rejected-opt-r01"></a>사용자당 Durable Object + SQLite가 기록원본 | 지금은 안 씀(허용된 선택지) | 저장소가 둘이 된다(better-auth는 D1이 필요하다. better-auth 문서). migration이 객체마다 돈다. journey가 한 사람의 data를 한 곳에서 SQL로 볼 수 없다. 단일 작성자에서는 D1의 유일 제약 재시도로 직렬화가 된다(로컬 실험으로 확인) | 두 기기의 동시 쓰기 재시도가 하루 10회를 넘는다. 기기 사이 실시간 반영이 요구된다(그때는 저장이 아니라 hint 채널이 먼저다). DB 하나의 크기 한도에 닿는다. 사람별 격리나 삭제가 요구된다 |
| <a id="rejected-opt-r02"></a>Neon(Postgres) + Hyperdrive | 지금은 안 씀(B안) | journey의 조건은 "db 가 확실하지 않으면"이다. D1의 불확실은 실험으로 풀렸다. 옮기면 schema 파일과 adapter를 다시 쓰고 운영이 두 곳이 된다 | 4.5의 전환 조건 |
| <a id="rejected-opt-r03"></a>Supabase | 안 씀 | journey: "supabase 는 싫더라. 그냥 pg 가 아니여서." | — |
| <a id="rejected-opt-r04"></a>Cloudflare Containers, Vercel Hobby | 지금은 안 씀(B안) | Workers 하나로 된다. Containers는 Workers Paid 전용이고, Vercel은 저장과 실행 엔진을 함께 바꾼다 | [0016](adr/0016-runtime-and-alternatives.md)의 전환 조건 |
| <a id="rejected-opt-r05"></a>읽기를 `GET`의 URL query나 `POST …:query`로 | 안 씀 | journey: 읽기는 QUERY method, 콜론을 쓰지 않는다 | 한 경로에서 QUERY가 막힌다. 그 경로에만 GET을 더한다 |
| <a id="rejected-opt-r06"></a>사진 장수의 한도 | 안 씀 | journey: 당장은 제한하지 않는다. 비용이 한도를 요구하지도 않는다(4.8의 표) | — |
| <a id="rejected-opt-r07"></a>Background Sync(Android에서만) | 안 씀 | iOS에 없다. 한쪽에서만 쓰면 outbox를 비우는 길이 둘이 된다 | 두 플랫폼이 모두 지원한다 |
| <a id="rejected-opt-r08"></a>IndexedDB를 직접 쓰거나 Effect의 `IndexedDb*`로 | 안 씀 | journey가 Dexie를 허용했다. `IndexedDb*`는 unstable이다 | `IndexedDb*`가 stable이 된다 |
| <a id="rejected-opt-r09"></a>시험용 bun:sqlite driver, `@cloudflare/vitest-pool-workers`, miniflare의 `latest` tag(4.x) | 안 씀 | test의 D1은 개발 서버와 같은 workerd에서 돈다. pool은 vitest 5를 받지 못한다. miniflare 4는 지금의 wrangler가 쓰지 않는 판이다 | pool이 vitest 5를 받고 같은 workerd를 쓴다 |
| <a id="rejected-opt-r10"></a>로컬 우선 동기화 엔진(Zero, Replicache, LiveStore, CRDT) | 안 씀 | Zero는 Postgres와 container가 필요하다(Zero 문서). Replicache는 유지보수 모드다(Replicache 홈). LiveStore는 0.x이고 정본이 기기다. 셋 다 "신뢰가 필요한 쓰기는 서버 use case"와 맞지 않는다(oqa의 후회) | 두 사람 이상이 같은 기록을 함께 고친다 |
| <a id="rejected-opt-r11"></a>상태 표 + 변경 이력 표 | 안 씀 | 이력이 부산물이면 빠뜨려도 모른다. 내보내기에 chain을 담으려면 결국 event가 필요하다 `[INFERENCE]` | "모든 변경은 기록"이 철회된다 |
| <a id="rejected-opt-r12"></a>module마다 package | 지금은 안 씀 | oqa의 lint(pack의 `layers`, dependency-cruiser)가 layer package를 전제한다. effectrum도 package를 배포 형태로만 본다 | effectrum이 library와 lint를 낸다 |
| <a id="rejected-opt-r13"></a>effectrum의 module별 outbox 표 | 지금은 안 씀 | 내보내기와 동기화가 한 사람의 변경을 한 순서로 읽는다. DB가 하나다 | module이 자기 DB를 갖는다 |
| <a id="rejected-opt-r14"></a>effectrum 초안의 소문자 failure code | 안 씀 | atip 1.6이 더 나중이고 journey의 계약이다(팀 관례 조사(비공개 자료)의 "충돌·불일치" 표에서 에러 코드 형식 행) | effectrum이 atip을 따르지 않기로 정한다 |
| <a id="rejected-opt-r15"></a>Saga | 지금은 안 씀 | module 둘을 함께 바꾸는 쓰기가 없다. effectrum의 saga는 모델만 있다 | 보상이 필요한 module 간 쓰기가 생긴다 |
| <a id="rejected-opt-r16"></a>operation마다 MCP tool 하나(kino) | 안 씀 | operation 약 60개가 tool 60개가 된다. forca가 영역마다 하나로 한다. 팀 규칙에서는 아직 수정안이다(9장 결정 19) | 수정안이 기각된다. agent가 `{ op, args }`에서 자주 틀린다는 측정이 나온다 |
| <a id="rejected-opt-r17"></a>Cloudflare Queues | 안 씀 | 무료 요금제의 message 보존이 24시간이다 `[확인: https://developers.cloudflare.com/queues/platform/pricing/]`. 재시도와 여러 step은 Workflows가 한다. 같은 일을 하는 port는 하나다 | 초당 여러 건의 fan-out이 생긴다 |
| <a id="rejected-opt-r18"></a>Cloudflare Access로 로그인 | 안 씀 | journey가 better-auth를 지정했다. 로그인 화면과 초대 관리를 우리가 통제하지 못한다 | — |
| <a id="rejected-opt-r19"></a>OAuth 직접 구현 | 안 씀 | 이미 있는 것을 다시 만들지 않는다. better-auth가 session, cookie, callback을 갖는다 | better-auth가 Workers에서 CPU 한도를 넘는다 |
| <a id="rejected-opt-r20"></a>Cloudflare Images 변환 | 지금은 안 씀(B안) | 쓰기 경로에 넣으면 원본이 서버를 지난다. 무료는 월 5,000 unique 변환이고 사진 수에 한도가 없으면 넘는다 `[확인: https://developers.cloudflare.com/images/pricing/]` | 기기 압축이 한 플랫폼에서 서지 않는다(4.8). 여러 크기나 형식이 필요해지면 읽는 쪽에서 쓴다 |
| <a id="rejected-opt-r21"></a>R2 presigned URL | 안 씀 | R2 binding이 만들지 못하고 S3 자격 증명이 필요하다(R2 문서). 사진은 1.5 MB 이하라 Worker를 거쳐도 된다 | 수십 MB 파일을 올린다 |
| <a id="rejected-opt-r22"></a>GitHub fine-grained personal access token | 안 씀 | journey 개인에 묶이고 만료마다 바꿔야 한다. GitHub 문서가 오래 가는 연동에는 App을 권한다. 둘을 함께 받는 fallback은 두지 않는다 | App 설치가 저장소 정책에 막힌다 |
| <a id="rejected-opt-r23"></a>GitHub webhook으로 상태 받기 | 지금은 안 씀 | endpoint와 secret이 하나씩 는다. 목록을 열 때 읽으면 된다 | 제보 상태를 즉시 알려야 한다 |
| <a id="rejected-opt-r24"></a>TanStack Query의 mutation 저장을 쓰기 대기열로 | 안 씀 | 저장이 persister의 주기에 달려 "쓰고 나서 받았다"를 지키기 어렵다 `[기억]` | — |
| <a id="rejected-opt-r25"></a>`@vivid/ui` | 사내 배포판 미설치 | 공개 CI에서 사내 npm에 접근할 수 없다(ADR 0011). | `@journeykit/vivid-ui` 공개 발행 후 설치하고 공개 CI에서 확인한다(D141). |
| <a id="rejected-opt-r26"></a>trace 내보내기 | 안 씀 | 2026-12-01부터 로그와 수집 한도를 나눠 쓴다. URL에 자격 증명이 섞일 수 있다 | 로그만으로 원인을 못 찾는 장애가 난다 |
| <a id="rejected-opt-r27"></a>제3자 plugin, 런타임 plugin 로딩과 격리 | 안 씀 | journey의 말은 "자체 플러그인들을 골라서 셋업"이다. 고르는 일은 build 때 끝나고 배포가 하나다 | 남이 만든 plugin을 실어야 한다 |
| <a id="rejected-opt-r28"></a>optional service 조회로 꺼진 plugin을 견디기 | 안 씀 | effectrum이 module 코드에서 금한다(`effectrum/docs/design/module.md`). "없을 때"의 가지가 코드 곳곳에 생긴다. slot으로 한다 | — |
| <a id="rejected-opt-r29"></a>고르지 않은 전략 후보를 함께 싣고 runtime에 고르기 | 안 씀 | 이중 경로다. setup에서 하나를 고른다 | — |
| <a id="rejected-opt-r30"></a>plugin이 다른 plugin의 event를 구독 | 지금은 안 씀 | v1에 그런 반응이 없다. 읽는 쪽은 slot과 `JournalReader`로 충분하다 | 한 plugin의 event에 다른 plugin이 써야 한다(예: 알림) |
| <a id="rejected-opt-r31"></a>계산을 Rust(WebAssembly)로 | 지금은 안 씀 | 무거운 계산이 없다(4.14의 표). toolchain과 bundle이 는다 | 4.14의 조건 |

## 7.1 실패와 복구

| 실패 | 알아채는 법 | 가두기 | 복구 |
| --- | --- | --- | --- |
| <a id="failure-mode-r01"></a>offline, 요청이나 응답을 잃음 | fetch 실패 | command는 outbox에 남는다 | 같은 idempotency key로 다시 보낸다. 서버가 한 번만 적용한다 |
| <a id="failure-mode-r02"></a>두 기기가 동시에 씀 | `(owner, seq)` 유일 제약으로 batch가 되돌아감 | 그 command | wrapper가 idempotency 기록부터 다시 읽고 다시 판단한다(3회). 그래도 안 되면 `STORE_UNAVAILABLE` |
| <a id="failure-mode-r03"></a>같은 idempotency key의 요청이 동시에 옴 | idempotency 기록의 유일 제약으로 뒤의 batch가 되돌아감 | 그 command | wrapper가 idempotency 기록을 다시 읽어 먼저 commit한 결과로 답한다. 한 번만 적용된다 |
| <a id="failure-mode-r04"></a>다른 기기가 먼저 지운 항목에 command | domain의 거절 | 그 command | "반영하지 못한 기록"으로 옮기고 조회를 다시 읽는다 |
| <a id="failure-mode-r05"></a>D1 불가용 | driver 오류 | 503 + `Retry-After` | outbox가 나중에 다시 보낸다. 읽기는 캐시 |
| <a id="failure-mode-r06"></a>projection이 journal과 어긋남 | 주 1회 재생 비교 | 읽기만 틀린다 | `RebuildProjections` |
| <a id="failure-mode-r07"></a>잘못된 배포 | failure code 비율, 제보 | Worker 버전 | 버전을 되돌린다. migration이 더하기뿐이라 옛 코드가 돈다 |
| <a id="failure-mode-r08"></a>대량 손상 | 재생 비교, 제보 | — | projection이면 다시 만들고, journal이면 Time Travel과 주간 백업 |
| <a id="failure-mode-r09"></a>R2 업로드 중단 | SHA-256 불일치 | `uploads` 행 | 같은 `photoId`로 다시 올린다 |
| <a id="failure-mode-r10"></a>GitHub 불가용, rate limit | adapter의 typed failure | 제보 행은 D1에 있다 | Workflow 재시도, Cron이 다시 시작 |
| <a id="failure-mode-r11"></a>OS가 저장소를 비움(iOS, Android) | 앱이 열릴 때 캐시가 비어 있음 | 잃는 것은 캐시와 보내지 않은 command | 서버에서 다시 받는다. 올리지 못한 수를 늘 보인다 |
| <a id="failure-mode-r12"></a>기기에 쓰지 못함(저장 공간 부족 등) | `outbox`의 `put` 오류 | 그 command | 그 자리에서 "기록하지 못했어요"를 보인다. DB를 지우지 않는다 |
| <a id="failure-mode-r13"></a>QUERY가 중간에서 막힘 | 읽기가 400, 405, 501로 온다 | 그 읽기 | 증분 0의 smoke가 먼저 잡는다. 막히는 경로에만 GET을 더한다 |
| <a id="failure-mode-r14"></a>session 만료, 초대 취소 | 401, 403 | outbox를 멈춘다(버리지 않는다) | 다시 로그인하면 이어서 보낸다 |
| <a id="failure-mode-r15"></a>CPU 10 ms 초과 | 로그의 CPU 시간 | 그 요청 | 유료 요금제(9장 결정 4) |

## 7.3 결정의 되돌리기 난이도

| 결정 | 되돌리기 | 왜 |
| --- | --- | --- |
| <a id="reversibility-r01"></a>event의 종류와 payload의 뜻 | 어렵다 | journal은 영구다 |
| <a id="reversibility-r02"></a>kernel 계약, port 선언의 모양, plugin 계약의 칸 | 어렵다 | 모든 plugin이 기댄다 |
| <a id="reversibility-r03"></a>operation과 collection의 이름, 입력 | 중간 | 새 이름으로 바꾸고 옛 client는 거절한다. 그래서 collection의 이름은 증분 1 전에 journey가 본다(9장 결정 21) |
| <a id="reversibility-r04"></a>D1인가 Durable Object인가 | 쉽다 | 같은 port의 다른 adapter. journal을 옮기고 projection을 다시 만든다 |
| <a id="reversibility-r05"></a>D1인가 Neon인가 | 중간 | schema 파일과 SQL adapter를 다시 쓰고 journal을 옮긴다. domain과 application은 그대로다 |
| <a id="reversibility-r06"></a>Workers인가 다른 런타임인가 | 어렵다 | 저장, 실행 엔진, 배포가 함께 바뀐다([0016](adr/0016-runtime-and-alternatives.md)) |
| <a id="reversibility-r07"></a>better-auth | 중간 | port 뒤에 있지만 사용자 표를 옮겨야 한다 |
| <a id="reversibility-r08"></a>projection schema | 쉽다 | 버리고 다시 만든다 |
| <a id="reversibility-r09"></a>프런트의 상태 library | 쉽다 | 경계가 폴더다 |

## 8. 적용 증분 순서

| 증분 | 내는 것 | 끝나는 조건 |
| --- | --- | --- |
| <a id="increment-r01"></a>0. 뼈대 | 모노레포, `bun run check`의 모든 검사, `check:seeded`, CI, 빈 Worker 배포(dev), kernel과 `defineSetup`·`defineApp`, operation 하나(`GET /v1/status`)가 HTTP와 CLI에서 같은 envelope으로 답함, QUERY로 읽는 list 하나, 생성물 대조 | 위반을 심으면 각 검사가 실패한다. `atip check` L1 통과. 대표 요청의 CPU p99를 쟀다. D1 batch 위의 idempotency suite가 로컬과 원격에서 통과한다. trigger가 든 migration이 `--local`과 `--remote`에 적용된다. `curl -X QUERY`가 dev Worker에 닿고 두 기기의 앱 안 `fetch`가 QUERY를 보낸다. test용 plugin을 setup에서 빼면 그 route와 명령이 사라지고, 배열에서만 빼면 compile되지 않는다 |
| <a id="increment-r02"></a>1. 얇은 한 줄기 | Google 로그인(초대)과 로그아웃, 단건 일정 추가·함·삭제, 월 보기, journal + projection, outbox 뼈대(Dexie), PWA 설치 | 두 기기의 설치한 앱에서 로그인하고 일정을 적고 함으로 바꾼다. 4.7의 절차로 로그인 뒤 session이 남는지 두 기기에서 확인했다. 로그아웃 뒤 다른 계정이 로그인해도 앞 사람의 대기 쓰기가 올라가지 않고 남는다 |
| <a id="increment-r03"></a>2. 제보 | 제보 화면, Workflow, GitHub issue, 내가 보낸 제안 | 또뚱이가 보낸 제보가 issue로 뜬다. GitHub를 끊고 보내도 나중에 뜬다 |
| <a id="increment-r04"></a>3. 미룸, 언젠가, 반복 | schedule-status, someday-list, monthly-repeat, plan-suggest | brief의 흐름대로 된다 |
| <a id="increment-r05"></a>4. 루틴 | routine-manage, routine-check, 쉬는 날, extra-sticker | 쉬는 날이 분모에 없다. 요일을 바꾸거나 보관해도 지난 주의 회차 수와 스티커가 그대로다. 오늘 스티커를 붙인 루틴의 요일 변경은 내일부터 적용된다 |
| <a id="increment-r06"></a>5. 하루 기록 | 감정(목록 편집), 한 줄, 일기, 사진 여러 장 | 사진이 EXIF 없이 저장되고 로그인 없이는 열리지 않는다. iPhone에서 고른 HEIC와 큰 사진, Android에서 고른 사진이 줄어서 올라간다 |
| <a id="increment-r07"></a>6. 성장 | month-banner, growth-stats, moments-gallery, 이 달의 한 장 | 숫자가 domain 함수 하나에서 나온다. 달력 아래 한 줄, 성장 탭, 이 달의 한 장의 숫자가 같다. 오늘 계획한 안함 일정이 분모에 든다 |
| <a id="increment-r08"></a>7. offline 완성 | 조회 캐시 영속, 낙관적 갱신, 반영하지 못한 기록 화면, 오래된 캐시 버리기 | 두 기기에서 비행기 모드로 적고 켜면 올라간다 |
| <a id="increment-r09"></a>8. data 안전 | 내보내기(JSON, `.ics`), 미리보기 뒤 가져오기, 주간 백업, 첫 달의 시작 동작(onboarding-empty) | 내보낸 번들을 빈 계정에 가져오면 같은 화면이 된다. 충돌하는 기록은 건너뛰고 미리보기와 결과에 이유별 수가 보인다. 새 계정에 샘플 기록이 없다 |
| <a id="increment-r10"></a>9. CLI와 MCP 넓히기 | CLI level L2, `/mcp` | `atip check` L2. MCP client로 일정을 더한다 |

## 9.1 journey가 정할 결정

| # | 결정 | 제안 | 답이 다르면 바뀌는 것 |
| --- | --- | --- | --- |
| <a id="open-dec-r01"></a>1 | "microkernel"의 뜻. **지정됨(2026-11-25의 원문)**: 작은 kernel 위에 자체 plugin을 setup에서 골라 꽂는다. 남은 확인은 forca 세션의 해석 둘이다(가정): 제3자 plugin은 목표가 아니다, 전략 후보도 setup에서 고른다 | 이 해석대로 | 제3자 plugin이 목표면 4.1에 격리와 버전 협상이 필요하다 |
| <a id="open-dec-r02"></a>2 | "durable"의 뜻. **지정됨(2026-11-25)**: "그리고 durable 은.. 뭐 너가 해석한게 맞아. durable object 를 써도 되긴하지만." 남은 결정이 없다 | — | — |
| <a id="open-dec-r03"></a>3 | 나봄로그를 effectrum의 pilot으로 삼나. 지금은 library 없이 모양만 따른다(가정) | 모양만 | `@nabom/kernel`을 effectrum의 package로 바꾸는 시점 |
| <a id="open-dec-r04"></a>18 | 일찍 해낸 일과 분모. **결정됨(위임)**: 일찍 해낸 일은 계획한 날이 와도 분모에 돌아오지 않는다. 보너스 스티커로만 센다(`docs/design/decisions.md`의 "일찍 해낸 일과 분모" 결정). 앞 판에서는 가정이었다 | — | 4.4의 `P`, [0005](adr/0005-time-and-metrics.md) |
| <a id="open-dec-r05"></a>4 | Workers 무료(호출당 CPU 10 ms)로 시작하나, 유료(월 $5)로 시작하나 | 무료로 시작하고 증분 0에서 잰다. p99가 7 ms를 넘으면 유료. 유료도 쓰지 않겠다면 Vercel Hobby로 옮긴다([0016](adr/0016-runtime-and-alternatives.md)) | [0015](adr/0015-observability-cost-privacy.md) |
| <a id="open-dec-r06"></a>5 | 검사와 CI를 어디서 돌리나. 팀의 `pack-effect-ts`는 사설 registry에 있다 | 사설 registry에 닿는 runner. 안 되면 팩 없이 dependency-cruiser와 `tools/arch-check`로만(둘 다 두지 않는다) | [0001](adr/0001-layers-and-lint.md) |
| <a id="open-dec-r07"></a>6 | 운영자가 다른 사람의 기록 내용을 읽을 수 있나 | 못 읽는다 | 4.2의 audience, 4.7의 `Authorizer` |
| <a id="open-dec-r08"></a>7 | 뗀 사진의 bytes와 지운 글을 얼마나 남기나 | event는 영구. 뗀 사진 bytes는 30일 뒤 삭제. "완전히 지우기"는 별도 command | [0004](adr/0004-journal-and-projections.md), [0010](adr/0010-photo-pipeline.md) |
| <a id="open-dec-r09"></a>8 | GitHub 인증 | GitHub App | [0013](adr/0013-feedback-to-github.md) |
| <a id="open-dec-r10"></a>9 | 바꾼 이유를 `change`와 `correction`으로 나누나 | 나눈다. 화면의 흔적은 `change`만 | [0004](adr/0004-journal-and-projections.md) |
| <a id="open-dec-r11"></a>10 | CLI와 MCP의 자격 증명을 better-auth의 무엇으로 내나 | 웹 설정에서 발급하는 개인 token | [0009](adr/0009-auth-better-auth.md) |
| <a id="open-dec-r12"></a>11 | 내가 보낸 제안에 journey의 답글을 보이나 | 상태만 | [0013](adr/0013-feedback-to-github.md) |
| <a id="open-dec-r13"></a>12 | 프로토타입 기록 이관. **결정됨(위임)**: 증분 8에 넣지 않는다. 또뚱이의 프로토타입에 옮길 기록이 있다고 확인되면 한 번 쓰는 가져오기를 별도 change로 만든다(`docs/design/decisions.md`의 "프로토타입 기록 이관" 결정) | — | [0014](adr/0014-backup-export.md) |
| <a id="open-dec-r14"></a>13 | 이 달의 한 장과 늦은 기록. **결정됨(위임)**: 뒤늦은 기록을 반영한다. 한 장은 볼 때마다 계산한다(`docs/design/decisions.md`의 "이 달의 한 장과 늦은 기록" 결정) | — | [0005](adr/0005-time-and-metrics.md) |
| <a id="open-dec-r15"></a>14 | 이번 달 숫자의 범위. **결정됨(위임)**: 오늘까지다. 오늘 아직 안함인 일정도 분모에 든다. 달력 아래 한 줄과 성장 탭이 같은 규칙으로 센다(`docs/design/decisions.md`의 "이번 달 숫자의 범위" 결정) | — | [0005](adr/0005-time-and-metrics.md) |
| <a id="open-dec-r16"></a>15 | 반복의 "전체 삭제"는 지난 회차의 기록을 남기나 | 남긴다(어제까지로 끝낸다) | [0006](adr/0006-plan-model.md) |
| <a id="open-dec-r17"></a>16 | "더 해냄"을 일정에도 기록하나 | 루틴의 회차 없는 날 스티커로만 | [0006](adr/0006-plan-model.md) |
| <a id="open-dec-r18"></a>17 | Cloudflare 계정과 도메인, issue 저장소. 계정은 `personal` profile, 도메인은 `nabom.chorok.day`로 정해져 배포됐다(3.4). 남은 것은 issue 저장소다 | private 저장소 | 3.4 |
| <a id="open-dec-r19"></a>19 | MCP tool의 단위. 승인된 팀 규칙은 operation마다 tool 하나이고 "영역마다 tool 하나, `op`는 operation 이름"은 승인을 기다리는 수정안이다 | 수정안대로(plugin마다 tool 하나) | [0003](adr/0003-one-declaration-three-surfaces.md) |
| <a id="open-dec-r20"></a>20 | 읽기의 paging을 어디에 두나. Main이 전한 지시는 body에 `page`를 적었고, 승인된 팀 규칙은 `limit`과 `cursor`를 URL에 두고 body에 넣지 않는다 | 팀 규칙대로(URL) | [0003](adr/0003-one-declaration-three-surfaces.md) |
| <a id="open-dec-r21"></a>21 | collection의 이름(`plan-items`, `plan-series`, `feedback-reports`, 뿌리의 `summarize` 등) | 4.2의 표 | [0003](adr/0003-one-declaration-three-surfaces.md) |
| <a id="open-dec-r22"></a>22 | 기기 압축이 한 플랫폼에서 서지 않으면 Cloudflare Images로 가나. 원본이 서버를 지나게 된다 | 증분 5의 기기 확인 뒤에 정한다 | [0010](adr/0010-photo-pipeline.md) |

## 9.2 위험과 대응

| 위험 | 영향 | 대응 |
| --- | --- | --- |
| <a id="risk-r01"></a>Workers 무료의 CPU 10 ms 안에 Effect, better-auth, drizzle이 들어가는지 재지 않았다. Workflow step의 무료 CPU는 10 ms다 `[확인]`. DB를 Neon으로 바꿔도 같은 위험이다 | 요청 실패 | 증분 0에서 가장 먼저 잰다 |
| <a id="risk-r02"></a>설치한 앱(iOS, Android)에서 Google로 나갔다 돌아올 때 session이 유지되는지 확인하지 못했다 | 로그인 불가 | 증분 1에서 4.7의 절차로 두 기기에서 확인한다. 안 되면 better-auth의 `idToken` 로그인으로 교체한다 |
| <a id="risk-r03"></a>QUERY가 나봄로그의 workers.dev 주소와 실제 두 기기에서 지나가는지 확인되지 않았다. 다른 층은 조사의 실험이 확인했다 | 읽기 전체 | 증분 0의 smoke. 막히는 경로에만 GET을 더한다 |
| <a id="risk-r04"></a>drizzle의 `toSQL()` 결과를 `D1Client.batch`의 statement로 넘기는 방법을 확인하지 못했다. D1 binding의 `prepare().bind()`와 `batch()`로 넘기는 길은 로컬 실험으로 확인됐다 | `commit`의 구현 | 증분 0에서 하나로 정한다 |
| <a id="risk-r05"></a>D1 batch 위의 idempotency 순서, trigger, 표식 조건은 로컬 workerd에서 확인됐고 원격 D1에서는 확인되지 않았다 | 중복 적용, append-only | 증분 0의 conformance suite를 원격에도 돌린다. 다르면 4.5의 B안을 연다 |
| <a id="risk-r06"></a>`wrangler d1 migrations apply`가 여러 줄 trigger(`BEGIN … END;`)를 그대로 적용하는지 확인되지 않았다 | trigger migration | 증분 0에서 `--local`과 `--remote`로 migration 하나를 적용한다. trigger는 안전망이라 실패해도 쓰기 경로와 suite가 남는다 |
| <a id="risk-r07"></a>better-auth의 drizzle adapter가 drizzle 1.0.0-rc와 D1에서 도는지, 기본 entry와 `relations-v2` entry 중 무엇을 써야 하는지 확인하지 못했다 | 로그인 | 증분 1에서 정한다 |
| <a id="risk-r08"></a>drizzle 1.0은 rc다(rc.6). TypeScript 7.1은 beta다. kino는 drizzle rc.4에 patch를 댔다(`kino/patches/`) | upgrade 비용 | 버전을 catalog 한 곳에 고정한다. stable이 나오면 올린다 |
| <a id="risk-r09"></a>vite-plus + Cloudflare Vite plugin + PWA plugin의 `vp build`는 조사의 실험에서 통과했다. PWA plugin이 Worker 산출물 폴더에도 `registerSW.js`와 manifest를 낸다 | 배포물 | 증분 0에서 산출물을 검사해 뺀다 |
| <a id="risk-r10"></a>고정한 Cloudflare 도구의 묶음(wrangler 4.164.0, miniflare 5.20261117.0-beta)이 조사의 D1 실험(miniflare 4.20260730.0)과 다른 workerd다. miniflare 5는 beta tag다. wrangler는 latest가 아니다 | 로컬 실험의 근거가 한 단계 멀어진다 | 증분 0의 conformance suite를 이 판과 원격에서 돈다. `compatibility_date`는 이 workerd의 날짜(2026-11-17)로 둔다. lockfile 검사가 workerd가 하나인지 본다 |
| <a id="risk-r11"></a>`@journeykit/atip` 0.1.1이 workerd에서 도는지 확인하지 못했다 | 계약 공유 | contract는 Schema와 `defineError`만 쓰고 runner는 CLI(bun)만 쓴다. 증분 0에서 확인 |
| <a id="risk-r12"></a>MCP의 최신 revision은 서버를 OAuth 2.1 resource server로 본다. 개인 token이 client들과 맞는지 모른다 | 증분 9 | 그때 확인한다(결정 10) |
| <a id="risk-r13"></a>Effect 4.1.5의 `McpServer`는 unstable 표시가 붙어 있다(비공개 자료 `04-effect-ecosystem` 7장) | effect를 올릴 때 `/mcp`가 깨질 수 있다 | `edge-mcp` 하나에 가둔다. 기록원본에 닿지 않는다. effect를 올릴 때 MCP의 smoke를 돈다 |
| <a id="risk-r14"></a>iPhone의 HEIC 변환과 큰 사진, Android Chrome의 같은 경로를 기기에서 확인하지 못했다 | 사진 | 증분 5에서 두 기기로 확인한다. 안 되면 결정 22 |
| <a id="risk-r15"></a>OS가 보내지 않은 command를 담은 저장소를 비울 수 있다 | 최근 기록 유실 | 올리지 못한 수를 늘 보인다. online이면 바로 보낸다 |

## 10. ADR 색인

| # | 제목 | 근거 |
| --- | --- | --- |
| <a id="adr-r01"></a>[0001](adr/0001-layers-and-lint.md) | oqa의 layer와 검사 장치를 첫 커밋부터 | 지정 |
| <a id="adr-r02"></a>[0002](adr/0002-kernel-and-modules.md) | kernel과 plugin: better-auth식 setup, effectrum의 계약 | 지정(뜻), 제안(계약의 모양) |
| <a id="adr-r03"></a>[0003](adr/0003-one-declaration-three-surfaces.md) | 한 번 선언한 port에서 API·CLI·MCP | 지정 |
| <a id="adr-r04"></a>[0004](adr/0004-journal-and-projections.md) | journal과 projection | 지정(원칙), 제안(방법) |
| <a id="adr-r05"></a>[0005](adr/0005-time-and-metrics.md) | 달력 날짜와 기록 시각, 지표 | 제안 |
| <a id="adr-r06"></a>[0006](adr/0006-plan-model.md) | 계획 항목, 옮김 link, 반복과 회차 override, 언젠가, 루틴 | 지정(원칙), 제안(모델) |
| <a id="adr-r07"></a>[0007](adr/0007-d1-drizzle-storage.md) | D1과 drizzle. Neon은 B안, Durable Object는 허용된 선택지 | 지정, 제안 |
| <a id="adr-r08"></a>[0008](adr/0008-sync-outbox-pwa.md) | 서버 권위, outbox, PWA(iOS와 Android) | 지정(두 플랫폼, Dexie 허용), 제안(구조) |
| <a id="adr-r09"></a>[0009](adr/0009-auth-better-auth.md) | better-auth + Google + 초대 | 지정 |
| <a id="adr-r10"></a>[0010](adr/0010-photo-pipeline.md) | 사진 | 지정(장수 제한 없음), 제안(기기에서 압축) |
| <a id="adr-r11"></a>[0011](adr/0011-frontend-state.md) | 프런트의 구조와 상태 경계 | 지정(도구), 제안(경계) |
| <a id="adr-r12"></a>[0012](adr/0012-durable-execution.md) | durable 실행: `pending`, Workflows, Cron | 지정(뜻), 제안(방법) |
| <a id="adr-r13"></a>[0013](adr/0013-feedback-to-github.md) | 제보를 GitHub issue로 | 지정 |
| <a id="adr-r14"></a>[0014](adr/0014-backup-export.md) | 백업과 내보내기 | 제안 |
| <a id="adr-r15"></a>[0015](adr/0015-observability-cost-privacy.md) | 관측, 비용, 개인 자료 | 지정(원칙), 제안(방법) |
| <a id="adr-r16"></a>[0016](adr/0016-runtime-and-alternatives.md) | 런타임: Workers 하나, B안과 전환 조건 | 지정(Cloudflare), 제안(Workers 하나) |
