# 나봄로그 아키텍처

작성일 2026-11-24. 상태: 제안(journey 승인 전). 이 문서는 나봄로그의 전체 구조, 영역마다 어떻게 작동하는지, 어떤 순서로 만드는지를 정한다. 읽고 나면 어느 package에 무엇을 두는지, API·CLI·MCP가 어떤 선언 하나에서 나오는지, 각 결정이 어느 ADR에 있는지 알 수 있다.

읽는 순서는 전체 아키텍처(3장), 영역별 작동 방식(4장), 적용 순서(8장)다. 선례와 버린 옵션은 5장과 6장에 모았다.

표기:

- **지정**: journey가 말한 것이다. **제안**: journey가 말하지 않아 내가 고른 것이다. **가정**: journey의 말을 내가 해석한 것이다. 가정은 9장 열린 결정의 맨 위에 있다.
- `[확인]`: 이 세션에서 1차 출처(파일, 공식 문서, package)를 직접 읽었다. `[기억]`: 내 지식에서 왔고 구현 전에 확인해야 한다. `[INFERENCE]`: 근거에서 내가 끌어낸 추론이다.
- 레포 약칭: kino, oqa, sprix, agent-memory, agent-governance, forca, vivid-ui, eevee, atip, effectrum은 이 저장소 밖의 팀 저장소다. 공개되지 않은 것이 많고, 본문의 경로는 각 저장소의 루트에서 시작한다. effectrum은 2026-11-22 판을 읽었다.
- 사용자는 또뚱이, 운영자는 journey다.

## 1. 한눈에

나봄로그는 Cloudflare Worker 하나가 PWA와 API를 같은 출처로 내보내는 Effect 4 모노레포다. PWA는 Android(Chrome)와 iOS(Safari) 둘 다에서 같은 코드로 돈다. 또뚱이는 Android를, journey는 iOS를 쓴다. 작은 kernel(공유 계약) 위에 제품 자신의 plugin 일곱 개(canon subject마다 하나)를 setup에서 골라 꽂는다. better-auth가 자기 plugin을 `plugins: [...]`에서 고르는 것과 같은 방식이다. plugin의 port를 한 번 선언하면 API·CLI·MCP가 그 선언에서 나온다. 또뚱이의 모든 변경은 지워지지 않는 journal에 event로 쌓이고, 화면이 읽는 표와 뒤에서 도는 일은 commit된 event와 사실에서 시작한다.

| 영역 | 무엇을 하나 | 근거 | ADR |
|---|---|---|---|
| 구조·lint | oqa의 layer package와 검사 장치를 첫 커밋부터 켠다 | 지정 | [0001](adr/0001-layers-and-lint.md) |
| kernel과 plugin | 작은 kernel 위에 제품 자신의 plugin 일곱 개를 setup에서 골라 꽂는다(better-auth 방식). kernel 계약 여섯 개의 모양은 effectrum에서 가져온다 | 지정(microkernel의 뜻), 제안(계약의 모양) | [0002](adr/0002-kernel-and-modules.md) |
| 계약 | published port의 spec 하나가 API·CLI·MCP·웹 client의 원천이다. 읽기는 HTTP QUERY와 MongoDB 규격의 `where`, 경로는 `/v1/{collection}`. envelope와 failure code는 atip | 지정 | [0003](adr/0003-one-declaration-three-surfaces.md) |
| 기록 | append-only journal과 projection. "모든 변경은 기록" | 지정(원칙), 제안(방법) | [0004](adr/0004-journal-and-projections.md) |
| 시간·지표 | 달력 날짜와 기록 시각을 나눈다. 완료율·다시 챙긴 일·보너스 스티커는 순수 함수 | 제안 | [0005](adr/0005-time-and-metrics.md) |
| 일정 모델 | 미룸은 상태가 아니라 link다. 반복은 규칙과 회차 override. 언젠가는 명시적 배치 | 지정(원칙), 제안(모델) | [0006](adr/0006-plan-model.md) |
| 저장 | D1 하나가 기록원본, ORM은 drizzle. Neon + Hyperdrive는 전환 조건이 있는 B안이다. Durable Object는 허용된 선택지이고 지금은 쓸 이유가 없다 | 지정(Cloudflare, drizzle), 제안(D1) | [0007](adr/0007-d1-drizzle-storage.md) |
| 동기화·PWA | 서버가 권위다. 기기는 command outbox와 조회 캐시만 가진다. 저장소는 Dexie다. iOS와 Android에 같은 코드 | 지정(두 플랫폼, Dexie 허용), 제안(구조) | [0008](adr/0008-sync-outbox-pwa.md) |
| 인증 | better-auth + Google + 초대 allowlist | 지정 | [0009](adr/0009-auth-better-auth.md) |
| 사진 | 장수 제한 없이 붙인다. 기기에서 줄이고 EXIF를 지운 뒤 R2에 쓴다. Cloudflare Images는 B안 | 지정(제한 없음, 압축), 제안(기기에서) | [0010](adr/0010-photo-pipeline.md) |
| 프런트 | FSD, TanStack Router/Query, zustand, jotai, motion의 역할 경계 | 지정(도구), 제안(경계) | [0011](adr/0011-frontend-state.md) |
| durable 실행 | 끝나지 않은 일은 `pending`으로 답하고 Workflows가 끝낸다. 주기 일은 Cron | 지정(durable의 뜻), 제안(방법) | [0012](adr/0012-durable-execution.md) |
| 제보 | 앱 안 제보가 서버를 거쳐 GitHub issue가 된다 | 지정 | [0013](adr/0013-feedback-to-github.md) |
| 내보내기 | JSON 번들(journal + snapshot)이 정본, iCalendar는 상호운용용 | 제안 | [0014](adr/0014-backup-export.md) |
| 관측·비용·개인 자료 | 내용 없는 구조화 로그, 무료 한도, 수집하지 않는 것의 목록 | 지정(원칙), 제안(방법) | [0015](adr/0015-observability-cost-privacy.md) |
| 런타임 | Workers 하나. Containers와 Vercel Hobby는 전환 조건이 있는 B안 | 지정(Cloudflare), 제안(Workers 하나) | [0016](adr/0016-runtime-and-alternatives.md) |

journey가 정해야 할 것은 9장에 있다. 맨 위는 가정이다: effectrum을 library로 쓰지 않고 모양만 따른다는 것, 일찍 해낸 일을 분모에 넣지 않는다는 것.

journey가 구조에 대해 한 말이다(2026-11-25에 Main이 전달했다. forca 세션이 journey에게 직접 받은 원문이다).

> 마이크로 커널은 얼만큼 확장성있게인가인데. … 구조 자체가 유연해야한다는거지. better-auth 가 하는 식으로 자체 플러그인들을 골라서 셋업할 수 있다거나. 그래서 hexagonal, microkernel, eda, 를 말한거야. 기본적인 DDD 적인 사고도 필요한거고. 그래서 effect-ts 를 쓰는거지. computational, mathmatical 한 부분은 rust로 하고. 그래서 atip 도 rust, effect 이렇게 있는거잖닝

| journey의 말 | 이 설계에서의 뜻 | 치르는 것 | 어디 |
|---|---|---|---|
| hexagonal | 업무 규칙은 port만 알고 기술은 adapter에 있다. D1, R2, better-auth, GitHub가 바뀌어도 규칙이 남는다 | port와 옮기는 코드 | 3.3 |
| microkernel | 작은 kernel 위에 제품 자신의 plugin을 setup에서 골라 꽂는다. 기능을 하나씩 더하고 뺀다 | plugin 계약의 칸은 바꾸기 어렵다 | 3.2, 4.1 |
| EDA | commit된 event와 사실이 projection, 동기화, 내보내기, 뒤에서 도는 일의 원천이다. 쓰는 쪽은 읽는 쪽을 모른다 | 같은 batch의 projection을 빼면 반응이 늦게 온다 | 4.3 |
| DDD | plugin이 bounded context이고 aggregate가 불변식의 경계다. 화면의 낱말과 code의 낱말이 같다 | 낱말 표를 지켜야 한다 | 4.4 |
| effect-ts | 위 넷을 type으로 적는 언어다: Schema(계약), `Context.Service`(port), Layer(조립), tagged error(failure) | 4.13의 검사 장치 | 4.2, 4.13 |
| rust | 계산이 무거운 부분의 언어다. 나봄로그에는 지금 그런 부분이 없어 쓰지 않는다. 옮길 조건을 적었다 | — | 4.14 |

journey가 설계 보고를 보고 한 말이다(2026-11-25. 띄어쓰기까지 원문 그대로 옮겼다). 조사는 비공개 자료 `04-effect-ecosystem`과 `05-platform-and-sync`가 했다.

| journey의 말 | 이 설계에서 | 근거 | 어디 |
|---|---|---|---|
| "일단 PWA 는 ios, android 둘 다야. 그 나는 ios 지만 또뚱이는 android 를 쓰거든." | 코드는 하나다. 두 플랫폼의 차이 표와 시험 절차를 두었다. 확인은 두 기기에서 한다 | 지정 | 4.6, 4.7, 4.8, 8장 |
| "그리고 durable 은.. 뭐 너가 해석한게 맞아. durable object 를 써도 되긴하지만." | durable은 "받은 일을 잃지 않는다"는 성질이다. Durable Object는 허용된 선택지이고 지금은 쓸 이유가 없다 | 지정 | 4.5, 0012, 0016 |
| "첨부할 수 있는 이미지 수는 당장은 제한하지말고. 대신 클라이언트에서 미리 압축해서 주거나 서버에서 압축하는 cloudflare 의 image 관련 기능을 쓰든 해야겠지." | 장수 제한이 없다. 기기에서 압축한다. Cloudflare Images는 B안이다 | 지정(제한 없음), 제안(기기에서) | 4.8, 0010 |
| "client server sync 는 linear-sync-engine 분석자료가 있을꺼야. 참고하면 되고." | 그 분석과 맞춰 봤다. 구조는 그대로이고 오래된 캐시를 버리는 규칙을 더했다 | 지정(참고), 제안(유지) | 4.6, 0008 |
| "deps-cruiser 최신은 ts 7.1 beta 까지 지원해. deps 최신 상태로 봐야지. 쓰는 라이브러리들을." | 버전을 2026-11-25의 npm 기준으로 고정했다. TypeScript는 7.1.0-beta다 | 지정 | 4.13, 0001 |
| "cf 에 workers 말고도 container 서비스도 있어." | Workers 하나로 간다. Containers는 B안이다 | 제안 | 0016 |
| "그 cli, mcp, http 한 표면은 이미 구현해놓은게 있지 않아 다른데서?" | kino `apps/kino`의 구조를 선례로 삼는다. 콜론 경로는 따르지 않는다 | 지정 | 4.2, 0003 |
| "내가 http 의 QUERY 메소드를 쓰라고 했는데 가이드 문서가 잘못된듯." "아니 :query 는 안쓰고. QUERY http method 로 하는게 맞지?" "쿼리 body 는 mongodb 규격인거 알지?" "내가 저거 콜론 쓰지말라고 했던거 같은데." | 읽기는 `GET`과 `QUERY`, 조건은 `{ where, sort, include }`, 경로에 콜론이 없다 | 지정 | 4.2, 0003 |
| "음.. db 가 확실하지 않으면. neon 을 쓸까해. supabase 는 싫더라. 그냥 pg 가 아니여서." | D1의 불확실은 실험으로 풀렸다. D1을 유지하고 Neon을 B안으로 둔다(Workers에서 닿는 길은 Hyperdrive다). Supabase는 후보가 아니다 | 지정(조건, Supabase 제외), 제안(D1 유지) | 4.5, 0007 |
| "free plan 기준 vercel 로 갈 수도 있고." | B안이다. 전환 조건을 적었다 | 제안 | 0016 |
| "https://github.com/lucas-barake/effect-local 뭐 이런것도 있더라."와 awesome-effect 목록 | effect-local은 참고만 한다. Cloudflare용 Effect library는 의존에 넣지 않는다 | 제안 | 5.2, 5.4 |
| "그리고 처음부터 설계는 나랑 또뚱이 둘만 올 수 있는 구조가 아니라 여러명이 쓸 수 있는 구조는 맞지?" | 맞다. 사람 수의 상한은 구조에 없다 | 지정 | 2.4 |
| "그.. indexedDB. 써도 되는데, dexie 같은거 끼어서 써도 돼. 왠만하면 관리되면 좋으니까." | outbox와 캐시의 저장소는 Dexie다 | 지정(허용), 제안(채택) | 4.6, 0008 |

## 2. 무엇을 풀고 무엇을 지키나

### 2.1 문제

또뚱이는 계획을 세우고, 한 일을 표시하고, 미룬 일을 다시 잡고, 하루의 감정·한 줄·일기·사진을 남긴다. 종이로는 "얼마나 했는지"가 보이지 않는다. Gemini 프로토타입은 기록을 기기 한 대의 localStorage에 두어 사진 몇 장에 저장이 조용히 실패한다(`docs/reverse-spec/prototype-analysis.md` §6).

도메인 어휘를 걷어내면 구조는 넷이다. 선례는 이 모양으로 찾았다(5장).

1. 한 사람이 쓰는 append-only 기록과 그 파생 보기.
2. 계획 대 실적: 고정된 분모, 옮김 link, 뒤늦게 해낸 일의 별도 장부.
3. 끊기는 네트워크 위의 단일 작성자 쓰기.
4. 작고 안정된 kernel 위에 기능이 하나씩 붙는 제품.

범위는 `.canon/changes/*/brief.md` 23개다(`docs/reverse-spec/prototype-analysis.md` §7 요구 목록에 `feedback-report`를 더한 것).

### 2.2 약속과 실패의 정의

설계가 지켜야 하는 문장과, 무엇을 실패로 보는지, 어떻게 확인하는지다. 또뚱이가 마음을 바꾼 것은 실패가 아니다. 실패는 바뀌었어야 할 것이 둘 다 유효하게 남는 것이다.

| 약속 | 실패의 정의 | 확인 |
|---|---|---|
| 적은 기록은 사라지지 않는다 | 서버가 받았다고 답한 command의 event가 journal에 없다. 기기 outbox에 있던 command가 답 없이 없어진다 | port conformance suite(쓰기와 commit 사이에 끊김), 두 기기 확인(Android Chrome, iOS Safari) |
| 모든 변경은 기록으로 남는다 | projection의 행이 journal을 처음부터 접은 결과와 다르다. journal의 행이 고쳐지거나 지워진다 | 주 1회 전체 재생과 비교, DB trigger |
| 옮긴 일은 원래 자리에 흔적이 남고, 한 번만 센다 | 한 옮김 chain에 열린 항목이 둘이다. 같은 일이 원래 날과 목적지 양쪽 분모에 들어간다 | domain property test, canon scenario |
| 쉬는 날과 미룬 일은 완료율을 깎지 않는다 | 쉬는 날이 분모에 있다. 미룬 일이 원래 날짜의 안함으로 세어진다 | canon scenario |
| 앱은 계획과 기록을 스스로 바꾸지 않는다 | 또뚱이가 하지 않은 변경이 그의 journal에 있다(자정 자동 이월, 자동 함, 추천 자동 적용) | journal의 actor 검사: 모든 event의 actor가 그 사람이거나 그가 승인한 가져오기다 |
| 다른 사람의 기록은 읽히지 않는다 | 응답에 요청한 사람의 것이 아닌 행이 있다 | port마다 conformance suite의 거절 사례 |
| 개인 자료는 수집하지 않는다 | 로그, 제보의 자동 첨부, GitHub issue 본문에 제목·일기·한 줄·감정이 들어 있다 | 로그와 자동 첨부의 Schema에 자유 글 필드가 없다(4.12) |
| 사진의 위치 정보는 저장되지 않는다 | R2 객체에 EXIF가 있다 | 업로드 때 검사해 거절 |
| API·CLI·MCP는 같은 method에 같은 답을 한다 | 한 표면에만 있는 method가 있다. 같은 입력에 envelope이 다르다 | 세 표면이 한 표의 fold(type 검사), parity test |
| 화면은 계획을 평가하지 않는다 | 문구에 연체·실패·놓쳤·깨졌 같은 말이 있다 | 메시지 카탈로그의 금지어 검사 |

재는 것: 대표 method 세 개의 Worker CPU 시간, 기기의 "아직 올리지 못한 기록" 수와 가장 오래된 것의 나이, 제보가 issue가 되기까지의 시간. 사람이나 기록을 식별하는 값은 재지 않는다.

### 2.3 개인 자료 원칙

라이프로그는 전부 개인 자료다. journey의 원칙은 "개인 자료는 수집하지 않는다, 자동으로 바뀌는 것은 없다"이다(Main이 전달한 agent-memory 설계의 원칙). 이 설계에서의 뜻은 다음과 같다.

- 기록은 또뚱이의 D1 행과 R2 객체에만 있다. 분석 도구, 오류 수집 SaaS, 광고 SDK를 넣지 않는다.
- 운영자는 다른 사람의 기록 내용을 읽는 method를 갖지 않는다. CLI와 MCP는 로그인한 본인의 기록만 다룬다(제안. 9장 결정 6).
- 밖으로 나가는 것은 둘뿐이다. Google에는 로그인(이메일, 계정 식별자), GitHub에는 또뚱이가 직접 쓴 제보 글과 4.9의 자동 첨부.
- 무엇이 로그와 제보에 들어가고 들어가지 않는지는 4.9와 4.12의 표에 있다.

### 2.4 규모, 제약, 비목표

- **사용자 수**: 구조는 처음부터 여러 사람이다(journey의 물음 "여러명이 쓸 수 있는 구조는 맞지?"의 답). 사람마다 principal이 있고, journal의 순서(`seq`)가 사람마다 따로이며, 모든 행이 주인(owner)을 갖고, `Authorizer`의 규칙이 "자기 route의 resource만"이다. 몇 명이 쓰는지는 초대 목록이 정하고 code에 상한이 없다.
- **한 사람의 크기(추정)**: 하루 command 200개 이하, 사진 하루 3장 안팎(장수 제한은 없다). 10년이면 event 약 70만 건이다 `[INFERENCE]`.
- **용량 추정**: 아래 표는 무료 한도에 언제 닿는지의 계산이고 구조의 제한이 아니다. 2명으로 시작한다.

| 사람 | D1의 연 증가(사람당 약 70 MB. index와 projection 포함 추정) | R2의 연 증가(하루 3장, 장당 1.2 MB) | 먼저 닿는 것 |
|---|---|---|---|
| 2 | 0.14 GB | 2.6 GB | 무료 그대로. D1 500 MB에 약 3.5년, R2 10 GB에 약 4년 |
| 10 | 0.7 GB | 13 GB | 첫 해에 D1과 R2의 무료 한도를 넘는다. Workers Paid(월 $5)에서 D1은 DB당 10 GB, R2는 GB-월 $0.015다 |
| 100 | 7 GB | 130 GB | D1 DB 하나의 10 GB에 1–2년. 저장을 사람별로 나눈다(4.5의 다시 볼 조건). Google 동의 화면의 Testing 상태는 test user 100명까지라 앱을 게시해야 한다(4.7) |

한도의 출처: https://developers.cloudflare.com/d1/platform/limits/ , https://developers.cloudflare.com/r2/pricing/ `[확인: 2026-11-25]`.

- **제약(지정)**: Cloudflare(Workers, D1, R2, Workflows), effect-ts, atip, CLI·MCP·API 같은 계약, 읽기는 HTTP QUERY, hexagonal·microkernel·durable, PWA는 iOS와 Android, vite-plus·tanstack·zustand·jotai·motion, better-auth, drizzle, 최신 의존, lint·oxfmt·줄 수 제한·의존 경계, canon.
- **비목표**: 협업·공유, 알림, 점수·레벨·연속 기록, 행동 기반 추천, 자동 이월, 외부 캘린더 실시간 연동, 네이티브 앱.

## 3. 전체 아키텍처

### 3.1 컨텍스트

```mermaid
flowchart LR
  user["또뚱이: Android Chrome PWA<br/>journey: iOS Safari PWA"]
  op["journey<br/>CLI nabom, MCP client"]
  subgraph cf["Cloudflare"]
    worker["Worker nabom-log<br/>정적 에셋, /v1, /api/auth, /mcp"]
    d1[("D1<br/>auth, journal, projection, 제보")]
    r2[("R2<br/>사진, 백업")]
    wf["Workflows<br/>pending 작업 runner"]
    cron["Cron Trigger"]
    logs["Workers Logs"]
  end
  google["Google<br/>OAuth 2.0 / OpenID Connect"]
  github["GitHub<br/>Issues REST API"]

  user -- "HTTPS, 같은 출처" --> worker
  op -- "HTTPS, 개인 token" --> worker
  worker --> d1
  worker --> r2
  worker --> wf
  cron --> worker
  wf --> d1
  wf --> github
  worker -- "로그인" --> google
  worker --> logs
```

### 3.2 kernel, plugin, app

```mermaid
flowchart TB
  S["setup<br/>고른 plugin과 option"]
  K["kernel<br/>Ref, Call, Outcome, Event, Failure, Page<br/>plugin 계약, port wrapper, journal의 쓰기 경로"]
  subgraph plg["plugin (domain module = canon subject)"]
    account; data; schedule; routine; record; insight; app
  end
  subgraph adp["adapter module"]
    sql["sql-d1"]; blobs["blobs-r2"]; auth["account-better-auth"]; gh["app-issues-github"]; rt["runtime-cloudflare"]; ics["data-ics"]
  end
  subgraph edges["edge module"]
    http["edge-http"]; mcp["edge-mcp"]
  end
  A["app 정의(app.ts)와 composition root(app-layer.ts)<br/>kernel, setup, plugins, adapters, profile T1, commit"]
  L["Layer 하나<br/>Worker entry"]
  S --> A
  K --> plg
  K --> adp
  plg --> A
  adp --> A
  edges --> A
  A --> L
```

- **kernel**은 모든 plugin이 import할 수 있고 어느 plugin도 혼자 바꾸지 못하는 계약의 집합이다. plugin을 받아들이는 장치(plugin 계약의 type, port wrapper, journal의 쓰기 경로)도 여기 있다. 업무 규칙이 없다.
- **plugin**은 domain module을 앱에 꽂는 값이다. module은 단위의 이름이고, plugin은 그 단위가 조립에 내놓는 선언이다. 무엇을 기여하는지(port, event, projection, 표, 뒤에서 도는 일, 화면)를 정해진 칸에 적는다. canon subject 하나가 plugin 하나다. 제품 자신의 것만 있다.
- **adapter module**은 port 하나를 기술 하나로 구현한다. **edge module**은 published port를 전송 위에 올린다.
- **setup**은 이 제품이 어떤 plugin을 어떤 option으로 켰는지 적은 data다. 서버, 웹, CLI가 같은 setup을 읽는다.
- **app 정의**는 setup에 맞는 plugin과 adapter를 묶어 Layer 하나를 만드는 앱 자신의 코드다. 도구가 배선을 쓰지 않는다.

구조의 뜻은 journey의 것이다(1장의 원문). kernel 계약 여섯 개와 port, module, edge라는 낱말은 effectrum에서 가져왔다(`effectrum/docs/design/{vocabulary,kernel,module,composition}.md`). effectrum은 연구 초안이라 무엇을 따르고 무엇이 검증되지 않았는지는 4.1에 나눠 적었다.

### 3.3 package와 의존 규칙

module은 개념의 단위이고 package는 배포의 단위다(`effectrum/docs/design/vocabulary.md` "Module"). package는 oqa의 layer를 그대로 쓰고, 그 안에 module 이름의 폴더를 둔다.

```
packages/kernel        @nabom/kernel       Ref, Call, Outcome, Event, Failure, Page와 port·module 선언의 형.
                                           import는 effect의 stable export뿐
packages/domain        @nabom/domain       module별 순수 규칙: decide, evolve, 반복 전개, 지표. event payload Schema
packages/contract      @nabom/contract     module별 published port의 spec(collection과 operation. data와 type뿐이고 Effect service가 아니다),
                                           query parser(src/query.ts),
                                           failure registry, 웹 URL search Schema, setup(고른 plugin과 option. src/setup.ts)
packages/application   @nabom/application  port의 service tag(src/ports: published와 needed 둘 다), module별 구현(prepare, body),
                                           plugin 선언(src/<module>/plugin.ts), slot의 type, port wrapper
packages/adapters      @nabom/adapters     adapter module마다 폴더: sql-d1, blobs-r2, account-better-auth,
                                           app-issues-github, runtime-cloudflare, data-ics
apps/api               @nabom/api          app 정의(src/app.ts), composition root(src/app-layer*.ts),
                                           edge(src/edge-http, src/edge-mcp), Worker entry(src/main.ts)
apps/web               @nabom/web          React PWA(FSD). contract와 domain의 순수 함수만
apps/cli               @nabom/cli          bun CLI `nabom`. contract의 spec을 접어 HTTP로 부른다
tools/arch-check                           이 레포만의 구조 규칙
tools/seeded-violations.ts                 검사가 실제로 실패하는지 확인
```

```mermaid
flowchart TB
  web["apps/web"] --> contract
  web -. "순수 함수만" .-> domain
  cli["apps/cli"] --> contract
  edge["apps/api edge, main"] --> application
  edge --> contract
  root["apps/api app-layer*.ts"] --> adapters
  root --> application
  adapters --> application
  application --> contract
  application --> domain
  contract --> domain
  domain --> kernel
  contract --> kernel
```

의존은 안쪽으로만 간다. 규칙마다 검사가 있다. 검사 없는 규칙은 두지 않는다(`kino/AGENTS.md`의 "ID, 규칙, 검사" 표 관례).

| 규칙 | 검사 | 어디서 왔나 |
|---|---|---|
| kernel은 `effect`의 stable export만 import한다 | dependency-cruiser `kernel-only-stable-effect` | `effectrum/docs/design/kernel.md` "Form of a contract" |
| domain은 kernel, 자기 자신, `effect`의 data·Schema module만 import한다 | `domain-only-effect`, `domain-no-effect-runtime-modules` | `oqa/.dependency-cruiser.cjs` |
| contract는 kernel, domain, `effect`, `@journeykit/atip`만 import한다 | `contract-reads-only-domain`, `atip-validate-in-tests-only` | 같은 파일 |
| application은 adapter, `@effect/platform-*`, `node:`, `bun:`, `cloudflare:*`를 import하지 않는다 | `application-uses-ports-only`, `application-no-builtins` | 같은 파일 |
| adapter module은 서로 import하지 않는다 | `adapters-do-not-import-each-other` | 같은 파일 |
| adapter를 import하는 곳은 `apps/api/src/app-layer*.ts`뿐이다. binding(`env`)도 거기서만 읽는다 | `only-composition-root-imports-adapters`, `tools/arch-check` `env-only-at-entry` | 같은 파일, `oqa/.agent-packs.yaml`의 같은 규칙(팩 없이 직접 구현) |
| `apps/web`과 `apps/cli`는 contract와 domain만 import한다 | `web-talks-http-only`, `cli-talks-http-only` | 같은 파일 |
| 순환이 없고, 풀리지 않는 import가 없고, src가 test를 import하지 않는다 | `no-circular`, `no-unresolvable`, `src-imports-no-tests` | 같은 파일 |
| domain module은 다른 module의 폴더를 import하지 않는다. 다른 module은 published port로만 만난다 | `modules-meet-through-ports` | `effectrum/docs/design/module.md` "A module never names another module, only ports" |
| module 코드는 SQL client를 import하지 않는다. 자기 module의 SQL facade만 쓴다 | `module-code-imports-no-sql-client` | `effectrum/docs/design/data.md` "How a module reaches its tables" |
| Effect의 HTTP·AI(MCP) module은 edge만 import한다 | `only-edges-import-transport` | `effectrum/docs/design/vocabulary.md` "Edge" |
| `drizzle-orm`은 `adapters/src/sql-d1`과 `adapters/src/account-better-auth`에만, `better-auth`와 `@better-auth/*`는 `adapters/src/account-better-auth`와 `apps/web/src/shared/auth`에만 | `drizzle-only-in-sql`, `better-auth-only-in-auth` | `kino/.dependency-cruiser.cjs`의 `application-does-not-import-adapters`가 drizzle을 막는 것 |
| spec의 operation과 구현의 키가 하나씩 짝이다 | tsc(완전성 type test), `tools/arch-check` `port-methods-implemented` | `kino/packages/contract/src/operations/table.ts`, `kino/apps/kino/test/operations/completeness.test-d.ts` |
| HTTP route는 spec의 fold로만 생긴다. 읽기는 `GET`·`QUERY`, 쓰기는 `POST`·`PATCH`·`DELETE`이고 경로에 콜론이 없다. collection은 복수 kebab-case다 | `tools/arch-check` `routes-follow-url-rules`(생성한 operation 목록을 검사한다) | 팀 URL 규칙(`…/2026-11-19-url-design/05-rules.md` 1절) |
| setup의 plugin, 서버와 웹의 `plugins` 배열, CLI가 접는 spec이 같다. event `type`의 첫 마디는 plugin id다. collection과 표는 한 plugin의 것이고 이름이 겹치지 않는다 | tsc(`defineApp`, `defineWeb`의 type), `tools/arch-check` `plugin-owns-its-names` | better-auth의 서버 plugin과 client plugin의 짝(https://www.better-auth.com/docs/concepts/plugins) |
| `dexie`는 `apps/web/src/shared/outbox`와 `shared/api`의 캐시 persister만 import한다 | `dexie-only-in-storage` | `pixel-forge/vite.config.ts`의 zustand import 제한과 같은 방식 |
| source 파일은 600줄, 웹 `ui/*.tsx`는 400줄을 넘지 않는다. 기준선 파일을 두지 않는다 | `tools/arch-check` `max-file-lines`, `max-component-size` | `oqa/.agent-packs.yaml`, `kino/tools/arch-check/config.ts` |
| 생성물은 생성기로만 만든다 | `bun run gen:check`(바이트 비교) | oqa의 후회(Main이 전달), `kino/package.json` `outputs:check` |
| 화면 문구는 `apps/web/messages/ko/*.json`에만 있고 Paraglide JS가 컴파일한 메시지 함수(`m.day_add()`)로 읽는다. 금지어가 없다 | tsc(없는 키와 빠진 매개변수는 compile되지 않는다), `bun run i18n:check`(컴파일러가 삼키는 경고, 파일 목록, 중괄호, 안 쓰는 문구), `tools/arch-check` `no-raw-korean`, `copy-denylist` | `oqa/tools/arch-check/rules-i18n.ts`, `kino/docs/agents/architecture-frontend.md` §5, `docs/design/system/copy.md` |
| 화면의 상호작용은 `apps/web/src/shared/ui`의 component로만 한다. pages, widgets, features, entities, app은 생 `<button>`, `<input>`, `<select>`, `<textarea>`, `<a>`와 `onClick`을 쓰지 않는다 | `tools/arch-check` `interaction-via-shared-ui` | `docs/design/decisions.md`의 "컴포넌트의 바탕" 결정, `docs/design/system/components.md` |

### 3.4 배포 토폴로지

| 리소스 | 이름 | 쓰임 | 한도(2026-11-24 무료 요금제) `[확인]` |
|---|---|---|---|
| Worker | `nabom-log`(운영. `nabom.chorok.day`), `nabom-log-dev`(dev. workers.dev) | 정적 에셋(SPA), `/v1/*`, `/api/auth/*`, `/mcp`, `scheduled`, Workflow class | 하루 100,000 요청, 호출당 CPU 10 ms. 정적 에셋 요청은 무료 |
| D1 | `nabom-log`(운영), `nabom-log-dev`(dev) | better-auth 표, journal, idempotency 기록, projection, 초대, 제보 | DB당 500 MB, 하루 쓰기 100,000행, 호출당 query 50개, Time Travel 7일 |
| R2 | `nabom-log-media`(운영), `nabom-log-media-dev`(dev) | 사진, 백업, 제보 스크린샷. 공개하지 않는다 | 10 GB-월, egress 무료 |
| Workflows | `FileFeedback`, `BuildExport`, `ApplyImport`, `RebuildProjections`, `PurgeAccount` | `pending`으로 답한 일을 끝낸다 | 하루 3,000 step, 상태 보존 3일 |
| Cron Trigger | 하루 1회 | 붙이지 않은 업로드 정리, 보존 기간이 지난 idempotency 기록 지우기, 끝나지 않은 작업 행(제보, 내보내기, 가져오기, 계정 삭제) 다시 시작, 주간 백업·재생 비교 | 계정당 5개 |
| Secret | `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `OPERATOR_EMAILS`, `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY`, `LINK_SIGNING_KEY`, `LOG_HASH_KEY` | `OPERATOR_EMAILS`는 이메일이라 설정 파일에 적지 않고 secret으로 넣는다 | 코드 배포가 secret을 건드리지 않는다(`eevee/packages/deploy/README.md`) |
| Var | `PUBLIC_BASE_URL`, `GITHUB_REPO`, `APP_BUILD` | 공개 값만. 운영의 `PUBLIC_BASE_URL`은 `https://nabom.chorok.day`다 | — |

- 지금 `apps/api/wrangler.jsonc`에 선언된 것은 Worker, D1, R2(`MEDIA`, 증분 5)다 `[확인: 2026-11-26]`. R2 bucket은 `cf --profile personal r2 buckets create`로 만든다. Workflows, Cron은 그것을 쓰는 증분에서 선언한다. 구현하지 않은 것을 미리 선언하지 않는다([0016](adr/0016-runtime-and-alternatives.md) 결정 5).
- 출처가 하나다. SPA와 API가 같은 도메인이라 cookie가 1st-party이고 CORS가 없다. 로컬에서도 같다(아래 표의 proxy).
- 환경은 셋이다. 저장소(D1, R2)는 환경마다 따로다.

| 환경 | 주소 | Worker와 D1 | 웹 앱 | 띄우거나 배포하는 명령 |
|---|---|---|---|---|
| 로컬 | 웹 `http://localhost:5173`, API `http://localhost:5175` | `vp dev`가 띄운 workerd와 로컬 D1 `[INFERENCE: 로컬 D1의 자리는 확인하지 않았다]`. 루트 `.env`를 `apps/api/.dev.vars`로 링크해 읽는다 | 웹 dev server가 `/v1`과 `/api`를 API(5175)로 proxy한다 | `bun run dev`(API), `bun run dev:web`(웹) |
| dev | `nabom-log-dev.<subdomain>.workers.dev` | `nabom-log-dev`, D1 `nabom-log-dev` | 싣지 않는다. 에셋은 `apps/api/public`뿐이다 | `bun run deploy:dev` |
| 운영 | `https://nabom.chorok.day`(custom domain. workers.dev는 끈다) | `nabom-log`, D1 `nabom-log` | `apps/web/dist`. SPA fallback이고 `/v1/*`, `/api/*`, `/mcp`는 Worker가 먼저 받는다 | `bun run deploy:prod` |

- 로컬의 두 port는 고정이다(`--strictPort`). 5173은 Google에 등록한 redirect 주소(`http://localhost:5173/api/auth/callback/google`)의 port다. port가 쓰이고 있으면 다른 port로 옮기지 않고 실패한다.
- 로컬의 proxy는 `apps/web/vite.config.ts`에 있다. `VITE_API_PROXY`가 가리키는 주소로 `/v1`과 `/api`를 넘기고, 값이 없으면 proxy하지 않는다. 로컬 API를 쓸 때 그 값은 `http://localhost:5175`다. `/mcp`는 proxy하지 않는다. 이 proxy 덕분에 로컬에서도 웹과 API가 같은 출처이고 session cookie가 1st-party다.
- `bun run deploy:prod`(`tools/deploy-prod.ts`)는 세 단계를 차례로 한다. 웹을 build하고(`apps/web/dist`), 운영 D1에 migration을 적용하고(`wrangler d1 migrations apply nabom-log --env production --remote`), Worker를 배포한다(`wrangler deploy --config wrangler.jsonc --env production`). `--config`를 명시하는 이유는 Worker를 `vp build`하면 dev build를 가리키는 redirect가 남아 `wrangler deploy`가 그것을 따라가기 때문이다.
- 배포 뒤의 확인은 `curl https://nabom.chorok.day/v1/status`다. 되돌리기는 `apps/api`에서 `wrangler rollback --config wrangler.jsonc --env production`이다. migration은 더하기만 하므로(표와 열 추가) 바로 앞 버전의 Worker가 새 schema에서 돈다. data는 Worker를 되돌려도 돌아가지 않고, Time Travel(DB 전체, 마지막 수단)로만 되돌린다.
- `bun run deploy:dev`(`tools/deploy-dev.ts`)는 Worker를 build해 `nabom-log-dev`로 배포한다. 이 script에는 migration 단계가 없다.
- 두 배포 script는 `cf`의 `personal` profile에서만 돈다(`tools/lib/cf-profile.ts`). 다른 profile이면 거절한다. secret은 건드리지 않는다. CI는 배포하지 않고 사람이 손으로 돌린다.
- 빌드는 Cloudflare의 빌드 서비스가 아니라 위의 배포 script가 로컬에서 한다. 사설 package는 검사에만 쓰는 devDependency라 배포 산출물에 들어가지 않는다([0001](adr/0001-layers-and-lint.md)).
- 런타임은 Workers 하나다. Containers와 Vercel Hobby는 B안이고 전환 조건은 [0016](adr/0016-runtime-and-alternatives.md)에 있다. Worker의 `compatibility_date`는 test가 쓰는 workerd가 받는 날짜에 맞춘다(4.13).

### 3.5 구조와 기능의 대응

구조마다 그것이 받치는 기능을, 기능마다 그것을 받치는 구조를 댄다.

| 구조 | 받치는 기능(canon change) |
|---|---|
| journal + projection | schedule-status(옮김 흔적, 미룸 취소), cloud-sync, backup-export, backup-restore, 전 기능의 "모든 변경은 기록" |
| 옮김 link와 chain | schedule-status, someday-list, plan-suggest, growth-stats(다시 챙긴 일) |
| 반복 규칙 + 회차 override | monthly-repeat, schedule-status(회차 하나 미루기) |
| 루틴 회차(요일 이력)와 쉬는 기간 | routine-check, routine-manage, extra-sticker, growth-stats(루틴 성취) |
| 달력 날짜와 기록 시각의 분리 | 전 기능의 소급 기록, growth-stats, month-banner |
| command outbox(Dexie) + idempotency key | cloud-sync, pwa-install(오프라인에서 적기) |
| port의 spec → 세 표면 | 전 기능의 API. journey의 CLI·MCP 운영 |
| R2 사진 경로 | day-photo, moments-gallery, calendar-month(사진 표시) |
| `pending` outcome + Workflows | feedback-report, backup-export, backup-restore |
| better-auth + 초대 | google-login |
| service worker + manifest | pwa-install |
| 메시지 카탈로그 + 금지어 검사 | 전 화면의 문구, onboarding-empty |
| `shared/ui`: `react-aria-components`의 동작과 stationery token의 모양 | 전 화면의 상호작용 |

| module | canon change | 받치는 구조 |
|---|---|---|
| `schedule` | schedule-crud, monthly-repeat, schedule-status, someday-list, plan-suggest | journal, 옮김 link, 반복 규칙, outbox |
| `routine` | routine-check, routine-manage, extra-sticker | journal, 루틴 회차, 쉬는 기간 |
| `record` | day-mood, day-diary, day-photo, calendar-month, empty-entry-rule | journal, R2 사진 경로 |
| `insight` | month-banner, growth-stats, moments-gallery | domain 지표 함수, plugin들이 `InsightSources` slot에 내는 사실 |
| `data` | backup-export, backup-restore, onboarding-empty | journal 읽기, `Restorers` slot, `pending` outcome, iCalendar adapter |
| `account` | google-login, cloud-sync | better-auth, 초대, 사람마다의 route(기록이 계정에 묶인다). cloud-sync의 pull은 `data`의 `events.summarize`가, push는 웹의 outbox가 한다(4.6) |
| `app` | pwa-install, feedback-report | service worker, GitHub adapter, Workflows |

## 4. 영역별 작동 방식

영역마다 이론(왜 이 모양인가), 전략(무엇을 고르고 버렸나), 세부(어떻게 생겼나) 순서로 적는다.

### 4.1 kernel과 plugin

**이론.** journey의 말은 "구조 자체가 유연해야 한다, better-auth가 하는 식으로 자체 플러그인들을 골라서 셋업"이다(1장의 원문. 지정). better-auth는 core가 기본을 갖고, plugin이 endpoint와 표(schema)와 hook을 더하며, 앱은 `plugins: [...]` 배열에서 고른다. 서버 plugin과 client plugin이 짝이다 `[확인: https://www.better-auth.com/docs/concepts/plugins]`. 이 방식이 서려면 두 가지가 필요하다. 모두가 기대는 계약(kernel)이 작고 드물게 바뀌어야 하고, plugin이 더하는 것이 정해진 칸으로만 들어와야 한다. effectrum이 같은 순서를 hardware IP 재사용에서 가져왔다: bus(kernel)를 먼저 합의하고, 각 block을 port로 기술하고, 조립할 때 연결을 검사한다(`effectrum/README.md`). kernel 계약의 모양은 거기서 가져온다(제안).

**전략.**

- plugin은 제품 자신의 것이다. 외부 제3자 plugin은 목표가 아니다(forca 세션의 해석이다. journey의 "자체 플러그인"에 기댄다). 그래서 런타임 로딩, 격리, plugin의 버전 협상을 만들지 않는다. 고르는 일은 build 때 끝난다.
- plugin이 기여하는 칸은 정해져 있다(세부의 plugin 계약). 칸 밖으로는 더하지 못한다. 다른 plugin의 표를 읽지 못하고, kernel의 계약을 바꾸지 못하고, edge를 직접 만지지 못한다.
- plugin끼리는 서로의 이름을 모른다. 만나는 길은 둘이다. 하나짜리 port(provider가 정확히 하나)와 slot(한 plugin이 열고 여러 plugin이 채우는 자리)이다. 꺼질 수 있는 plugin에 기대는 일은 slot으로 한다. "있으면 쓰고 없으면 건너뛰는" optional service 조회는 쓰지 않는다. effectrum이 module 코드에서 금한다(`effectrum/docs/design/module.md`의 lint 표 "Optional lookups").
- 전략 후보도 setup에서 고른다(forca 세션의 해석이다). 길은 둘이다. plugin의 option(예: `schedule`이 켜는 반복 종류의 목록)과 adapter 선택(예: `app/IssueTracker`를 GitHub로)이다. 후보가 하나뿐인 자리에는 option을 만들지 않는다. 두 번째 후보를 실제로 지을 때 생긴다. 고르지 않은 후보는 bundle에 없고 runtime에 갈아타는 길도 없다(journey의 "이중 경로와 fallback을 두지 않는다").

effectrum에서 가져오는 것과 검증되지 않은 것.

| | effectrum에서 따르는 것 | 아직 검증되지 않은 것 |
|---|---|---|
| kernel 계약 | Ref, Call, Outcome, Event, Failure, Page 여섯 개의 모양과 보장·비보장 | effectrum의 kernel은 초안이다. idempotency 규칙과 event 소비 규칙만 Lean 모델과 Postgres에서 확인됐다(`effectrum/docs/design/kernel.md` "Checked by the trial") |
| port 선언 | Schema로 쓴 method table 하나에서 service type, 설명, failure 목록이 나온다. 모든 method의 첫 인자는 `Call`. 다르게 가는 것: spec(contract)과 service tag(application)를 나눈다(4.2) | effect 4.1.5에서 compile된 spike다(`effectrum/spikes/module-types`). library는 없다 |
| module 종류 | domain, adapter, bridge, edge | edge의 type 검사는 설계되지 않았다(`effectrum/docs/design/module.md` "Edge modules") |
| 조립 | 앱 코드의 값 하나에 module 목록, profile, 선택, commitment를 적는다. 다르게 가는 것: 고른 목록을 setup으로 떼어 서버·웹·CLI가 함께 읽는다 | `defineApp`은 없다(`effectrum/docs/design/composition.md` "Not verified") |
| 트랜잭션 | module 둘에 걸친 트랜잭션은 없다. published port는 스스로 commit한다 | Saga는 모델만 있다. 나봄로그 v1은 saga를 쓰지 않는다 |

- 나봄로그는 effectrum library에 의존하지 않는다. 아직 없기 때문이다. `@nabom/kernel`에 같은 모양을 작게 쓴다(port 선언 helper, module 선언의 type, 여섯 계약의 Schema). effectrum이 library를 내면 그 package로 바꾼다. 나봄로그를 effectrum의 pilot으로 삼을지는 journey가 정한다(9장 결정 3).
- effectrum 초안과 다르게 가는 곳이 넷 있다. failure code는 effectrum 초안의 소문자가 아니라 atip의 `<SUBJECT>_<CONDITION>`을 쓴다(더 나중에 정해진 journey의 계약이다. 4.2). journal은 module마다가 아니라 사람마다 하나의 순서를 갖는다(4.3). port 선언을 spec(contract)과 service tag(application)로 나눈다(4.2). 여러 plugin이 채우는 slot을 둔다(effectrum의 port는 provider가 하나다).
- Saga는 넣지 않는다. module 둘을 함께 바꾸는 쓰기가 v1에 없다. 가져오기는 module마다 자기 command를 차례로 부르는 일이고 Workflows가 그 순서를 끝까지 민다(4.10).

**세부.** kernel 계약 여섯 개.

| 계약 | 모양 | 보장 | 비보장 |
|---|---|---|---|
| Ref | id는 `<prefix>_<UUIDv7>`. `EntityRef { kind, id, route }`. `route`는 그 기록의 주인(사람)이다 | id와 route는 바뀌지 않는다. 순서와 원자성은 한 route 안에서 성립한다 | route 사이의 순서 |
| Call | `{ principal, requestId, idempotencyKey? }`. published port의 모든 method가 첫 인자로 받는다. key는 UUIDv7이고, Workflow가 만든 key만 그 뒤에 `/<suffix>`가 붙는다(4.2) | 같은 principal·port·method·key의 command가 commit됐으면 저장된 결과를 돌려준다. 같은 key에 다른 입력은 거절한다. 보존 기간이 지난 key는 다시 실행하지 않고 거절한다 | 역할·권한은 principal에 없다. `Authorizer`가 정한다 |
| Outcome | `done(value)` 또는 `pending(handle)` | handle은 보존 기간 동안 읽힌다 | 끝나는 시각 |
| Event | `{ id, type, subject: EntityRef, occurredAt, recordedAt, actor, schemaVersion, data }`. `type`은 `<module>/<Name>` | command와 같은 트랜잭션에 기록된다. 한 route 안에서 순서가 있다. Schema는 더하기만 한다 | route 사이의 순서 |
| Failure | code 표 `{ code, condition, retryable, meaning, fix }`와 tagged error → code registry | 예상한 실패는 code 하나에 대응한다. defect는 `INTERNAL`이 되고 원인은 로그에만 남는다 | 전송별 status(edge가 정한다) |
| Page | `PageRequest { cursor?, limit }`, `Page<A> { items, nextCursor? }` | cursor는 그것을 만든 query에 묶인다 | 정확한 총계 |

plugin(domain module) 일곱 개와 adapter, edge.

| module | 종류 | published port | 필요한 것 | 소유하는 표 |
|---|---|---|---|---|
| `schedule` | domain | `schedule/Schedule` | SQL facade, `Authorizer` | 계획 항목, 반복, 회차 override, 옮김 link |
| `routine` | domain | `routine/Routines` | SQL facade, `Authorizer` | 루틴, 스티커, 쉬는 기간 |
| `record` | domain | `record/Days` | SQL facade, `Authorizer`, `Blobs` | 하루 기록, 사진, 감정 목록 |
| `insight` | domain | `insight/Insight` | `InsightSources` slot(연다) | 없음 |
| `data` | domain | `data/Data`(내보내기, 가져오기, 동기화의 `events.summarize`) | `JournalReader`(한 사람의 head와 `seq` 범위 읽기), `Restorers` slot(연다), `Blobs`, `Jobs`, `data/CalendarWriter` | 내보내기·가져오기 작업 |
| `account` | domain | `account/Account`, kernel의 `Authenticator`·`Authorizer` | SQL facade, `account/Sessions` | 초대, 프로필 |
| `app` | domain | `app/App` | SQL facade, `Blobs`, `Jobs`, `app/IssueTracker` | 제보 |
| `sql-d1` | adapter(platform) | SQL client(읽기는 `drizzle-orm/effect-d1`, 원자적 쓰기는 `@effect/sql-d1`의 `D1Client.batch`), `JournalReader` | D1 binding | — |
| `blobs-r2` | adapter(platform) | `Blobs` | R2 binding | — |
| `runtime-cloudflare` | adapter(platform) | `Jobs`, `Scheduler` | Workflows binding, Cron | — |
| `account-better-auth` | adapter(`account`을 섬김) | `account/Sessions` | D1 binding(composition root가 넘긴다. `sql-d1`을 import하지 않는다), 초대 확인 함수 | `auth_*` |
| `app-issues-github` | adapter(`app`을 섬김) | `app/IssueTracker` | fetch | — |
| `data-ics` | adapter(`data`를 섬김) | `data/CalendarWriter` | — | — |
| `edge-http`, `edge-mcp` | edge | — | 모든 published port, `Authenticator` | — |

- **같은 일을 하는 port는 하나다.** blob 저장은 `Blobs` 하나다(사진, 백업, 제보 스크린샷이 같은 port를 쓰고 key prefix로 나눈다). 뒤에서 도는 일은 `Jobs` 하나다. module이 쓰는 SQL client는 하나다. GitHub는 `app/IssueTracker` 하나다.
- **better-auth의 DB 접근은 예외다.** better-auth의 drizzle adapter는 Promise를 돌려주는 `drizzle-orm/d1` instance를 받는다. `sql-d1`의 Effect client를 넘길 수 없다. 그래서 `account-better-auth`는 같은 D1 binding 위에 `auth_*` 표만 아는 자기 instance를 연다. 이 instance는 그 adapter 밖으로 나오지 않고 도메인 표를 읽지 않는다(4.7).
- **port wrapper.** published port는 `providePort(Port, implementation)` 하나로 제공한다. wrapper가 모든 module에 대해 한 번 한다: `Authorizer.check`, idempotency 기록 읽기, `prepare` 실행, commit, span 열기, failure → code 대응(`effectrum/docs/design/module.md` "Providing a port"). method의 구현은 `prepare`(읽기, 다른 module의 query)와 `body`(쓰기) 둘로 나뉜다.

**세부: setup과 app 정의.** 고르는 곳은 한 군데다. 서버와 웹은 그 선택에 맞는 조각을 `plugins` 배열에 꽂고, CLI는 그 선택의 spec을 접는다. 어긋나면 compile되지 않는다(제안. better-auth는 서버와 client의 배열을 사람이 맞춘다).

```ts
// packages/contract/src/setup.ts (sketch). 이 제품이 고른 plugin과 option. data뿐이다
export const setup = defineSetup({
  account: {},
  data: {},
  schedule: { recurrence: ["monthly"] },
  routine: {},
  record: {},
  insight: {},
  app: {},
});

// apps/api/src/app.ts (sketch)
export const nabom = defineApp({
  kernel,
  setup,
  plugins: [account(), data(), schedule(setup.schedule), routine(), record(), insight(), app()],
  profile: "T1",
  // 증분 0의 defineApp은 { setup, plugins, profile }만 받는다. commit 옵션은 첫 쓰기 plugin에서 생긴다
});

// apps/web/src/app/plugins.ts (sketch)
export const web = defineWeb({
  setup,
  plugins: [accountWeb(), dataWeb(), scheduleWeb(), routineWeb(), recordWeb(), insightWeb(), appWeb()],
});
```

- `apps/api/src/app-layer.ts`가 `nabom`과 adapter를 묶어 Layer 하나를 만든다. adapter를 import하는 곳은 여전히 거기뿐이다.
- 조립 때 검사하는 것: setup의 key와 `plugins` 배열의 id가 같다. 하나짜리 port마다 provider가 정확히 하나다. slot에는 그 type의 기여만 들어온다. event `type`과 method 경로의 첫 마디가 plugin id이고 겹치지 않는다. 켠 plugin마다 `sql-d1`에 짝(표 정의와 SQL)이 있다. adapter의 guarantee가 필요보다 약하지 않다.
- `defineSetup`, `defineApp`, `defineWeb`은 `@nabom/kernel`과 웹의 `shared/plugin`에 작게 쓴다. 지어지지 않았다. type으로 setup과 배열을 맞추는 방법은 증분 0에서 짓는다.

**세부: plugin 계약.** plugin이 기여할 수 있는 칸이다.

| 칸 | plugin이 적는 것 | 선언하는 곳 | 조립과 kernel이 하는 일 |
|---|---|---|---|
| `id`, `options` | 이름, setup에서 받는 값 | `application/src/<id>/plugin.ts`. option의 Schema는 contract | setup의 key와 맞는지 본다 |
| `ports` | published port의 spec(collection, operation, query registry. 계약의 leaf)과 구현(`prepare`, `body`) | spec은 `contract/src/<id>.ts`, 구현은 `application/src/<id>/` | port wrapper로 감싸 제공한다. edge와 CLI가 spec을 접어 HTTP route, CLI 명령, MCP tool, OpenAPI를 만든다 |
| `needs` | 필요한 하나짜리 port | `plugin.ts` | provider가 정확히 하나인지 본다 |
| `events` | journal event의 종류와 payload Schema | `domain/src/<id>/events.ts` | event registry에 넣는다. `type`은 `<id>/`로 시작한다 |
| `projections` | event → 표 변경(`evolve`) | 규칙은 `domain/src/<id>/`, SQL은 `adapters/src/sql-d1/<id>/` | commit batch와 재생에서 부른다 |
| `tables` | 소유하는 표의 이름과 사람을 가리키는 열 | drizzle 정의는 `adapters/src/sql-d1/schema/<id>.ts` | drizzle의 schema 목록과 migration에 넣는다. 계정 삭제가 지울 범위를 여기서 안다 |
| `failures` | failure code | `contract/src/<id>.ts` | registry에 넣는다. code → status 표가 빠짐없는지 본다 |
| `scopes` | 동기화 scope, event → scope 대응 | `contract/src/<id>.ts` | `events.summarize`가 쓴다 |
| `jobs` | Workflow와 주기 일 | `application/src/<id>/jobs/` | `Jobs`와 `Scheduler`에 건다 |
| `slots`, `contributes` | 여는 slot, 다른 slot에 내는 것 | slot의 type은 `application/src/ports` | slot마다 낸 것을 모아 service 하나로 제공한다 |
| 웹 plugin | 화면(route), 탭, 하루 sheet의 구역, 달력의 층, 메시지 namespace | `apps/web/src/app/plugins.ts`와 그 subject의 FSD slice | route tree와 화면의 slot을 채운다 |

slot은 셋이다.

| slot | 여는 쪽 | 내는 plugin | 내는 것 |
|---|---|---|---|
| `InsightSources` | `insight` | `schedule`, `routine`, `record` | 기간의 사실: 계획과 결과, 스티커, 하루에 남은 기록. 지표 함수는 사실의 종류만 알고 plugin을 모른다 |
| `Restorers` | `data` | `schedule`, `routine`, `record` | 번들에서 자기 event를 다시 넣는 `restore` command |
| 하루 sheet의 구역, 달력의 층 | 웹의 `shared/plugin` | 각 웹 plugin | 화면 조각 |

**세부: plugin마다 기여하는 것.**

| plugin | 끌 수 있나 | port | event | 표 | 뒤에서 도는 일 | slot | 화면 |
|---|---|---|---|---|---|---|---|
| `account` | 못 끈다. kernel이 요구하는 `Authenticator`·`Authorizer`를 낸다 | `account/Account` | 없음 | `invites`, 프로필 | 계정 삭제(`PurgeAccount`) | — | 로그인, 초대(운영자), 설정의 계정 |
| `data` | 못 끈다. 웹의 동기화가 `events.summarize`를 요구한다 | `data/Data` | `data/BundleImported` | `jobs` | `BuildExport`, `ApplyImport`, 주간 백업, `RebuildProjections` | `Restorers`를 연다 | 설정의 내보내기·가져오기, 빈 화면의 가져오기 |
| `schedule` | 끈다 | `schedule/Schedule` | `schedule/*` | `plan_items`, `series`, `occurrence_overrides`, `move_links` | — | 두 slot에 낸다 | 하루의 일정, 미룸 sheet, 언젠가, 추천 카드 |
| `routine` | 끈다 | `routine/Routines` | `routine/*` | `routines`, `stickers`, `rest_periods` | — | 두 slot에 낸다 | 루틴 줄, 루틴 관리, 쉬는 날 |
| `record` | 끈다 | `record/Days` | `record/*` | `day_entries`, `photos`, `moods`, `uploads` | 붙이지 않은 업로드 정리 | 두 slot에 낸다 | 하루 sheet의 감정·한 줄·일기·사진 |
| `insight` | 끈다 | `insight/Insight` | 없음 | 없음 | — | `InsightSources`를 연다 | 달 아래 한 줄, 성장, 순간, 이 달의 한 장 |
| `app` | 끈다 | `app/App` | 없음 | `feedback` | `FileFeedback`, 끝나지 않은 제보 다시 시작 | — | 설치 안내, 제보, 내가 보낸 제안 |

**세부: plugin 하나를 끄면(`routine`).** setup에서 `routine`을 지우고 서버와 웹의 배열에서 `routine()`, `routineWeb()`을 지운다. 한쪽만 지우면 compile되지 않는다.

| 빠지는 것 | 어떻게 |
|---|---|
| HTTP `/v1/routines`·`/v1/stickers`·`/v1/rest-periods`, CLI `nabom routine …`·`nabom sticker …`·`nabom rest-period …`, MCP tool `routine`, OpenAPI와 `/v1/operations`의 그 항목 | 접을 spec이 없다. 생성물을 다시 만든다 |
| `routine/*` event | 새로 쓰이지 않는다. 이미 쓴 event는 journal에 남고 내보내기에 담긴다. 접지 않는다(4.3) |
| `routines`, `stickers`, `rest_periods` 표 | 갱신되지 않는다. 지우지 않는다(migration은 더하기만 한다). 처음부터 꺼져 있었으면 표가 없다 |
| 달력의 루틴 스티커, 보너스 `more`, 루틴 성취 | `InsightSources`에 `routine`이 내는 사실이 없다. `insight`의 코드는 바뀌지 않는다 |
| 루틴 줄, 루틴 관리, 쉬는 날 화면 | 웹 plugin이 없다. 달력과 하루 sheet의 slot에서 그 조각이 빠진다 |
| 동기화 scope `routine:*` | `events.summarize`가 내지 않는다 |
| 가져오기 | `Restorers`에 `routine`이 없다. 번들의 routine event는 미리보기에서 "들어오지 않는 기록"으로 세고 건너뛴다 |
| canon | routine-check, routine-manage, extra-sticker가 이 제품에 없다 |

- 남는 것: `schedule`, `record`, `insight`의 나머지 지표. `schedule`과 `record`는 `routine`을 모른다.
- 다시 켜면 journal에 남은 routine event로 projection을 다시 만든다(`RebuildProjections`). 꺼져 있던 동안의 기록은 없다.
- `account`나 `data`를 지우면 조립 검사에서 멈춘다.

### 4.2 계약: 한 번 선언, 세 표면

**이론.** journey의 말은 "cli, mcp, api가 같은 인터페이스로 헥사고날하게 작동해야 한다"(2026-11-21), "아니 :query 는 안쓰고. QUERY http method 로 하는게 맞지?" "쿼리 body 는 mongodb 규격인거 알지?" "내가 저거 콜론 쓰지말라고 했던거 같은데. kino 는 이전에 만든거라 그렇지만"(2026-11-25)이다. 표면마다 손으로 나열하면 어긋난다. 그래서 동작 하나를 한 번 선언하고 표면은 그 선언을 접어서(fold) 만든다. forca가 Rust에서 CLI와 MCP를 이렇게 만들고(`forca/crates/forca-cli/src/{cli,schema,mcp,docargs}.rs`), kino가 TypeScript에서 HTTP·MCP를 이렇게 만든다(`kino/packages/contract/src/operations/{spec,catalog,table}.ts`, `apps/kino/src/{operations,http,mcp,app-layer}.ts`). 경로와 method는 팀의 URL 규칙을 따른다(journey가 2026-11-19에 승인했다. 비공개 자료).

**전략.**

- 선언의 자리는 published port의 spec이다. spec은 collection과 그 operation을 적는다. effectrum의 port 선언이 이미 method마다 `input`, `output`, `errors`를 Schema로 갖는다. 거기에 표면이 필요한 것(`effect`, 요약, idempotency, 예시, query registry)을 더한다.
- operation의 이름은 `{collection}.{verb}`다. HTTP의 method와 경로는 이름과 `effect`에서 나온다. 읽기는 `GET`과 `QUERY`(RFC 10008)만, 쓰기는 `POST`·`PATCH`·`DELETE`만 한다. 경로에 콜론 접미사를 쓰지 않는다. kino의 `POST …:query`는 이전 방식이라 따르지 않는다.
- 조건이 있는 읽기는 query 객체 `{ where, sort, include }` 하나다. `where`는 MongoDB 규격이다. 세 표면이 같은 객체를 받는다.
- envelope와 failure code는 atip/1 1.6이다. HTTP에서는 agent-memory와 agent-governance가 이미 쓰는 모양(`meta.requestId`, `next { method, path, body, why }`)을 쓴다(`agent-memory/README.md` API 절).
- 독자 규격을 줄인다. idempotency key는 HTTP에서 `Idempotency-Key` header(IETF draft-ietf-httpapi-idempotency-key-header-09, agent-memory도 쓴다), CLI에서 atip이 예약한 `--operation`, MCP에서 `args.idempotencyKey`다. 한 개념이고 표면마다 그 표면의 관례로 쓴다. 값의 형식은 세 표면에서 같다: UUIDv7이다(세부의 "idempotency key의 계약").
- CLI에는 use case가 없다. CLI는 같은 operation을 HTTP로 부른다. 신뢰가 필요한 쓰기는 서버만 한다(oqa의 후회).

**세부.**

```ts
// packages/contract/src/schedule.ts (sketch). spec은 data다
export const ScheduleSpec = definePort("schedule/Schedule", {
  version: 1,
  stability: "alpha",
  suite: "schedule/Schedule@1",
  collections: {
    "plan-items": {
      id: PlanItemId,
      item: PlanItem,
      query: {                           // list의 registry. 여기 없는 필드와 연산자는 QUERY_INVALID
        where: { on: ["$eq", "$gte", "$lte", "$in"], placement: ["$eq"], outcome: ["$eq"] },
        sort: ["on", "createdAt"],
        maxLimit: 200,
      },
      operations: {
        list: { effect: "read", summary: "계획 항목", schemaVersion: "1.0", /* … */ },
        //    GET /v1/plan-items?limit&cursor,  QUERY /v1/plan-items + { where, sort, include }
        create: { effect: "write", input: NewPlanItem, /* … */ },   // POST /v1/plan-items
        move: {
          effect: "write",               // POST /v1/plan-items/{id}/move, CLI: nabom plan-item move <id>
          on: "item",
          summary: "계획 항목을 다른 날이나 언젠가로 옮긴다",
          input: MovePlanItemInput,      // Schema.Struct: argv, --input, HTTP body, MCP args의 유일한 type
          output: MovePlanItemResult,
          schemaVersion: "1.0",
          errors: [PlanItemNotFound, PlanItemConflict],
          idempotency: "replay-safe",
          key: "required",
          completion: "now",
          audience: ["member"],
          surfaces: ["http", "cli", "mcp"],
          examples: ["nabom plan-item move itm_0193… --to 2026-11-26 --json"],
        },
      },
    },
  },
});

// packages/application/src/ports/schedule.ts (sketch). service tag는 application에 있다
export class Schedule extends Context.Service<Schedule, PortService<typeof ScheduleSpec>>()(
  "@nabom/application/ports/schedule",
) {}
```

- **이름이 둘이다.** `"schedule/Schedule"`은 port의 논리 이름이다. conformance suite, span, app 정의의 배선이 이 이름을 쓴다. `"@nabom/application/ports/schedule"`은 Effect의 service id이고 tsgo `deterministicKeys`의 기본 공식(package + 경로, class 이름이 파일 이름과 다르면 `/<Class>`)을 따른다. oqa가 이 진단을 error로 켠다(`oqa/tsconfig.json`의 `keyPatterns`, `oqa/docs/agents/architecture-backend.md`의 service id 결정). operation의 이름(`plan-items.move`)은 셋째 것이고 밖에서 보이는 이름이다.
- **spec과 tag를 나눈 이유.** oqa의 규칙은 "port는 application이 선언하는 `Context.Service`"다. 웹과 CLI는 application을 import하지 못하고 spec만 필요하다. 그래서 spec은 contract에, service tag는 published와 needed 모두 `packages/application/src/ports`에 둔다. effectrum 초안의 `definePort`는 class를 돌려주지만 여기서는 spec만 돌려준다. tag를 평범한 `Context.Service`로 쓰면 tsgo의 진단이 그대로 본다.

```mermaid
flowchart LR
  decl["published port의 spec<br/>collection과 operation<br/>packages/contract"] --> http["edge-http<br/>GET, QUERY, POST, PATCH, DELETE /v1/{collection}…"]
  decl --> cli["apps/cli<br/>defineCommand, defineTool"]
  decl --> mcp["edge-mcp<br/>plugin마다 tool {op, args}"]
  decl --> webc["apps/web shared/api"]
  decl --> gen["생성물<br/>openapi.json, operations.json, nabom.cli.json"]
  http --> port["port wrapper → plugin 구현"]
  mcp --> port
  cli -- "HTTP" --> http
  webc -- "HTTP" --> http
```

operation에서 HTTP가 나오는 규칙이다.

| operation | HTTP |
|---|---|
| `list` | `GET /v1/{collection}?limit=…&cursor=…`. 조건이 있으면 `QUERY`에 같은 URL과 body `{ where, sort, include }`. 답은 둘 다 `{ items, nextCursor? }` |
| `get` | `GET /v1/{collection}/{id}` |
| `create`, `update`, `delete` | `POST /v1/{collection}`, `PATCH`와 `DELETE /v1/{collection}/{id}` |
| 읽는 action | body가 있으면 `QUERY /v1/{collection}/{verb}`나 `…/{id}/{verb}`, 없으면 `GET` |
| 바꾸는 action | 같은 경로에 `POST` |
| resource가 없는 operation | 뿌리에 둔다: `GET /v1/whoami`, `GET /v1/status`, `QUERY /v1/insights` |

세 표면.

| | HTTP | CLI | MCP |
|---|---|---|---|
| 이름 | 위 표. plugin 이름은 경로에 없다 | `nabom <noun> <verb>`. 명사는 단수(`nabom plan-item move`) | plugin마다 tool 하나. `{ op: "plan-items.move", args }` |
| item의 id | 경로의 `{id}` | operand | `args.id` |
| 조건(`where`, `sort`, `include`) | QUERY의 JSON body | `--filter`, `--sort`, `--include` 또는 `--input` 문서 | `args`의 같은 필드 |
| `limit`, `cursor` | URL parameter. body에 넣지 않는다 | `--limit`, `--cursor`. `--input`에 넣지 않는다 | `args.limit`, `args.cursor` |
| 쓰기의 입력과 key | JSON body. `Idempotency-Key` header | option·operand 또는 `--input`. `--operation` | `args`. `args.idempotencyKey` |
| 출력 | `{ ok, data, meta }`. `meta`는 `requestId`, `schemaVersion`, `next?`, `warnings?`. 목록의 `data`는 `{ items, nextCursor? }` | atip envelope 그대로(`contract: "atip/1"`, `contractVersion: "1.6"`). 다음 page는 `meta.page.nextCursor` | HTTP와 같은 문서 |
| 발견 | `/v1/openapi.json`, `/v1/operations`. QUERY 응답의 `Accept-Query` | `nabom schema --json` | `server/discover`, `tools/list` |
| 검사 | 생성한 OpenAPI와 체크인된 파일 대조 | `atip check --level L1 --contract 1.6`, 생성한 `docs/cli/nabom.cli.json` 대조 | 같은 spec의 fold라 두 번째 schema가 없다 |

collection(제안. 전체 표와 action은 [0003](adr/0003-one-declaration-three-surfaces.md)).

| plugin | collection과 뿌리의 operation |
|---|---|
| `schedule` | `plan-items`, `plan-series`, `occurrences`(`/v1/plan-series/{id}/occurrences/{date}`) |
| `routine` | `routines`, `stickers`, `rest-periods` |
| `record` | `days`, `photos`, `moods` |
| `insight` | 없음. 뿌리의 `QUERY /v1/insights` |
| `data` | `events`(동기화의 `summarize`), `exports`, `imports` |
| `account` | `members`, `invites`, 뿌리의 `GET /v1/whoami` |
| `app` | `feedback-reports`, 뿌리의 `GET /v1/status` |

읽기 query.

- `where`는 MongoDB 규격이다: `$eq $ne $lt $lte $gt $gte $in $nin $exists $contains $startsWith`, `$and $or $not`. 맨값은 `$eq`다. `$regex`, `$where`, raw SQL은 받지 않는다. 값은 bound parameter다(팀 메모리의 "Reads take a Mongo-style JSON query" 지침).
- collection마다 registry가 허용하는 필드, 연산자, 정렬, `limit`의 상한을 정한다. registry에 없는 것은 무시하지 않고 `QUERY_INVALID`(422)로 거절하고 `field`에 JSON pointer를 싣는다. parser는 `packages/contract/src/query.ts` 하나이고 서버, 웹, CLI가 같이 쓴다(`oqa/packages/contract/src/query.ts`의 `parseQuery`가 선례다).
- 한 달의 계획은 `QUERY /v1/plan-items`에 `{ "where": { "on": { "$gte": "2026-11-01", "$lte": "2026-11-30" } } }`다. 언젠가 목록과 추천은 같은 list에 `{ "where": { "placement": "someday" } }`다.
- QUERY는 safe이고 idempotent다 `[확인: https://www.rfc-editor.org/rfc/rfc10008.txt]`. idempotency key가 없고 다시 보내도 된다. 요청은 `Content-Type: application/json`, 모르는 형식은 415, 풀지 못하는 질의는 422다.
- QUERY 응답의 캐시: Cache API는 GET만 저장한다. service worker와 Workers cache는 QUERY 응답을 캐시하지 않고 응답은 `Cache-Control: no-store`다. offline에서 마지막으로 본 것은 TanStack Query 캐시가 맡는다(4.6). query key는 `[operation 이름, { where, sort, include }, { limit, cursor }]`다. service worker는 `/v1/*`를 route로 잡지 않는다(Workbox 7.4.1의 method 목록에 QUERY가 없다). 예외는 사진 bytes의 `GET`이다.
- 조건이 있는 읽기의 GET 판을 함께 두지 않는다. workerd, WebKit과 Chrome의 `fetch`, Effect 4.1.5(`HttpApiEndpoint.query`)가 QUERY를 통과시킨다(비공개 자료 `05-platform-and-sync` 6.3의 실험). 증분 0에서 dev Worker와 두 기기로 한 번 확인하고, 막히는 경로가 있으면 그 경로에만 GET을 더한다.

Worker 위의 edge.

- HTTP: `HttpRouter.toWebHandler`가 `Request → Response` 함수를 주고 Worker의 `fetch`가 부른다. 정적 SPA는 Workers static assets가 낸다. schema 검증 실패는 failure envelope로 바꾼다(kino `apps/kino/src/http.ts`의 방식).
- MCP: Effect 4.1.5의 `McpServer.layerHttpRequestScoped`와 `McpProtocol.v2026_07_28`로 `/mcp`에 낸다. 그 revision은 session과 `initialize`를 없애 stateless다 `[확인: https://modelcontextprotocol.io/specification/2026-07-28/changelog]`. 요청마다 요청 scope에서 돌고 응답 뒤에 남는 fiber가 없다. 역방향 요청, 구독, session 종료는 이 층에 없고 나봄로그의 tool은 쓰지 않는다(비공개 자료 `05-platform-and-sync` 8.3, `04-effect-ecosystem` 7장). kino는 stdio와 `v2025_11_25`다(`kino/apps/kino/src/mcp.ts`).
- plugin마다 tool 하나에 `{ op, args }`를 받는 모양은 forca의 것이다. 팀 규칙에서는 아직 수정안이다(9장 결정 19). operation이 약 60개라 tool 7개가 agent의 목록을 덜 채운다 `[INFERENCE]`.
- 구현하지 않은 operation을 미리 선언하지 않는다(`kino/docs/agents/architecture-backend.md`).
- `/api/auth/*`는 spec 밖이다. better-auth의 handler를 그대로 붙인다(protocol이 OAuth다). 사진 bytes를 올리고 받는 operation은 spec에 있고 `surfaces`가 `http`뿐이다.

envelope와 failure.

- 성공 `{ ok: true, data, meta }`, 실패 `{ ok: false, error: { code, message, hint, retryable, field?, expected?, reason?, details? }, meta }`. 없는 값은 생략한다.
- code는 `<SUBJECT>_<CONDITION>`이고 condition이 CLI exit와 retryable을 정한다(`atip/spec/atip-1.md` 7.2). HTTP status는 condition에서 나오지 않는다. edge의 code → status 표 하나에서 나온다(`apps/api/src/edge-http/status.ts`). 같은 `REQUIRED`라도 `AUTH_REQUIRED`는 401이고 빠진 입력은 400이며, core code(`OPERATION_REUSED`, `INTERNAL`)에는 condition이 없기 때문이다. 표의 키는 failure registry의 code 전체라서 빠지면 compile되지 않는다. agent-memory가 같은 표를 쓴다(`agent-memory/src/http/errors.ts`의 `CODES`).
- failure registry는 data다. `defineError`가 code의 문법과 condition을 module load 때 검사한다(`atip/approaches/typescript.md` 3.1). tagged error → code 대응은 `Match.valueTags`로 써서 빠지면 compile되지 않는다(`agent-memory/src/http/errors.ts`).

| effectrum 초안의 kernel code | 나봄로그의 code(atip) | HTTP | outbox가 하는 일 |
|---|---|---|---|
| `invalid_input` | `INPUT_INVALID`(400. idempotency key의 형식과 앞선 시각도 여기다), `QUERY_INVALID`(읽기의 조건. 422) | 400, 422 | 반영하지 못한 기록으로 옮긴다. 읽기는 outbox에 없다 |
| `unauthenticated` | `AUTH_REQUIRED`, `AUTH_EXPIRED` | 401 | 멈추고 로그인으로 보낸다. 버리지 않는다 |
| `forbidden` | `ACCESS_DENIED`, `MEMBER_DENIED` | 403 | 멈춘다 |
| `not_found` | `<SUBJECT>_NOT_FOUND` | 404 | 반영하지 못한 기록으로 옮긴다 |
| `conflict` | `<SUBJECT>_CONFLICT` | 409 | 반영하지 못한 기록으로 옮기고 조회를 다시 읽는다 |
| `idempotency_mismatch` | `OPERATION_REUSED`(atip core) | 409 | 반영하지 못한 기록으로 옮긴다 |
| (없음) | `OPERATION_EXPIRED`(보존 기간이 지난 key. condition `EXPIRED`) | 409 | 반영하지 못한 기록으로 옮긴다. 같은 key로 다시 보내지 않는다. 다시 하려면 본인이 새 command로 한다 |
| `rate_limited`, `unavailable` | `<SUBJECT>_UNAVAILABLE`(일시 장애. `FEEDBACK_UNAVAILABLE`도 여기다) | 503 + `Retry-After` | 그대로 두고 다시 보낸다 |
| (없음) | `FEEDBACK_COUNT_TOO_LARGE`(한 사람이 하루에 제보 100건을 넘김. 하루는 프로필 시간대의 달력 하루. condition `TOO_LARGE`, retryable 아님) | 429. `Retry-After`를 싣지 않는다 | 반영하지 못한 기록으로 옮긴다. 다시 보내지 않는다 |
| `outcome_unknown` | `STORE_FAILED`(retryable) | 500 | 같은 key로 다시 보낸다. 서버가 한 번만 적용한다 |
| `internal` | `INTERNAL` | 500 | 그대로 둔다 |
| (없음) | `CLIENT_UNSUPPORTED` | 422 | 멈추고 앱 갱신을 안내한다 |

outbox는 HTTP status가 아니라 envelope의 `retryable`과 code로 가른다. 429여도 `retryable: false`면 거절이다.

idempotency key의 계약(제안). 세 표면에 같다. [0003](adr/0003-one-declaration-three-surfaces.md) 결정 10과 같은 내용이다.

| 항목 | 규칙 | 어기면 |
|---|---|---|
| 누가 만드나 | command를 만드는 쪽(웹의 outbox, CLI, agent)이 command마다 하나를 만들고 재시도에 그대로 쓴다. 서버가 대신 만들지 않는다 | — |
| 형식 | UUIDv7(RFC 9562 `[기억]`)의 소문자 36자. contract의 Schema `IdempotencyKey` 하나가 세 표면에서 검사한다 | 없거나 형식이 아니면 `INPUT_INVALID`(400). `field`는 `Idempotency-Key`, `--operation`, `/idempotencyKey` |
| 앞선 시각 | key의 앞 48 bit가 만든 시각(ms)이다. port wrapper가 `Clock`과 견준다. 서버보다 24시간 넘게 앞서면 받지 않는다 | `INPUT_INVALID`(400). hint가 기기의 시각을 확인하라고 말한다 |
| 만료 | 저장된 기록이 없고 key의 시각이 89일보다 오래됐으면 실행하지 않는다 | `OPERATION_EXPIRED`(409). 같은 key로 다시 보내지 않는다 |
| 보존 | 기록은 commit부터 90일 둔다. Cron이 지난 것을 지운다(4.5) | — |
| 내부 key | Workflow의 step은 `<UUIDv7>/<suffix>`를 쓴다(작업 id의 UUIDv7과 step 이름. 가져오기는 `imports.apply`의 key와 plugin id). 표면은 suffix가 붙은 key를 받지 않는다. 시각은 앞 36자에서 읽는다 | 표면에서 오면 `INPUT_INVALID` |

- 순서: 형식과 앞선 시각 → 저장된 기록 조회(있으면 저장된 결과나 `OPERATION_REUSED`) → 기록이 없고 89일보다 오래됐으면 `OPERATION_EXPIRED` → 실행. 기록이 남아 있는 동안에는 오래된 key도 저장된 결과를 받는다.
- 만료가 보존보다 하루 짧은 이유: 시계가 24시간까지 앞선 기기의 key는 실제보다 하루 젊어 보인다. 기록이 90일에 지워진 뒤 그 key가 다시 오면 89일의 문턱이 먼저 걸러 다시 실행하지 않는다. 앞선 쪽의 허용(24시간)과 두 기간의 차이(하루)를 같게 둔다.
- 시계가 뒤진 기기: 89일 넘게 뒤졌으면 새 command가 모두 `OPERATION_EXPIRED`가 된다. 조용히 사라지지 않고 "반영하지 못한 기록"에 이유와 함께 보인다. 그보다 적게 뒤진 것은 해가 없다.
- `OPERATION_EXPIRED`는 나봄로그의 code이고 condition이 atip의 `EXPIRED`다(exit 2, retryable 아님. `atip/spec/atip-1.md` 7.2). atip은 key를 문서에 적은 보존 기간 뒤에 다시 쓰지 말라고 한다(같은 문서 12.4). 그 기간이 89일이다.

버전: operation의 출력은 `schemaVersion` `<major>.<minor>`를 갖는다. 필드 추가는 minor다. 뜻이 바뀌는 변경은 새 operation 이름으로 한다. 옛 이름을 호환용으로 남기지 않는다. 옛 client는 `CLIENT_UNSUPPORTED`로 거절하고 갱신을 안내한다(`agent-memory/src/http/errors.ts`의 같은 code. journey의 "하위호환·shim을 두지 않는다").

### 4.3 기록: journal과 projection

**이론.** "모든 변경은 기록으로 남는다"(비공개 자료 `00-synthesis` 6절의 불변식 가운데 마지막)를 이력 표를 따로 쓰는 것으로 지키면, 빠뜨린 변경이 생겨도 아무도 모른다. 변경 자체를 기록원본으로 삼으면 빠뜨릴 수 없다. agent-memory가 같은 구조다: 모든 쓰기는 journal의 항목이고 읽는 표는 그 projection이며, 쓰기 때의 fold와 밤마다의 전체 재생이 같은 행을 내야 한다(`agent-memory/src/domain/{journal,projection}.ts`).

**전략.**

- 쓰기 경로는 하나다. method의 `body`는 event를 돌려주고 port wrapper가 commit한다. module 코드는 저장소에 직접 쓰지 못한다.
- event는 의도를 담는다. `date = 내일`이 아니라 `ItemMoved { from, to }`다. 되돌림은 지우기가 아니라 보상 event다(비공개 자료 `03-models-and-interop` E절).
- kernel의 Event 모양을 그대로 쓴다. `occurredAt`과 `recordedAt`이 처음부터 따로 있어서 소급 기록을 담는다(4.4).
- event sourcing은 또뚱이의 기록(`schedule`, `routine`, `record`)에만 쓴다. 초대, 제보, 작업 상태는 평범한 표다. Azure의 지침도 "선택 적용"이다(같은 문서 E절).
- effectrum 초안은 module마다 outbox 표를 둔다. 나봄로그는 사람마다 하나의 순서(`seq`)를 가진 journal 표 하나를 둔다. 이유: 내보내기와 동기화가 한 사람의 변경을 한 순서로 읽어야 하고, DB가 하나다. 각 행은 `module` 열로 주인을 밝히고 module은 자기 행만 쓴다. module이 자기 DB를 가져야 할 때 다시 본다.
- 바꾼 이유를 둘로 나눈다(제안. 9장 결정 9). 앞의 사실을 대신하는 event는 `cause`를 갖는다: `change`(마음이나 계획이 바뀜)와 `correction`(잘못 누른 것을 바로잡음). agent-memory의 최신 설계가 기록의 대체를 이렇게 나눈다(`…/areas/K3a-records.md`의 `replace`의 `cause`). 둘 다 journal에 남고, 화면의 흔적은 `change`만 보인다.

**세부.**

```ts
// packages/kernel/src/event.ts (sketch)
export const EventEnvelope = <D extends Schema.Top>(type: `${string}/${string}`, data: D) =>
  Schema.Struct({
    id: EventId,                               // evt_<UUIDv7>
    seq: Schema.Int,                           // 사람별로 1부터 빈틈없는 순번. 서버가 매긴다
    type: Schema.Literal(type),                // "schedule/ItemMoved"
    subject: EntityRef,                        // route = 그 사람
    occurredAt: Schema.optionalKey(LocalDate), // 그 사실이 속한 달력 날짜
    recordedAt: Instant,                       // 서버가 받은 시각
    actor: PrincipalRef,
    schemaVersion: Schema.Int,
    cause: Schema.optionalKey(Schema.Literals(["change", "correction"])),
    data,
  });
```

| 항목 | 보장 |
|---|---|
| 순서 | 사람별 `seq` 전순서. command 하나가 낸 event는 연속한 `seq`를 받는다 |
| 원자성 | command 하나의 event, idempotency 기록, projection 변경이 D1 batch 하나에 들어간다. D1의 batch는 트랜잭션이다 `[확인: https://developers.cloudflare.com/d1/worker-api/d1-database/]` |
| 불변 | 쓴 event는 바뀌지 않는다. DB trigger가 `UPDATE`와 `DELETE`를 막는다. 예외는 둘이고 둘 다 표에 남긴 표식이 있어야 통과한다: "완전히 지우기"가 payload를 비우는 `UPDATE`, 계정 삭제가 그 사람의 행을 지우는 `DELETE`([0004](adr/0004-journal-and-projections.md)) |
| 버전 | `schemaVersion` 정수. 필드는 더하기만 한다. 뜻이 바뀌면 새 `type`을 만든다 |
| 재현 | module마다 "쓰기 때 적용한 projection = journal 전체를 접은 projection" test가 있다. 주 1회 실제 data로도 비교한다 |

projection은 켠 plugin의 event에서 모르는 `type`을 만나면 건너뛰지 않고 실패한다. 조용히 틀리지 않기 위해서다. 꺼진 plugin의 event(`type`의 첫 마디가 setup에 없는 것)는 접지 않고 그대로 둔다(4.1).

**세부: event-driven 구조.** journey가 말한 EDA는 이 순서다. 사실을 먼저 commit하고, 반응은 commit된 사실에서 시작한다. 쓰는 쪽은 누가 읽는지 모른다. broker와 Queues는 없다. 순서 있는 journal 표가 log이고, 읽는 쪽이 자기 위치(`seq`)를 든다. 새 인프라는 없고 이미 있는 것을 이 이름으로 묶었다.

사실은 두 가지다. journal event는 또뚱이의 기록이다(`schedule`, `routine`, `record`, 가져오기). 운영 사실은 "제보를 받았다", "내보내기를 요청했다", "사진을 올렸다"이고 평범한 표의 행이다. 운영 사실은 journal에 넣지 않는다(전략의 선택 적용).

| 사실 | 반응 | 어떻게 받나 | 전달과 순서 | 실패하면 |
|---|---|---|---|---|
| journal event | 그 plugin의 projection | 같은 commit batch | 정확히 한 번, `seq` 순 | command 전체가 되돌아간다 |
| journal event | 다른 기기의 화면 | `QUERY /v1/events/summarize`를 기기가 당긴다(마지막으로 본 `seq` 뒤를 scope로 묶은 것). event → scope 대응은 plugin의 `scopes` | at-least-once. 같은 scope를 다시 읽어도 해가 없다 | 다음에 당길 때 |
| journal event | 내보내기, 주간 백업 | `JournalReader`로 `seq` 범위를 읽는다 | `seq` 순 | Workflow가 다시 한다 |
| journal event | 재생 비교, `RebuildProjections` | 처음부터 다시 접는다 | `seq` 순 | Workflow가 다시 한다. 켠 plugin의 모르는 `type`이면 멈춘다 |
| journal event | 기기의 낙관적 화면 | 같은 `evolve`를 기기에서 돈다 | — | 서버의 답으로 덮는다 |
| 제보 행 | `FileFeedback` → GitHub issue | command가 행을 commit한 뒤 `Jobs.start`. 시작을 놓치면 Cron이 끝나지 않은 행을 다시 시작한다 | at-least-once. marker로 한 번만 만든다 | Workflow가 다시 한다. 그래도 안 되면 하루 뒤 Cron |
| 내보내기·가져오기·계정 삭제의 작업 행 | `BuildExport`, 가져오기 적용, `PurgeAccount` | 같다 | at-least-once. step마다 idempotency key | 같다 |
| 업로드 행 | 붙이지 않은 업로드 정리 | Cron이 행을 읽는다 | — | 다음 날 |

- event 목록은 계약이다. `type`, payload Schema, `schemaVersion`은 plugin의 `events` 기여이고 내보내기 번들로 밖에 나간다. 주인은 그 plugin이고 더하기만 한다.
- 받지 못한 것이 쌓이는 곳은 둘이다. 기기에서는 "반영하지 못한 기록", 서버에서는 실패로 남은 작업 행이다. 둘 다 사람이 볼 수 있다.
- plugin이 다른 plugin의 event에 반응하는 구독은 v1에 없다. 필요해지면 plugin 계약에 `consumes` 칸(받는 `type`, 처리하지 못한 event를 어떻게 할지)을 더하고, 받는 쪽이 처리한 event id를 자기 변경과 같은 batch에 적는다(`effectrum/docs/design/kernel.md`의 Event 계약에 있는 소비 규칙). 그때도 journal을 `seq`로 읽고 broker를 들이지 않는다.

### 4.4 도메인 모델

**이론.** 표준에는 "미룸" 상태가 없다. iCalendar와 JSCalendar는 옮김을 날짜 변경과 관계로만 표현하고, 회차 하나의 변경은 "규칙이 만든 원래 날짜"를 키로 하는 override로 표현한다. 계획 대 실적을 재는 분야(SAP, Jira, 제조업)는 분모를 계획한 시점에 고정하고 뒤늦게 한 일을 따로 센다. 근거는 비공개 자료 `03-models-and-interop`의 종합 1–19다.

**전략.**

- 미룸은 상태가 아니라 link다. 원래 자리는 그대로 두고, link를 달고, 목적지에 새 항목을 만든다.
- 반복은 규칙(계획)과 회차 결과를 나눈다. 회차는 저장하지 않고 펼친다.
- 쉬는 날은 "회차 없음"이다. "안함"(회차가 있었는데 하지 않음)과 data에서 다르다.
- 날짜는 "하려고 계획한 날"이고 마감이 아니다. 언젠가는 날짜 null이 아니라 명시적 배치다.
- domain은 시계를 읽지 않는다. "오늘"이 필요한 command는 입력으로 날짜를 받는다.
- 지표는 `packages/domain`의 순수 함수이고 서버와 웹이 같은 함수를 쓴다.

**세부: bounded context와 aggregate.** plugin 하나가 bounded context 하나다. 낱말은 context 안에서만 뜻을 갖는다(`schedule`의 회차와 `routine`의 회차는 다른 type이다). aggregate는 불변식을 지키는 가장 작은 덩어리이고 command의 `decide`가 그 안에서 판단한다.

| context | aggregate | 키 | 지키는 불변식 | 판단할 때 경계 밖에서 읽는 것 |
|---|---|---|---|---|
| `schedule` | 옮김 chain. 옮기지 않은 항목은 길이 1인 chain이다 | `chainRoot` | 열린 항목은 끝 하나다. 끝만 함이나 안함이 된다. 미룸 취소는 끝이 안함일 때 chain 전체를 되돌린다. 한 chain은 분모에 한 번만 들어간다 | 뿌리가 회차면 그 반복 |
| `schedule` | 반복(규칙과 회차 override) | `seriesId` | override의 키는 규칙이 만든 원래 날짜다. 한 회차에 결과는 하나다. 제외한 회차에는 결과도 옮김도 없다. 규칙을 바꿔도 기록된 override는 남는다 | — |
| `routine` | 루틴 목록(사람마다 하나) | 사람 | 이름은 8자 이하다. 순서는 겹치지 않는다. 보관한 루틴의 지난 스티커는 남는다. 요일 변경과 보관은 오늘이나 내일부터만 적용되고 지난 날의 회차는 바뀌지 않는다 | 오늘 그 루틴의 스티커 |
| `routine` | 루틴의 하루 | `(routineId, date)` | 스티커는 하나다. 종류는 붙이는 순간에 정해지고 뒤에 바뀌지 않는다: 회차가 있으면 `planned`, 없으면 `more` | 그날에 적용되는 요일, 보관이 시작된 날, 쉬는 기간 |
| `routine` | 쉬는 기간 | `restId` | `from`은 `to`보다 늦지 않다. 오늘부터만 정하고 스티커가 붙은 날을 포함하지 않는다. 끝을 정하지 않으면 다시 볼 날이 있다. 앱이 스스로 끝내지 않는다 | 그 기간의 스티커 |
| `record` | 하루 | `LocalDate` | 대표 감정은 하나다. 사진은 몇 장이든 붙는다. 붙이는 사진은 그 사람이 올린 것이고 한 사진은 한 날에만 붙는다 | 감정 목록, 업로드 |
| `record` | 감정 목록(사람마다 하나) | 사람 | 감정의 id는 바뀌지 않는다. 숨겨도 지난 기록에서 보인다 | — |
| `insight` | 없다(상태가 없다) | — | 같은 사실에서 같은 숫자가 나온다. 한 일이 분모와 보너스에 함께 들지 않는다. 숫자를 저장하지 않고 볼 때마다 계산한다 | `InsightSources` |
| `data` | 가져오기 작업 | 작업 id | 미리보기의 digest와 같을 때만 적용한다. 같은 event id는 한 번만 들어온다 | journal, `Restorers` |
| `account` | 초대와 member | 이메일, user id | verified 이메일이 초대에 있거나 `OPERATOR_EMAILS`에 있을 때만 가입한다. 초대도 없고 운영자 목록에도 없으면 다음 요청부터 거절한다(4.7) | better-auth의 session |
| `app` | 제보 | 제보 id | 제보 하나에 issue 하나다. 사용자에게 보이는 한도는 없고 서버 안전장치만 있다(한 사람 하루 100건. 4.9). 자동 첨부에 자유 글이 없다 | 프로필의 시간대 |

- 한 command는 한 context 안에서 한 사람의 aggregate 여럿을 batch 하나로 바꿀 수 있다. 회차를 옮기면 반복의 override와 chain이 함께 바뀐다. 순서와 원자성의 단위가 사람(route)이기 때문이다. context 둘을 함께 바꾸는 command는 없다.
- context 사이의 관계: `account`는 principal을 낸다(상류). `insight`와 `data`는 slot으로 받은 것만 읽는다(하류). 바깥의 모델(better-auth의 user, GitHub의 issue, iCalendar)은 adapter가 옮기고 domain에 들어오지 않는다.
- aggregate마다 `decide(state, command)`가 event나 거절(`Result`)을 내고 `evolve(state, event)`가 다음 상태를 낸다. 둘 다 `packages/domain/src/<plugin>/`의 순수 함수다.
- 낱말은 화면과 code가 같다: 함 `done`, 안함 `open`, 미룸 `postponed` link, 언젠가 `someday`, 회차 `occurrence`, 스티커 `sticker`, 쉬는 날 `rest`, 보너스 `early`와 `more`.

**세부: 값.**

| 값 | 뜻 |
|---|---|
| `LocalDate` | `YYYY-MM-DD`. 시간대 없는 달력 날짜 |
| `Zone` | IANA 시간대. 프로필의 기본값(`Asia/Seoul`) |
| `Instant` | UTC 시각 |
| `OccurrenceRef` | `{ seriesId, originalDate }`. 회차의 불변 키(iCalendar의 RECURRENCE-ID와 같은 구실) |
| `Placement` | `{ kind: "date", on }` 또는 `{ kind: "someday" }` |

**세부: 일정(`schedule`).**

```mermaid
erDiagram
  SERIES ||--o{ OCCURRENCE_OVERRIDE : "originalDate"
  SERIES { id seriesId  string title  string category  json rule  date start  date until }
  OCCURRENCE_OVERRIDE { date originalDate  string outcome  date doneOn  bool excluded  id movedTo }
  PLAN_ITEM ||--o| PLAN_ITEM : "movedTo"
  PLAN_ITEM { id itemId  string title  string category  json placement  string outcome  date doneOn  ref chainRoot }
  OCCURRENCE_OVERRIDE |o--o| PLAN_ITEM : "movedTo"
```

- **계획 항목.** `outcome`은 `open`(안함)과 `done`(함) 둘이다. 화면의 미룸은 `movedTo` link가 있다는 사실에서 나온다.
- **옮김 link.** `{ from, to, kind }`. `from`은 계획 항목(`ItemId`)이거나 반복의 회차(`OccurrenceRef`)이고 `to`는 항상 계획 항목이다. `kind`는 `postponed`(날짜에서 날짜나 언젠가로)와 `promoted`(언젠가에서 날짜로)다. 한 chain은 `chainRoot`를 나눠 갖는다. `chainRoot`의 type은 `ItemId | OccurrenceRef`다. 회차에서 시작한 chain의 뿌리는 그 회차다. 흔적은 목적지를 가리킨다("→ 11/26", "→ 언젠가").
- **미룸 취소.** chain의 끝 항목이 안함일 때만 할 수 있고 chain 전체를 되돌린다(`docs/design/decisions.md`의 "여러 번 옮긴 일의 미룸 취소" 결정). 되돌림은 `schedule/MoveChainReverted` event다. 목적지 항목은 projection에서 사라지고 journal에는 남는다. 뿌리가 회차면 그 회차의 override에서 옮김 link가 빠지고 원래 날짜에서 다시 열린다. 그 반복이 끝났거나 지워져 원래 날짜에 회차가 더는 없으면 `PLAN_ITEM_CONFLICT`로 거절한다(제안).
- **반복.** 규칙과 시작일이다. 규칙은 종류의 합집합이고 v1은 `monthly`다: `{ freq: "monthly", byMonthDay: 1..31 | -1, skip: "backward" | "omit" }`. 말일은 `-1`, "31일"은 `31`로 따로 저장한다(iCalendar의 `BYMONTHDAY=-1`). 29–31일의 `skip` 기본값은 `backward`(그 날이 없는 달은 말일에)다. 프로토타입에서 짧은 달에 일정이 사라진 것을 또뚱이가 틀린 정보로 겪었기 때문이다(`docs/reverse-spec/prototype-analysis.md` §6의 결함 목록).
- **회차 override.** 키는 규칙이 만든 원래 날짜다. 값은 결과(`outcome`, `doneOn`), 제외("이 날만 삭제"), 옮김 link다. 규칙을 바꿔도 기록된 override는 남는다.
- **회차를 옮기면** 목적지에 단건 항목이 생긴다. 언젠가로 옮긴 회차는 반복에서 떨어진 독립 항목이다. 떨어졌다는 것은 규칙을 바꿔도 따라 바뀌지 않는다는 뜻이다. chain은 이어져 있어서 원래 회차로 미룸 취소를 할 수 있다.
- **언젠가.** 배치가 `someday`인 항목의 목록이다. 오늘 화면과 지표에 들어가지 않는다. 나가는 길은 날짜로 올리기(`promoted` link)와 버리기 둘이다.
- **추천.** 저장하는 상태가 없다. 언젠가 목록에서 기다리는 항목을 돌려주는 query다. 카드를 닫은 것은 기기의 보기 설정이고 event가 아니다(`docs/design/decisions.md`의 "추천" 결정: 닫아도 흔적을 남기지 않는다).

**세부: 루틴(`routine`).**

- 루틴: `{ id, name(8자 이하), color, order, dayRules: [{ from, days(요일 집합) }], archivedFrom? }`. 요일에는 적용일이 붙은 이력이 있다. 어느 날의 요일(`plannedDays`)은 `from`이 그날이거나 그 이전인 항목 가운데 마지막 것이다. 이름과 색에는 이력이 없다.
- 쉬는 기간: `{ id, from, to, routines, reviewOn? }`. 하루 쉼은 길이 1인 기간이다. 오늘부터만 정하고 스티커가 붙은 날은 포함하지 못한다.
- 루틴의 회차 = 그날에 적용되는 요일에 드는 날에서 쉬는 기간에 드는 날을 뺀 것이다. 회차는 루틴을 만든 날부터 생기고 `archivedFrom`부터는 없다.
- 변경의 경계(승인된 brief `.canon/changes/routine-manage/brief.md`): 요일 변경, 보관, 쉬기 끝내기는 오늘부터 적용된다. 오늘 그 루틴의 스티커가 있으면 내일부터 적용된다. 그래서 오늘의 회차 수가 붙인 스티커 수보다 작아지지 않고, 지난 회차와 지난 루틴 성취는 바뀌지 않는다. 적용일은 domain 함수 하나가 정하고 event에 적힌다([0006](adr/0006-plan-model.md) 결정 15–16).
- 스티커: `{ id, routineId, on }`. 요일 있는 루틴은 회차인 날에만, 요일 없는 루틴(`days`가 빈 목록, D68)은 와 있는 어느 날에나 붙는다(`isMarkableDay`). 요일 없는 루틴은 회차가 없고 만든 날 이전에도 붙는다(첫 요일 규칙이 만든 날 앞으로 이어진다). 앞날은 어느 루틴도 거절한다. 종류(`kind`)는 없어졌다(D68, `더 해냄` 폐지): D1 `stickers.kind` 열은 남아 있지만 읽지 않고 새 행에는 고정 값을 쓰며, 옛 사건의 `kind`는 읽고 버린다. 열을 지우는 정리는 따로 한다.

**세부: 스티커 보기.** 달력이 읽는 스티커는 세 원천의 합이다. 일정의 함(카테고리 색), 루틴 스티커(`planned`), 보너스(`early`: 계획한 날보다 먼저 한 일정). `early`는 실제로 한 날(`doneOn`)에, `more`는 스티커를 붙인 날(`on`)에 붙는다. 보너스는 모양이 다르고 분모에 들어가지 않는다.

**세부: 하루 기록(`record`).** 키는 `LocalDate`다.

| 필드 | 규칙 |
|---|---|
| 감정 | 하루에 대표 감정 하나. 사람마다 있는 감정 목록의 항목이다 |
| 한 줄, 일기 | 글. 키 입력마다가 아니라 멈춤 1.5초나 닫을 때 command 하나 |
| 사진 | 여러 장. 장수의 한도가 없다(4.8) |

- 감정 목록은 첫 로그인 때 14종(프로토타입의 8종과 D109의 6종)으로 시작한다. 바꾸지 않은 기본 감정은 줄로 저장하지 않고 도메인이 자리를 정한다: 처음 여덟은 1~8, 뒤의 여섯은 다른 감정이 차지하지 않은 첫 자리들이라 그 전에 있던 모든 감정 뒤에 선다(`emotionsOf`). 추가, 이름·이모지 변경, 숨기기, 순서 변경이 event다. 숨긴 감정으로 남긴 지난 기록은 그대로 보인다.
- "기록한 날"은 그날에 지금 남아 있는 것이 하나라도 있는 날이다(감정, 한 줄, 일기, 사진, 스티커, 함). 감정을 눌렀다 해제한 날은 journal에는 남고 기록한 날은 아니다.

**세부: 실제 날짜와 기록 시각.** 일요일에 금요일 운동을 표시하면 `occurredAt`은 금요일, `recordedAt`은 일요일이다. 지표는 `occurredAt`과 `doneOn`으로 센다. 그래서 31일에 하고 1일에 표시한 일은 31일이 속한 달에 들어간다.

**세부: 지표.** 일찍 해냄은 날짜 있는 항목이나 회차의 `doneOn`이 계획한 날보다 앞선 것이다. `P(기간, asOf)`는 그 기간에 계획된 날짜 있는 항목과 회차 가운데 계획한 날이 `asOf`이거나 그 이전인 것에서, 옮겨 나간 것, 제외한 회차, 일찍 해낸 것을 뺀 집합이다. 화면은 `asOf`에 오늘을 넣는다. 그래서 오늘 계획한 일은 아직 안함이어도 분모에 든다(`docs/design/decisions.md`의 "이번 달 숫자의 범위" 결정). 일찍 해낸 일은 보너스 스티커로만 세고 분모에 넣지 않는다. 계획한 날이 와도 분모에 돌아오지 않는다(같은 문서의 "일찍 해낸 일과 분모" 결정. 이 문서의 앞 판에서는 가정이었다). 일찍 해낸 일을 안함으로 되돌리면 그 일은 계획한 날의 분모로 돌아온다.

| 지표 | 정의 |
|---|---|
| 계획한 일 | `P`의 크기 |
| 해냄 | `P` 중 함의 수 |
| 완료율 | 해냄 / (해냄 + 안함). 미룬 일은 원래 날짜의 분모에서 빠지고 목적지에서 센다. 언젠가는 어디에도 들어가지 않는다 |
| 다시 챙긴 일(달 M) | `postponed` link가 하나 이상 있는 chain 중 끝 항목이 함이고 `doneOn`이 M에 드는 chain의 수 |
| 보너스 스티커(달 M) | `doneOn`이 M에 드는 `early`의 수 + `on`이 M에 드는 `more`의 수. `P`와 겹치지 않는다 |
| 루틴 성취 | `asOf`까지(그날 포함)의 회차 중 `planned` 스티커가 붙은 수 / 같은 범위의 회차 수. 회차는 그날에 적용되던 요일로 센다. 보관한 루틴은 보관 전의 회차까지 센다 |
| 기록한 날 | 위 규칙을 통과한 날의 수 |
| 대표 감정 | 최빈값. 감정 기록이 0이면 값도 문구도 없다 |

화면의 기본 표기는 개수다("계획한 일 12개 중 10개 해냄 · 다시 챙긴 일 2 · 보너스 스티커 3").

- 달력 아래 한 줄, 성장 탭, 이 달의 한 장은 같은 함수에 같은 `asOf`(오늘)를 넣어 얻는다. 화면마다 따로 세지 않으므로 세 곳의 숫자가 늘 같다.
- 이 달의 한 장은 저장하지 않고 열 때마다 계산한다. 달이 끝난 뒤에 남긴 기록도 그 달의 한 장에 반영된다(`docs/design/decisions.md`의 "이 달의 한 장과 늦은 기록" 결정). 지난 달은 달 전체가 `asOf` 안에 든다.
- 한 장 맨 아래의 "이번 달도 초록해."는 실적과 상관없이 나온다(같은 문서의 "'초록해' 위치" 결정). 그래서 `insight`의 출력에는 "모두 해냈다" 같은 판정 값을 두지 않는다(제안). 판정 값이 있으면 화면이 계획을 평가하는 문구를 달기 쉽다.
- 미뤘다가 계획한 날보다 앞서 해낸 일은 다시 챙긴 일과 보너스 스티커에 모두 센다(승인된 brief `.canon/changes/month-banner/brief.md`). 그 일은 일찍 해낸 일이라 `P`에는 들지 않는다.

### 4.5 저장: D1과 drizzle

**이론.** journey의 "durable"은 "받은 일은 잃지 않는다"는 성질이다. journey가 이 해석을 확인했고 Durable Object도 써도 된다고 했다(2026-11-25. 지정). effectrum은 그 성질을 `durability` guarantee로 적고 규모를 profile로 적는다: T0은 한 process에 아무것도 durable하지 않고, T1은 한 node에 durable store다. 작은 앱은 adapter와 topology가 단순할 뿐 계약은 단순하지 않다(`effectrum/docs/design/scale.md`). 나봄로그는 Cloudflare 위의 T1이다. 배포에서는 in-memory adapter를 거절하고, published port는 처음부터 `Call`(idempotency key), `Outcome`, `Page`를 갖는다.

**전략.**

- 기록원본은 D1 하나다(제안). journey의 조건은 "db 가 확실하지 않으면. neon 을 쓸까해."이다. 앞 판이 확인하지 못했던 것들(batch의 원자성, 유일 제약 충돌, trigger, drizzle `toSQL()`의 bind)은 로컬 workerd의 D1 실험에서 모두 동작했다(비공개 자료 `05-platform-and-sync` 1.1의 실험. 이 세션에서 다시 돌리지 않았다). 불확실이 풀렸으므로 D1을 유지한다. 원격 D1에서의 확인은 증분 0에 남는다.
- B안은 Neon(Postgres) + Hyperdrive다. Hyperdrive는 journey의 말이 아니라 Workers에서 Postgres에 닿는 길로 조사가 고른 것이다. Supabase는 후보가 아니다(journey: "그냥 pg 가 아니여서"). 전환 조건과 바뀌는 것은 세부의 표에 있다.
- Durable Object는 허용된 선택지다(journey). 지금은 쓸 이유가 없다. 한 사람의 쓰기를 직렬화하는 일은 D1의 유일 제약 재시도로 되고, 열린 기기에 변경을 밀어 주는 일은 요구되지 않았다. 쓰게 되면 저장이 아니라 상태 없는 hint 채널이 먼저다: 사람별 객체가 WebSocket을 쥐고 command 성공 뒤 head를 민다. 정본은 D1 그대로다([0016](adr/0016-runtime-and-alternatives.md)).
- route(사람) 안에서만 순서와 원자성을 약속한다. 그래서 나중에 사람마다 Durable Object나 사람별 DB로 옮기는 것은 같은 port의 다른 adapter다.
- ORM은 drizzle이다(지정). drizzle은 adapter 안에만 있다. 표 정의는 domain의 Schema와 별개이고 adapter가 옮긴다(`kino/docs/agents/architecture-backend.md`의 adapter 규칙).

**세부.**

D1의 한 command(effectrum의 idempotency 순서를 D1에 맞춘 것).

1. key의 형식과 앞선 시각을 본다(4.2). 트랜잭션 없이 idempotency 기록을 읽는다. 같은 key에 같은 입력이면 저장된 결과로 끝난다. 같은 key에 다른 입력이면 `OPERATION_REUSED`로 끝난다. 기록이 없고 key가 89일보다 오래됐으면 `OPERATION_EXPIRED`로 끝난다. 그 밖에는 2로 간다.
2. `prepare`: 그 사람의 journal head(`seq`)와 판단에 필요한 projection 행을 읽는다.
3. `body`: domain의 `decide`가 event를 만들고 `evolve`가 projection 변경을 만든다. 순수 계산이다.
4. batch 하나로 쓴다: idempotency 기록 insert(유일 제약), event insert(`(owner, seq)` 유일 제약), projection 변경.
5. commit 뒤에 답한다.

- 4의 batch가 유일 제약으로 되돌아가면 wrapper는 1부터 다시 한다(최대 3회). 어느 제약이 걸렸는지 가리지 않는다. 1에서 기록이 보이면 같은 key의 다른 요청이 먼저 commit한 것이므로 저장된 결과로 답한다(입력이 다르면 `OPERATION_REUSED`). 기록이 없으면 다른 command가 같은 `seq`를 먼저 쓴 것이므로 2에서 새 head로 다시 판단한다. 3회 뒤에도 안 되면 `STORE_UNAVAILABLE`이다.
- effectrum의 시험은 "두 번째 insert가 기다린다"는 Postgres의 사실에 기댄다. D1에는 대화형 트랜잭션이 없어 "기다린다"가 "실패한다"로 바뀐다. 로컬 실험이 이 동작을 확인했다: 같은 `(owner, seq)`를 쓰는 batch 다섯 개를 동시에 보내자 하나만 성립하고 넷은 통째로 취소됐고, 둘째 문장이 유일 제약에 걸린 batch는 첫 문장의 행도 남기지 않았다(비공개 자료 `05-platform-and-sync` 1.1). 증분 0의 conformance suite가 원격 D1에서 같은 것을 고정한다.
- idempotency 기록은 commit부터 90일 둔다(제안). key는 command를 만든 쪽이 정한 UUIDv7이라 만든 시각을 담는다. 기록이 없고 89일보다 오래된 key의 command는 다시 실행하지 않고 `OPERATION_EXPIRED`로 거절한다. 기기는 그것을 "반영하지 못한 기록"으로 옮긴다. 형식, 시계 오차의 허용, 89일인 이유는 4.2의 "idempotency key의 계약"에 있다. 만든 지 89일이 넘은 작업 행은 Cron이 다시 시작하지 않고 실패로 남긴다. 그 step의 key가 만료됐기 때문이다. effect-local이 보존이 끝난 receipt를 같은 방식으로 다룬다(비공개 자료 `04-effect-ecosystem` 3.8).

drizzle schema와 journal·projection의 관계.

| 표 무리 | 누가 쓰나 | drizzle schema | migration |
|---|---|---|---|
| `auth_*` (user, session, account, verification) | better-auth | better-auth CLI가 생성한 파일(`schema/auth.gen.ts`). 손으로 고치지 않는다 | `drizzle-kit generate` |
| `journal`, `idempotency`, 표식 표 `erasures`와 `purges` | port wrapper만. 표식 표는 "완전히 지우기"와 계정 삭제만 | 손으로 쓴 표 정의. append-only trigger는 사용자 SQL migration | `drizzle-kit generate`, trigger는 `generate --custom` |
| projection (`plan_items`, `series`, `occurrence_overrides`, `move_links`, `routines`, `stickers`, `rest_periods`, `day_entries`, `photos`, `moods`) | 각 plugin의 SQL facade | plugin마다 파일(`schema/<plugin>.ts`). drizzle의 schema 목록은 켠 plugin의 파일이다 | `drizzle-kit generate` |
| 운영 표 (`invites`, `feedback`, `uploads`, `jobs`) | `account`, `app`, `record`, `data` | module마다 파일 | `drizzle-kit generate` |

- event의 payload는 JSON text 열이다. 쓸 때 domain Schema로 encode하고 읽을 때 `Schema.fromJsonString`으로 decode한다. 표의 열은 찾는 데 쓰는 것만 둔다(`owner`, `seq`, `module`, `type`, `occurred_at`, `recorded_at`).
- projection 표는 버려도 된다. journal에서 다시 만든다.
- 도메인 표는 `auth_user.id`를 값으로만 들고 foreign key를 걸지 않는다. 인증을 바꿔도 도메인 표를 옮기지 않는다.
- driver는 하나다: D1(`drizzle-orm/effect-d1`, drizzle 1.0.0-rc.6). test도 workerd의 D1에서 돈다. `vp dev`와 `wrangler dev`가 쓰는 것과 같은 workerd다(4.13). 앞 판의 시험용 bun:sqlite driver는 두지 않는다. 같은 SQL을 두 engine에서 돌릴 이유가 없어졌다. Durable Object로 옮기게 되면 `drizzle-orm/effect-sqlite-do`가 그때의 driver다.
- "여러 문장을 한 번에 원자적으로"는 adapter 안의 함수 하나(`commit`)에 있다. drizzle의 `effect-d1`에는 `batch`가 없고 그 `transaction`은 D1이 지원하지 않는 `withTransaction`을 부른다. `@effect/sql-d1` 4.1.5의 `D1Client.batch(statements)`가 원자적 D1 batch를 낸다(비공개 자료 `04-effect-ecosystem` 5장, `05-platform-and-sync` 1.1이 package 소스에서 확인). `commit`은 그것을 쓴다(제안). drizzle의 `toSQL()`이 낸 `{ sql, params }`를 `D1Client.batch`의 statement로 넘기는 방법은 확인되지 않았다. 안 되면 `commit`이 D1 binding의 `prepare(sql).bind(...params)`와 `batch()`를 직접 부른다. 이 길은 실험으로 확인됐다. 둘 중 하나만 둔다.
- D1의 제약 가운데 설계에 닿는 것(비공개 자료 `05-platform-and-sync` 1.1의 표와 실험).

| 제약 | 값 | 닿는 곳 |
|---|---|---|
| 문장당 bound parameter | 100 | 한 문장에 넣는 행 수를 제한한다(열 10개면 10행). `ApplyImport`와 `RebuildProjections`가 닿는다 |
| 쿼리 시간 | 30초(batch 전체) | `RebuildProjections`를 chunk로 나눈다 |
| 쓰기 행 | 무료 하루 100,000. index도 행으로 센다 | command당 쓰기 행을 index까지 세어 약 15행으로 잡는다(4.12) |
| 행 크기 | 2 MB | 사진은 R2에 있다. 일기 한 편은 닿지 않는다 |
| DB 하나의 처리량 | 단일 thread | 사람 수가 늘면 먼저 닿는 한도가 아니다. 크기가 먼저다(2.4) |

- trigger는 경계가 아니라 안전망이다. binding을 가진 코드는 `DROP TRIGGER`를 할 수 있다. 버그와 실수를 막고 악의는 막지 못한다. Postgres는 role의 권한으로 경계를 만든다.
- B안: Neon(Postgres) + Hyperdrive.

| | D1(지금) | Neon + Hyperdrive(B안) |
|---|---|---|
| 한 command의 원자성 | batch 하나. 읽기는 batch 밖 | 대화형 트랜잭션과 사람별 advisory lock |
| append-only | trigger(안전망) | trigger와 role 권한(경계) |
| 지연과 CPU | binding 호출. driver가 없다 | Worker → Hyperdrive → Neon. APAC region은 싱가포르와 시드니뿐이다. 유휴 5분 뒤 꺼지고 다음 query에 수백 ms가 든다 |
| 무료 한도 | DB 500 MB, 쓰기 하루 10만 행 | Neon 1 GB와 월 100 CU-hour, Hyperdrive 하루 10만 query |
| 복구 | Time Travel 7일 | history 6시간 |
| 운영 | Cloudflare 한 곳 | 두 곳. secret 하나 더 |
| 옮길 때 다시 쓰는 것 | — | schema 파일(`sqliteTable` → `pgTable`, JSON 열, 날짜), `sql-d1` adapter를 Postgres adapter로, better-auth의 provider를 `pg`로, journal 옮기기. domain과 application은 그대로다 |

전환 조건(하나라도): 증분 0의 원격 확인에서 batch의 원자성, trigger, migration 가운데 하나가 로컬과 다르다. 사람 사이를 가로지르는 트랜잭션이 필요해진다. 동시 쓰기 재시도가 하루 10회를 넘는다. 근거와 수치는 비공개 자료 `05-platform-and-sync` 1.2–1.3이 Neon과 Cloudflare 문서에서 확인했다. `@effect/sql-pg`와 drizzle의 Effect Postgres client가 Workers에서 도는지는 확인되지 않았다.

- `drizzle-kit push`는 쓰지 않는다. 적용된 migration은 고치지 않는다(`kino/docs/agents/architecture-backend.md`의 migration 규칙).

### 4.6 동기화와 오프라인

**이론.** 필요한 것은 여러 사람의 변경을 합치는 일이 아니라, 한 사람의 쓰기를 끊기는 네트워크 너머로 한 번씩만 전하는 일이다. Replicache의 구조가 이 문제의 정석이다: client의 변경을 이름 있는 mutation으로 쌓아 순서대로 push하고, 서버가 다시 실행해 권위 상태를 만들고, 알림은 내용 없는 힌트다 `[확인: https://doc.replicache.dev/concepts/how-it-works]`. oqa의 CLI outbox가 같은 계약을 파일로 쓴다(`oqa/packages/application/src/ports/state-client.ts`의 머리 주석). journey가 가리킨 Linear sync engine 분석(팀의 비공개 study `33-sync-engine-crdt-ot`)도 같은 뼈대다: 서버가 주는 하나의 순서, 낙관적 적용, 재시작에도 남는 로컬 queue, client가 만든 id. 그 분석의 결론은 이 문제의 "충돌"이 갈라진 복사본이 아니라 오래된 화면이나 잃은 의도이고, 한 사람의 journal이 서버에서 직렬이면 CRDT가 답할 질문이 없다는 것이다(비공개 자료 `05-platform-and-sync` 5.1이 항목마다 맞춰 봤다. 이 세션에서 study를 직접 읽지는 않았다).

**전략.**

- 서버가 권위다. 저장되는 판정(옮김 chain, journal, 완료율)은 서버 use case가 한다. 기기는 낙관적으로 그릴 뿐이다.
- 로컬 우선 동기화 엔진(Replicache, Zero, LiveStore, CRDT)은 들이지 않는다(6장). effect-local은 같은 계약을 library로 낸 선례이고 참고만 한다. 서버가 SQL 트랜잭션에 기대어 D1에서 돌지 못하고, npm에 없고, peer가 `effect ~4.0.0`이다(비공개 자료 `04-effect-ecosystem` 3.7).
- 쓰기는 자체 outbox, 읽기는 TanStack Query 캐시의 영속화다. TanStack Query의 paused mutation 저장을 쓰기 대기열로 쓰지 않는다. outbox는 "기기에 쓴 뒤에만 화면이 받았다고 한다"를 지켜야 한다.
- 기기의 저장소는 Dexie(4.4.7)로 여는 IndexedDB DB이고 사람마다 하나다(`nabom:<쓴 사람의 id>`; journey가 허용했다. 채택은 제안). Dexie는 transaction, schema 버전과 upgrade, 구독(`liveQuery`)을 준다. 순서와 "거절된 것을 지우지 않는다"는 우리 계약이라 그대로 우리가 쓴다. Dexie Cloud는 쓰지 않는다. Effect의 `@effect/platform-browser` `IndexedDb*`도 후보였지만 unstable 표시가 붙어 있다(비공개 자료 `04-effect-ecosystem` 10장).
- outbox를 비우는 길은 하나다. Background Sync는 Android Chrome에 있고 iOS Safari에 없다 `[확인: MDN browser-compat-data의 SyncManager]`. Android에서만 쓰면 둘째 길이 생긴다. 어느 쪽에도 쓰지 않고, 앱이 열릴 때, 보일 때, online이 될 때 비운다.
- 코드는 하나다. 같은 service worker, outbox, manifest가 두 플랫폼에 올라간다. 플랫폼마다 다른 것은 설치 안내와 시험 절차뿐이다.

**세부.**

| 방향 | 계약 |
|---|---|
| push | outbox가 넣은 순서대로 하나씩 보낸다. 앞 command가 답(성공이나 거절)을 받기 전에 다음을 보내지 않는다. 각 command는 만들 때 정한 idempotency key를 끝까지 쓴다. 여러 개를 한 요청에 싣지 않는다(하루 수백 개라 필요가 없다. 느리다는 측정이 나오면 그때 싣는다) |
| ack | 성공 envelope의 `meta`에 그 사람의 journal head와 이 command가 건드린 scope가 온다 |
| 읽기 | 그 사람의 읽기에도 성공 envelope의 `meta.head`가 온다. 서버가 읽기 직전에 읽은 journal head라서, 그 읽기는 head까지의 쓰기를 모두 담는다. 기기는 남겨 둔 읽기를 이 head로 비교하고(시계는 쓰지 않는다), 다시 연 앱은 들은 head보다 뒤처진 읽기만 다시 묻는다 |
| pull | `QUERY /v1/events/summarize`에 `{ "where": { "seq": { "$gt": <마지막으로 본 seq> } }, "groupBy": ["scope"] }` → `{ items: [{ scope, count }] }`와 `meta.head`. event의 내용을 내려보내지 않는다. 웹은 scope에 해당하는 query를 다시 읽는다. `events`의 registry는 v1에 이 모양 하나만 허락한다 |
| 시점 | 앱이 열릴 때, 보일 때, online이 될 때, command 성공 직후. 주기 polling과 WebSocket은 없다 |
| scope | `schedule:month:YYYY-MM`, `routine:month:YYYY-MM`, `record:month:YYYY-MM`, `schedule:someday`, `routine:list`, `record:moods`, `account:profile`, `app:feedback` |

기기의 DB(사람마다 `nabom:<쓴 사람의 id>`, Dexie. 앱은 마지막으로 로그인한 사람의 것만 연다. 로그아웃은 그 DB를 지운다: 결정은 ADR 0008 결정 12).

| 표 | 담는 것 | 규칙 |
|---|---|---|
| `outbox` | 보낼 command(쓴 사람, operation 이름, 입력, idempotency key) | 넣은 순서로 나간다. `put`은 transaction이 끝난 뒤에만 돌아온다. 로그인한 사람의 DB에 있는 행만 보낸다. 다른 사람은 그 DB를 열지 않는다(4.7의 로그아웃) |
| `rejected` | 거절된 command와 그 failure | 앱이 오래됐다는 이유로 지우지 않는다. "반영하지 못한 기록"으로 또뚱이가 보고 지운다. 로그아웃과 초대 취소에서만 같이 지워진다 |
| `photos` | 아직 올리지 못한 사진 bytes | 올라가면 지운다(4.8) |
| `queryCache` | TanStack Query의 영속 캐시 | 정본이 아니다. 버려도 된다 |

- 낙관적 갱신: 잦은 동작(함, 스티커, 감정)은 같은 domain 함수(`evolve`)로 캐시를 먼저 바꾼다. 서버의 답이 오면 캐시를 서버 것으로 바꾼다. 거절되면 낙관적 변경을 되돌리고 남은 대기 command를 다시 얹는다.
- 화면은 "아직 올리지 못한 기록 N개"를 늘 보인다(`outbox`와 `photos`의 수). OS가 저장소를 비우면 잃는 것은 캐시와 아직 보내지 않은 command뿐이다.
- 오래된 캐시는 버린다(Linear에서 가져온 규칙. Linear는 28일 넘은 로컬 data를 초기화한다). 캐시의 계약 버전이 앱과 다르거나 30일 넘게 열지 않았고 `outbox`가 비어 있으면 `queryCache`를 지우고 서버에서 다시 읽는다. `outbox`, `rejected`, `photos`는 이 규칙으로 지우지 않는다.
- 쓰기 오류를 숨기지 않는다. `outbox`의 `put`이 실패하면(저장 공간 부족 포함) 그 자리에서 "기록하지 못했어요"를 보인다. Linear처럼 DB를 지우고 다시 시작하는 반응은 쓰지 않는다. 보내지 않은 기록이 거기 있다.
- 실패의 분류는 한 곳(`shared/outbox`)에서 한 번 한다: 닿지 않음(그대로 두고 다시), 다시 보낼 수 있음, 로그인 필요(멈춤), 거절(`rejected`로). 4.2의 failure 표가 그 대응이다.
- 앱 갱신(D82): 앱은 스스로 최신으로 바뀐다. 앱이 보일 때마다(그리고 열려 있으면 10분마다) 새 빌드를 찾고, 기다리는 새 service worker는 사람이 입력칸에 쓰거나 손가락을 대고 있지 않을 때 곧바로 켜져 화면을 다시 그린다(그렇지 않으면 입력이 끝나거나 앱이 뒤로 갈 때). 사진을 줄이는 중이거나 글·초안을 기기에 담는 중이면 앱이 뒤에 있어도 그 일이 끝난 다음에 켠다(쓰기는 끊지 않는다). 서버가 422 `CLIENT_UNSUPPORTED`로 옛 앱을 거절하면 기다리지 않고 바로 바꾼다. 보내지 않은 기록(`outbox`)과 초안은 IndexedDB에 있어 다시 그려도 남는다. worker는 `clients.claim`을 하지 않는다(옛 빌드로 그린 화면에 새 파일을 내주지 않으려고 새 worker가 켜진 뒤 화면을 다시 그린다).

두 플랫폼의 차이(비공개 자료 `05-platform-and-sync` 4.1이 WebKit의 글, MDN browser-compat-data, Chromium 문서에서 확인).

| 항목 | iOS(Safari, 홈 화면 앱). journey | Android(Chrome, WebAPK). 또뚱이 | 나봄로그에서 |
|---|---|---|---|
| 설치 | 공유 → "홈 화면에 추가". 설치 event가 없다. iOS 26부터 홈 화면에 추가한 사이트는 web app으로 열린다 | `beforeinstallprompt`로 자체 설치 버튼을 둘 수 있다 | 설치 안내만 다르다. Android는 버튼, iOS는 순서 안내 |
| Background Sync | 없다 | 있다 | 어느 쪽에도 쓰지 않는다 |
| 저장소 영속(`persist()`) | 홈 화면 web app인지 같은 heuristic으로 허락한다 | 사용 이력으로 자동 허락한다 | 시작할 때 요청한다. `persisted()`의 결과를 제보의 자동 첨부에 넣는다 |
| 저장 한도 | origin당 디스크의 60%까지 | 같다 | 가장 큰 것은 올리지 못한 사진이다. 올라가면 지운다 |
| 7일 삭제 | Safari 탭에만 걸린다. 홈 화면 web app은 자기 사용 일수를 센다 | 해당 없음 | 설치해서 쓰도록 안내한다 |
| 브라우저와의 저장소 | 홈 화면 앱은 Safari와 분리된 컨테이너다. 추가하는 순간 cookie만 복사된다 | WebAPK은 Chrome을 껍데기로 쓴다 | 로그인은 설치한 앱 안에서 확인한다(4.7) |
| 파일 입력 | `accept`가 HEIC를 포함하지 않으면 JPEG로 바꿔 넘긴다 | JPEG가 기본이다 | `accept="image/jpeg,image/png"`(4.8) |
| 백그라운드 | 페이지가 예고 없이 죽을 수 있고 `pagehide`가 오지 않기도 한다 | — | 초안은 닫을 때가 아니라 멈출 때마다 기기에 적는다 |

PWA의 공통 결정.

| 항목 | 결정 | 근거 |
|---|---|---|
| manifest와 icon | PNG 192·512·maskable, `apple-touch-icon` 180 PNG. `display: standalone`. manifest를 정적 파일로 둘지 PWA plugin이 만들지는 증분 0에서 정한다 | 프로토타입 결함 13(blob URL manifest, SVG icon) |
| 확대 | `user-scalable=no`를 쓰지 않는다 | 프로토타입 결함 15 |
| service worker | 앱 shell(해시된 정적 파일)과 사진 bytes의 `GET`만 캐시한다. `/v1/*`의 다른 응답은 route로 잡지 않는다 | Cache API는 GET만 저장한다. 캐시가 둘이면 어느 것이 최신인지 모른다(4.2) |
| 저장소 | `navigator.storage.persist()`를 요청한다 | `[확인: https://webkit.org/blog/14403/updates-to-storage-policy/]` |
| 7일 삭제 | Safari의 7일 script 저장소 삭제는 Safari 사용 일수로 세고, 홈 화면 web app은 자기 counter를 갖는다 | `[확인: https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/]` |
| 알림 | 없다 | `docs/design/decisions.md`의 "알림" 결정 |
| 빌드 | vite-plus 1.8.0, `@cloudflare/vite-plugin` 1.70.1, `vite-plugin-pwa` 2.0.0이 함께 `vp build`를 통과한다 | 비공개 자료 `05-platform-and-sync` 4.4의 실험 |

확인하지 못한 것: 설치한 앱에서 Google로 나갔다 돌아올 때 session cookie가 유지되는지(4.7의 절차로 두 기기에서 확인한다). 두 기기의 앱 안에서 QUERY가 나가는지(증분 0).

### 4.7 인증

**이론.** 로그인은 또뚱이가 가장 먼저 만나는 일이고 실패하면 아무것도 못 한다. 직접 만들 이유가 없는 영역이다. better-auth는 data와 보안을 가진 코드를 package로 두고 앱 코드에서 조립하는 방식이고(`effectrum/README.md`가 드는 예), journey 레포에 선례가 있다(`bard/apps/gateway/src/auth.ts`: `betterAuth` + `drizzleAdapter` + `bearer`).

**전략.**

- better-auth 1.7 + Google provider + 초대 allowlist(지정).
- better-auth의 type은 adapter module `account-better-auth` 밖으로 나오지 않는다. application이 아는 것은 kernel의 `Authenticator`·`Authorizer`와 `account/Sessions` port다.
- 사람의 식별자는 Google의 `sub`다. 이메일이 아니다. Google 문서가 이메일을 고유 식별자로 쓰지 말라고 한다 `[확인: https://developers.google.com/identity/openid-connect/openid-connect]`. 초대는 가입하는 순간의 이메일로만 본다.
- Cloudflare Access와 직접 구현은 버렸다(6장).

**세부.**

```mermaid
sequenceDiagram
  participant W as PWA
  participant E as edge-http
  participant B as account-better-auth
  participant G as Google
  participant A as account module
  W->>E: /api/auth/sign-in/social (google)
  E->>B: handler(request)
  B->>G: authorization code flow
  G-->>B: id token (sub, email, email_verified)
  B->>A: user 생성 전 hook: 초대에 있는 이메일인가
  A-->>B: 허락 또는 거절
  B-->>W: session cookie (httpOnly, secure, SameSite=Lax)
  W->>E: POST /v1/plan-items
  E->>A: Authenticator.authenticate(credential)
  A-->>E: PrincipalRef
  E->>E: Call { principal, requestId, idempotencyKey }
```

| 항목 | 결정 | 근거 `[확인: better-auth 문서 1.7]` |
|---|---|---|
| DB | `account-better-auth`가 composition root에서 받은 D1 binding을 `drizzle-orm/d1`(Promise)로 열어 `@better-auth/drizzle-adapter`의 `drizzleAdapter(db, { provider: "sqlite" })`에 넘긴다. 이 instance는 `auth_*` 표만 안다. `sql-d1`의 Effect client와 별개다. better-auth는 `drizzle-orm >=1.0.0-rc.1`을 받는다 | https://www.better-auth.com/docs/adapters/drizzle (adapter package 이름), npm `better-auth@1.7.28`의 peerDependencies |
| schema | better-auth CLI가 생성(`auth generate`), migration은 `drizzle-kit generate` | 같은 문서 |
| Workers | `nodejs_compat`(compatibility date 2026-08-04 이후 기본), secret은 `wrangler secret`, client IP는 `cf-connecting-ip`, 뒤 작업은 `waitUntil`. KV는 secondary storage로 쓸 수 없다 | https://www.better-auth.com/docs/guides/cloudflare |
| base URL | `baseURL`을 명시한다. 없으면 Google callback이 어긋난다 | https://www.better-auth.com/docs/authentication/google |
| 초대 | `databaseHooks.user.create.before`에서 초대 목록에 없거나 `email_verified`가 아니면 거절한다. hook은 composition root가 넘긴 초대 확인 함수(Promise)를 부르고, 그 함수는 entry의 runtime으로 `account` module의 query를 돈다. adapter가 `invites` 표를 직접 읽지 않는다. 예외: `OPERATOR_EMAILS`에 든 인증된 이메일은 초대 없이 가입한다(승인된 brief `.canon/changes/google-login/brief.md`) | https://www.better-auth.com/docs/concepts/database (before hook이 `false`나 `APIError`로 중단) |
| 초대 취소와 member의 자격 | 매 요청 `Authenticator`가 그 사람의 상태를 본다. 들어올 수 있는 사람은 취소되지 않은 초대로 가입한 사람과 `OPERATOR_EMAILS`에 든 인증된 이메일의 사람이다. 어느 쪽도 아니면 다음 요청부터 `MEMBER_DENIED`다. session cookie cache는 5분 이하 | https://www.better-auth.com/docs/concepts/session-management (cookie cache 동안 취소가 늦게 보인다) |
| session | cookie, 같은 출처. 30일, 쓸 때마다 연장 | https://www.better-auth.com/docs/concepts/cookies (Safari ITP 문제는 API가 다른 도메인일 때) |
| 운영자 | `OPERATOR_EMAILS`에 든 사람만 초대와 제보 관리 method를 부른다. 목록에서 빠지면 운영자 권한만 잃는다. 초대가 없으면 위 행대로 다음 요청부터 `MEMBER_DENIED`다. `OPERATOR_EMAILS`는 Worker의 secret이다(3.4) | 같은 brief |
| 로그아웃(증분 1) | better-auth의 sign-out endpoint로 session을 끝내고 로그인 화면으로 간다. 누르면 먼저 대기 쓰기를 올린다. 모두 올라가면 묻지 않는다. 올리지 못한 쓰기나 거절된 기록이 남으면 그 수와 함께 한 번 묻고, 확인하면 그 사람의 DB와 읽기 캐시와 사진 파일을 모두 지운다. 취소하면 아무것도 지우지 않는다. 초대 취소(403)는 묻지 않고 같이 지운다. 로그인 만료(401)는 읽기만 지우고 쓴 것은 그 사람의 DB에만 남아 그 사람이 다시 로그인하면 올라간다(4.6, ADR 0008 결정 18) | 승인된 brief `.canon/changes/google-login/brief.md`, `.canon/changes/cloud-sync/brief.md`, `.canon/changes/offline-cache/brief.md` |
| CLI·MCP | 웹 설정에서 발급한 개인 token. better-auth의 어느 plugin으로 낼지는 구현 때 정한다(bard는 `bearer`를 쓴다) | 9장 결정 10 |
| Google Cloud | 동의 화면은 External, 게시 상태는 Testing(test user 100명까지). scope는 `openid email profile`뿐 | `[확인: https://support.google.com/cloud/answer/15549945]` |

`Authorizer`의 규칙은 하나다. member는 자기 route의 resource만 다룬다. 운영자 method는 초대와 제보 관리뿐이고 다른 사람의 기록을 읽는 method는 없다.

설치한 앱에서의 로그인은 문서로 풀리지 않는다. iOS의 홈 화면 앱은 Safari와 저장소가 분리돼 있고, Google로 나갔다 돌아올 때 cookie가 어느 컨테이너에 남는지 1차 출처에서 찾지 못했다(비공개 자료 `05-platform-and-sync` 4.2). 그래서 증분 1에서 두 기기로 확인한다.

1. journey의 iPhone에서 dev Worker를 홈 화면에 추가하고 앱 안에서 로그인한다.
2. 앱을 완전히 닫았다가 다시 열어 session이 남는지 본다. 이틀 뒤에도 본다.
3. 또뚱이의 Android(Chrome이 설치한 앱)에서 같은 절차를 한다.
4. 한쪽이라도 실패하면 Google의 ID token을 받아 better-auth의 `idToken` 로그인으로 바꾼다(redirect가 없다). redirect 방식과 함께 두지 않고 교체한다.

### 4.8 사진

**이론.** 프로토타입은 사진을 원본 크기 그대로 localStorage에 넣어 저장이 조용히 실패했다. journey의 말은 "첨부할 수 있는 이미지 수는 당장은 제한하지말고. 대신 클라이언트에서 미리 압축해서 주거나 서버에서 압축하는 cloudflare 의 image 관련 기능을 쓰든 해야겠지."이다(2026-11-25). 둘 가운데 기기에서 압축하는 쪽을 고른다(제안). 서버가 원본을 받으면 위치 정보가 든 bytes가 서버를 지난다. Workers 무료 요금제의 CPU 10 ms로는 서버에서 다시 인코딩할 수도 없다 `[확인: https://developers.cloudflare.com/workers/platform/limits/]`.

**전략.**

- 하루에 붙이는 사진의 수에 한도가 없다(지정). 한 장의 크기에는 상한을 둔다(제안): 올라오는 사진은 장당 3 MB까지이고 넘으면 `PHOTO_TOO_LARGE`다. 기기가 줄인 결과는 그보다 작다.
- 기기에서 줄이고 JPEG 하나로 다시 인코딩한다. Safari의 canvas는 WebP를 인코딩하지 못한다(비공개 자료 `05-platform-and-sync` 3.1의 browser-compat-data).
- 다시 인코딩한 이미지에는 EXIF가 실리지 않는다 `[기억]`. 서버는 올라온 bytes에 EXIF가 있는지만 확인하고 있으면 거절한다. 서버가 지워 주지 않는다.
- iOS의 HEIC는 파일 입력의 `accept`로 다룬다. WebKit은 2024-03부터 `accept`가 이미지 형식을 제한하고 HEIC를 포함하지 않을 때만 JPEG로 바꿔 넘긴다(비공개 자료 `05-platform-and-sync` 3.2, https://bugs.webkit.org/show_bug.cgi?id=267277). 그래서 `accept="image/jpeg,image/png"`로 둔다. `image/*`로 두면 HEIC 원본이 넘어올 수 있다.
- bytes는 Worker를 거쳐 R2 binding으로 쓴다. presigned URL은 쓰지 않는다. R2 binding은 presigned URL을 만들지 못하고 S3 자격 증명이 따로 필요하다 `[확인: https://developers.cloudflare.com/r2/api/s3/presigned-urls/]`.
- Cloudflare Images는 B안이다(세부의 표).
- 위치·기기·날씨 같은 사진 메타는 저장하지 않는다.

**세부.**

1. 사진을 고른다. 여러 장을 한 번에 고를 수 있다. 웹이 장마다 `createImageBitmap(file, { resizeWidth, resizeQuality: "high", imageOrientation: "from-image" })`로 줄여 긴 변 2048 px 본과 512 px thumbnail을 JPEG로 만든다. 전체 크기의 canvas를 만들지 않는다(큰 사진에서 iOS의 메모리를 넘지 않게).
2. 웹이 bytes를 기기 DB의 `photos` 표에 넣고 한 장씩 `POST /v1/photos`로 올린다(multipart: `id`, `image`, `thumbnail`, 각 SHA-256). `id`는 기기가 만든다.
3. Worker가 크기를 보고, 앞부분에서 EXIF segment를 찾아 있으면 `PHOTO_INVALID`로 거절한다. 없으면 `Blobs.put(key, bytes, { sha256 })`으로 쓴다. key는 `u/<owner>/p/<photoId>/<variant>.jpg`다.
4. 웹이 `POST /v1/photos/{id}/attach`에 `{ day }`를 보내 그날에 붙인다. 이 command는 outbox를 지나고 `record/PhotoAttached` event가 생긴다. 떼기는 `POST /v1/photos/{id}/detach`다.
5. 읽기는 `GET /v1/photos/{id}/image`와 `GET /v1/photos/{id}/thumbnail`이다. session과 주인을 확인하고 내보낸다. R2 bucket은 공개하지 않는다. 응답은 `Cache-Control: private, immutable`이고 service worker가 캐시한다. 그날의 사진과 순간 모음은 같은 list다: `QUERY /v1/photos`에 `{ "where": { "day": { "$gte": …, "$lte": … } } }`.

- 올렸지만 붙이지 않은 업로드는 24시간 뒤 Cron이 지운다.
- 뗀 사진의 bytes를 언제 지우는지는 journey가 정한다(9장 결정 7). event는 남는다.
- 여러 장일 때 달력과 "이 달의 한 장"이 어느 사진을 보이는지는 디자인이 정한다. 모델은 순서 있는 여러 장이다.

용량(추정. 장당 본과 thumbnail을 합쳐 1.2 MB, 두 사람).

| 한 사람이 하루에 | 연 증가 | R2 무료 10 GB까지 |
|---|---|---|
| 1장 | 0.9 GB | 약 11년 |
| 3장 | 2.6 GB | 약 4년 |
| 10장 | 8.8 GB | 약 1년 |

무료를 넘으면 GB-월 $0.015다 `[확인: https://developers.cloudflare.com/r2/pricing/]`. 100 GB를 두면 월 $1.35다. 장수를 제한하지 않아도 비용이 사진 한도를 정할 일은 없다.

B안: Cloudflare Images(비공개 자료 `05-platform-and-sync` 3.3이 Cloudflare 문서에서 확인).

| | 기기에서 줄이기(지금) | Cloudflare Images(B안) |
|---|---|---|
| 원본 | 서버에 닿지 않는다 | Worker가 원본을 받아 Images binding에 넘긴다. 위치 정보가 든 bytes가 서버를 지난다 |
| 한도 | 없다 | 월 5,000 unique 변환이 무료다. 사진마다 변환 둘이면 월 2,500장이다. 넘으면 과금 없이 새 변환이 오류가 된다 |
| EXIF | 다시 인코딩하며 사라지고 서버가 검사한다 | binding은 `metadata` parameter를 노출하지 않는다 |
| HEIC | OS가 JPEG로 바꿔 넘긴다 | 입력으로 받는다 |

전환 조건: 두 플랫폼 가운데 하나에서 기기 압축이 서지 않는다(HEIC가 그대로 넘어오거나 큰 사진에서 죽는다). 그때 쓰기 경로를 Images로 바꾸고 기기 경로를 지운다. 둘을 함께 두지 않는다. 원본이 서버를 지나게 되므로 journey의 결정이 필요하다. 여러 크기나 다른 형식이 필요해지는 경우는 다르다. 그때는 R2의 JPEG를 읽는 쪽에서 변환한다.

확인하지 못한 것: iPhone에서 `accept`를 제한했을 때 HEIC가 JPEG로 오는지와 48 MP 사진이 죽지 않는지, Android Chrome에서 같은 경로가 도는지. 증분 5에서 두 기기로 확인한다.

### 4.9 제보

**이론.** 또뚱이가 쓰다가 바로 말하고, journey가 바로 고친다. 그러려면 제보가 journey가 이미 일하는 곳(GitHub issue)에 도착해야 한다. GitHub token이 기기에 있으면 안 된다. oqa에 같은 port와 adapter가 있다(`oqa/packages/application/src/ports/github.ts`, `oqa/packages/adapters/src/github-http/`).

**전략.**

- 제보는 서버 use case다. 기기는 `app/App`의 method를 부를 뿐이다.
- 받는 것과 GitHub에 올리는 것을 나눈다. 받으면 D1에 쓰고 `pending`으로 답한다. 올리는 일은 Workflows가 끝낸다. GitHub가 죽어도 제보는 받는다.
- GitHub 인증은 GitHub App이다(제안). GitHub 문서가 오래 가는 연동에는 App을 쓰라고 한다 `[확인: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens]`. issue가 journey 본인이 아니라 bot 이름으로 올라와 구분된다. installation token은 1시간짜리다. 버린 옵션은 6장.
- 자동 첨부에 기록 내용을 넣지 않는다.

**세부.**

| | 들어가는 것 | 들어가지 않는 것 |
|---|---|---|
| 또뚱이가 쓰는 것 | 종류(제안, 불편), 글, 직접 고른 스크린샷(선택) | — |
| 자동 첨부 | 보고 있던 화면의 경로, 앱 build와 계약 버전, 기기 정보(OS 버전, 홈 화면 앱 여부, 화면 크기, 언어, 시간대), 아직 올리지 못한 기록 수, 최근 failure 5개의 code와 request id | 일정 제목, 일기, 한 줄, 감정, 사진, 이메일 |
| 보내기 전 | 기본 화면에는 함께 가는 정보의 종류와 개수만 보인다. `보낼 내용 보기`를 펼치면 서버로 가는 내용이 그대로 보인다. 화면에 펼쳐 보이는 것과 보내는 것은 같은 값이다(`docs/design/decisions.md`의 "제안·불편 보내기의 함께 가는 정보" 결정) | failure code 같은 내부 이름은 펼치기 전의 화면에 나오지 않는다 |

```mermaid
sequenceDiagram
  participant W as PWA
  participant A as app module
  participant J as Jobs (Workflows)
  participant G as GitHub
  W->>A: POST /v1/feedback-reports (Idempotency-Key)
  A->>A: feedback 행 쓰기
  A->>J: start(FileFeedback, id = feedbackId)
  A-->>W: Outcome.pending
  J->>G: marker로 기존 issue 찾기
  alt 없음
    J->>G: POST /repos/{owner}/{repo}/issues
  end
  J->>A: issue 번호 저장
```

- **중복 방지.** GitHub의 issue 생성에는 idempotency key가 없다. issue 본문에 `<!-- nabom-feedback:<id> -->` marker를 넣고, 만들기 전에 그 marker의 issue를 찾는다. 응답을 잃고 다시 시도해도 둘이 되지 않는다(oqa의 filing이 같은 중복 확인을 한다).
- **재시도.** Workflow step이 백오프로 다시 한다. 끝내 실패하면 그 제보는 실패로 남고 Cron이 하루 뒤 다시 시작한다.
- **label과 본문.** label은 `from-app`과 `kind:idea` 또는 `kind:bug`다. 본문은 코드의 template 하나에서 만든다: 글, 화면, 앱·기기, 최근 failure code, marker.
- **스크린샷.** 사진과 같은 길을 지난다(4.8): 기기에서 다시 인코딩하고, 서버는 EXIF가 있으면 `PHOTO_INVALID`로 거절한다. 제보와 한 요청(`POST /v1/feedback-reports`의 multipart)으로 올라간다. R2에 두고, issue 본문에는 서명한 기한 있는 link(Worker가 내보냄)를 넣는다. GitHub에 파일을 쓰는 권한을 App에 주지 않는다. App의 권한은 저장소 하나의 Issues 쓰기뿐이다.
- **저장소.** 제보에는 또뚱이의 글이 들어가므로 issue 저장소는 private이어야 한다.
- **상태 보기.** 또뚱이는 "내가 보낸 제안"에서 보냄, 전달됨, 반영됨을 본다(제안). 반영됨은 issue가 닫혔는지를 목록을 열 때 읽어서 안다. webhook은 두지 않는다. journey의 답글을 보일지는 9장 결정 11.
- **한도.** 또뚱이에게 보이는 한도는 없다. 앞 판의 하루 20건은 없앴다. 서버 안전장치만 둔다: 한 사람이 하루에 100건을 넘기면 `FEEDBACK_COUNT_TOO_LARGE`(429, `Retry-After` 없음, retryable 아님)로 거절하고 outbox는 "반영하지 못한 기록"으로 옮긴다. 하루는 그 사람 프로필 시간대의 달력 하루이고 자정에 바뀐다(승인된 brief `.canon/changes/feedback-report/brief.md`. 시간대는 [0005](adr/0005-time-and-metrics.md)의 프로필 시간대). 그 하루는 서버가 `Clock`의 시각을 프로필 시간대의 날짜로 바꿔 정하고, 기기가 보낸 "오늘"을 쓰지 않는다. `FEEDBACK_UNAVAILABLE`(503)은 일시 장애에만 쓴다. code의 이름을 그렇게 고른 이유는 [0013](adr/0013-feedback-to-github.md) 결정 13에 있다.

### 4.10 백업과 내보내기

**이론.** Day One의 내보내기는 `{ version, entries[] }`에 미디어를 따로 두는 가장 단순한 선례지만 snapshot뿐이라 이력이 없다. 나봄로그는 옮김 chain이 내보내기에서 사라지면 안 된다(비공개 자료 `03-models-and-interop` 종합 18).

**전략.**

- 정본은 JSON 번들이다: journal 전체와 현재 snapshot. 다시 가져오면 같은 상태가 된다.
- event는 CloudEvents 1.0 JSON 형식으로 내보낸다. 독자 형식을 만들지 않는다. kernel의 Event와 이름이 같지 않은 곳은 표 하나로 옮기고, 내보냈다 가져오면 같은 Event가 된다(아래).
- iCalendar는 상호운용용 보기다. 표준에 없는 뜻(미룸)은 `X-NABOM-*` 속성으로 남긴다.
- 가져오기는 미리보기 뒤에 한다. 덮어쓰지 않는다. 가져온 것도 event다.

**세부.**

| 층 | 무엇 | 얼마나 |
|---|---|---|
| 플랫폼 | D1 Time Travel(DB 전체를 분 단위로 되돌림) | 7일(무료) `[확인: https://developers.cloudflare.com/d1/reference/time-travel/]` |
| 자체 백업 | 주 1회 Cron이 사람마다 journal을 R2 `backups/<owner>/<date>.json`에 쓴다 | 8주치 |
| 내보내기 | `POST /v1/exports`가 `pending`으로 답하고 Workflow가 번들을 R2에 만든다. 상태는 `GET /v1/exports/{id}`, 번들은 `GET /v1/exports/{id}/bundle`이다. 사진을 담은 zip은 기기에서 묶는다(Worker CPU를 쓰지 않는다). 가져오기는 `POST /v1/imports`(미리보기)와 `POST /v1/imports/{id}/apply`다 | 요청할 때 |

- 번들: `{ format: "nabom-log/export/1", exportedAt, zone, owner, events[](CloudEvents), snapshot{…}, photos[{ id, date, sha256, file }] }`.
- kernel Event → CloudEvents 1.0. 확장 attribute 이름은 소문자와 숫자만 쓴다(spec의 MUST) `[확인: https://github.com/cloudevents/spec/blob/v1.0.2/cloudevents/spec.md]`.

| kernel Event | CloudEvents attribute | type |
|---|---|---|
| — | `specversion` = `"1.0"` | String |
| `id` | `id` | String |
| `type`의 module | `source` = `/nabom-log/<module>` | URI-reference |
| `type` | `type`(그대로. `schedule/ItemMoved`) | String |
| `subject.kind`, `subject.id` | `subject` = `<kind>/<id>` | String |
| `subject.route` | event마다 싣지 않는다. 번들의 `owner` 하나다 | — |
| `recordedAt` | `time` | Timestamp |
| `data` | `data`, `datacontenttype` = `application/json` | — |
| `seq` | `nabomseq` | Integer |
| `occurredAt` | `nabomoccurredat`(`YYYY-MM-DD`) | String |
| `schemaVersion` | `nabomschemaversion` | Integer |
| `cause` | `nabomcause` | String |
| `actor` | `nabomactor` = `<kind>/<id>` | String |

- 가져올 때 route는 가져오는 사람이다. `nabomactor`가 번들의 `owner`를 가리키면 가져오는 사람으로 바꾼다. "kernel Event → CloudEvents → kernel Event가 같다"를 property test로 둔다.
- `.ics`: 계획 항목은 VTODO다. 반복은 `RRULE`(말일은 `BYMONTHDAY=-1`), 회차 override는 `RECURRENCE-ID`, chain은 `RELATED-TO;RELTYPE=NEXT`와 `FIRST`(RFC 9253), 옮김은 `X-NABOM-MOVED-TO`다. 함은 `STATUS:COMPLETED`, 안함은 `NEEDS-ACTION`이다. 안함을 `CANCELLED`로 쓰지 않는다. 언젠가 항목은 별도 파일로 낸다. 표준 도구가 날짜 없는 VTODO를 "매일 오늘에 걸리는 일"로 읽기 때문이다(RFC 5545 3.6.2).
- 가져오기: 번들을 올리면 서버가 미리보기를 주고(`committed: false`, `planDigest`), 그 digest로 다시 부르면 적용한다(atip 11.4–11.7의 파괴적 명령 규칙). 적용은 켠 plugin이 `Restorers` slot에 낸 `restore` command를 차례로 부르는 Workflow(`ApplyImport`)다. 각 호출의 idempotency key는 `<key>/<plugin>`이라 중간에 끊겨도 다시 하면 한 번만 들어간다.
- 미리보기와 결과는 개수로 말한다(승인된 brief `.canon/changes/backup-restore/brief.md`). 종류별로 더해질 개수와 날짜 범위, 같은 id라서 건너뛰는 `이미 있는 기록`의 수, `들어오지 않는 기록`의 이유별 수가 들어간다. 일정 제목과 일기 글은 싣지 않는다.
- 충돌하는 기록은 건너뛴다(`docs/design/decisions.md`의 "복원 충돌" 결정). 지금 기록과 충돌해 적용할 수 없는 event와 꺼진 plugin의 event는 `들어오지 않는 기록`으로 센다. 덮어쓰기와 합치기는 없다. 가져오기는 지금의 기록을 지우지 않고 더하기만 하며, 실시간 병합은 비목표다(2.4). 충돌 여부는 plugin의 `restore`가 정한다. event를 지금 상태에 얹었을 때 4.4의 불변식이 깨지면 그 event를 건너뛰고 이유의 code로 센다(제안).
- 번들의 `owner`가 가져오는 사람과 다르면 미리보기에 그 사실이 실리고 화면이 확인을 받은 뒤에만 적용한다. 적용하지 않은 미리보기는 7일 뒤 지운다. 한 사람의 가져오기는 한 번에 하나만 진행한다.
- 프로토타입의 백업 JSON을 읽는 가져오기는 증분 8에 넣지 않는다. 또뚱이의 프로토타입에 옮길 기록이 있다고 확인되면 한 번 쓰는 가져오기를 별도 change로 만든다(같은 문서의 "프로토타입 기록 이관" 결정).

### 4.11 프런트엔드

**이론.** 상태는 있어야 할 곳에 하나만 둔다. 같은 값이 두 곳에 있으면 어느 쪽이 맞는지 모른다. sprix가 이 원칙으로 상태마다 주인을 정했다(`pixel-forge/docs/research/effect-way/state-ownership.md`).

**전략.**

- 구조는 FSD다(app, pages, widgets, features, entities, shared). `ui/`는 그리기만 하고 조회와 command는 `model/` hook이 한다(`oqa/docs/agents/architecture-frontend.md`, `kino/docs/agents/architecture-frontend.md`).
- 상호작용 component는 `apps/web/src/shared/ui`에 소스로 둔다. 동작(포커스, 키보드, overlay 격리, 접근성)은 headless `react-aria-components`가 맡고, 모양은 stationery token(`apps/web/src/app/styles/tokens.css`)과 Tailwind가 맡는다(`docs/design/decisions.md`의 "컴포넌트의 바탕" 결정, `docs/design/system/components.md`). 화면 layer는 생 `<button>`, `<input>`과 `onClick`을 쓰지 않고 `shared/ui`의 component를 쓴다. `tools/arch-check`의 `interaction-via-shared-ui`가 이것을 검사한다(3.3).
- `@vivid/ui`는 쓰지 않는다. 사내 어드민용 design system이라 종이 다이어리 감성과 맞지 않고 비공개 git 의존이다(같은 결정에 적힌 journey의 2026-11-26 지시. 팀 관례 조사(비공개 자료)의 "나봄로그가 상속할 관례" 프런트 항목도 같은 이유로 재검토를 권했다). shadcn의 모양도 가져오지 않는다. 가져오는 것은 "component를 우리 소스로 둔다"는 방식뿐이다.
- 상태 library는 전역을 오염시키지 않는 범위에서 쓴다.

**세부.**

| 상태 | 주인 | 예 | 넣지 않는 것 |
|---|---|---|---|
| 위치 | TanStack Router(URL) | 보는 달, 열린 날짜, 탭, 열린 sheet | 초안, 설정 |
| 서버 상태 | TanStack Query | 월 보기, 언젠가 목록, 지표, 내 제안. 기기 DB의 `queryCache`에 영속. key는 `[operation, query, page]` | 아직 보내지 않은 쓰기 |
| 보내지 않은 쓰기 | outbox(`shared/outbox`. Dexie의 `outbox`, `rejected`, `photos`) | command 대기열, 반영하지 못한 기록, 올리지 못한 사진 | 조회 결과 |
| 기기의 보기 설정 | zustand(`shared/prefs` 한 폴더, 동기 setter, 버전 있는 persist key) | 설치 안내 닫음, 이번 주 추천 카드 닫음, 움직임 줄이기 | 전이가 있는 값, 서버가 아는 값 |
| 화면 안의 초안과 상호작용 | jotai(`<slice>/model`의 atom, 화면 `Provider` 범위) | 일기·한 줄 초안, 미룸 sheet에서 고르는 목적지, 스티커 붙는 움직임의 대기열 | 새로고침 뒤에도 남아야 하는 값 |
| 한 component의 순간 상태 | React `useState` | popover 열림 | 두 component가 나누는 값 |

- jotai는 journey 레포에 실제 쓰임이 없다(팀 관례 조사 7절. 비공개 자료). 그래서 역할을 좁게 잡았다: 화면이 닫히면 사라지는 값만. 증분 5 뒤에 쓰는 곳이 셋보다 적으면 뺀다.
- route는 파일 기반이다(`@tanstack/router-plugin`). search는 contract의 Schema로 검증하고, decode되지 않는 값은 버린다(oqa의 `web-urls.ts`).
- 움직임은 `motion/react`를 `shared/ui/motion`의 이름 있는 primitive로만 쓴다: 스티커 붙기, 화살표 그리기, sheet spring. `useReducedMotion`을 따른다. 움직임은 상태를 갖지 않고 입력을 막지 않는다.
- 문구는 메시지 카탈로그에만 있다. 카탈로그는 `apps/web/messages/ko/<group>.json`이고 한국어 하나다. 키는 평평한 snake_case다(`day_add`). Paraglide JS가 이것을 메시지 함수로 컴파일하고, 화면은 `shared/i18n`의 `m`으로 읽는다(`m.day_add()`). 승상이 문구를 나중에 바꾸기 쉽게 i18n 도구로 관리하라고 해서 정했다([0011](adr/0011-frontend-state.md) 결정 8, `docs/design/system/copy.md`). 컴파일한 폴더(`apps/web/src/shared/i18n/paraglide/`)는 생성물이라 커밋하지 않고, 컴파일러가 삼키는 오류는 `bun run i18n:check`가 막는다. UI는 스스로를 설명하지 않는다: 라벨만 두고, 문장은 상태나 실패에만 쓴다. 내부 상태 이름을 화면에 내지 않는다.
- 아직 보내지 않은 일정 쓰기는 읽은 결과 위에 덧그린다(`entities/plan-item/model/overlay.ts`). 덧그린 모습은 서버가 같은 쓰기로 만드는 모습과 같아야 한다. `apps/web/test/schedule-v3-rules.test.ts`가 쓰기를 mock 서버(도메인의 규칙 그대로)와 덧그림 양쪽에 하고 두 결과를 한 칸씩 견준다. 날짜 없는 할 일은 어느 날의 읽기에도, 어느 일정의 묶음에도 없으므로, 체크·딸리기·떼기·날짜에 놓기 쓰기는 누른 줄의 모습(`seen`)을 함께 들고 있고 덧그림만 그것을 읽는다(서버로는 가지 않는다). 딸린 할 일은 부모의 열쇠(사슬의 처음 일정, 반복은 `<반복>/<날>`)로 묻고 읽기 key에 서버가 쓰기에 돌려주는 범위 `schedule:children:<열쇠>`를 단다(`entities/plan-item/model/children.ts`). 날짜 없는 할 일을 체크해 오늘에 남긴 일은 하루 보기의 줄이지만 그날의 계획 숫자에는 들어가지 않고 보너스로만 센다.
- 첫 달(`docs/design/decisions.md`의 "첫 달의 동작" 결정, 승인된 brief `.canon/changes/onboarding-empty/brief.md`): 샘플 기록을 만들지 않는다. 새 계정에 서버가 넣는 것은 감정 목록 14종뿐이다(4.4). 처음 연 캘린더의 격자 아래에 `오늘 일정 추가`와 `기록 가져오기`를 라벨로만 두고 설명 문장은 쓰지 않는다. `기록 가져오기`가 가져오기(4.10)를 열기 때문에 이 화면은 증분 8에서 나온다(8장). "처음"은 일정, 루틴, 일기, 사진, 스티커가 하나도 없는 계정이라는 사실이다. 저장하는 상태가 아니고 onboarding을 마쳤다는 flag도 두지 않는다. 웹은 이미 있는 list operation을 `limit=1`로 읽어 판정한다(제안. 새 operation을 만들지 않는다).

### 4.12 관측, 비용, 개인 자료

**이론.** 혼자 운영하는 서비스에서 관측은 "무슨 일이 있었나"를 request id 하나로 따라갈 수 있으면 된다. 개인 자료를 수집하지 않는다는 원칙이 무엇을 남기지 않을지를 정한다.

**전략.**

- 로그는 Workers Logs에 요청마다 한 줄 JSON이다. 내용은 없다. Cloudflare가 자동으로 남기는 invocation log는 요청 URL을 담으므로 끈다(`observability.logs.invocation_logs: false`) `[확인: https://developers.cloudflare.com/workers/observability/logs/workers-logs/]`.
- trace는 끈다. 2026-12-01부터 로그와 trace가 수집 한도 하나를 나눠 쓰고 `[확인: https://developers.cloudflare.com/observability/pricing/]`, eevee의 Worker도 URL에 자격 증명이 섞인다는 이유로 껐다(`eevee/packages/deploy/workers/asc-review-webhook/wrangler.jsonc`).
- 무료 요금제로 시작하고 CPU를 잰다.

**세부.**

| | 남기는 것 | 남기지 않는 것 |
|---|---|---|
| 서버 로그 | request id, operation 이름, 사람의 해시(user id를 `LOG_HASH_KEY`로 HMAC한 앞 8자), failure code, journal `seq`, 걸린 시간, CPU 시간 | 제목, 일기, 한 줄, 감정, 사진 key, 이메일, cookie, token, 요청 URL(경로의 날짜와 id), `where`의 값 |
| 기기 | 최근 failure 5개의 code와 request id(제보 첨부용, 기기 안에만) | 화면 기록, 입력 내용 |
| 밖으로 | Google: 로그인. GitHub: 제보 | 분석, 오류 수집 SaaS |

무료 한도와 예상 사용량(2026-11-24).

| 자원 | 무료 한도 `[확인]` | 두 사람의 예상 | 여유 |
|---|---|---|---|
| Worker 요청 | 하루 100,000 | 하루 약 1,000 | 100배 |
| Worker CPU | 호출당 10 ms | 재지 않았다 | **위험**(9장 결정 4) |
| D1 쓰기 | 하루 100,000행. index도 행으로 센다 | command 400개 × 약 15행 = 6,000행 | 약 16배 |
| D1 호출당 query | 50 | command당 읽기 3 + batch 1회 = 4. `batch()`는 안의 문장 수와 무관하게 query 1개로 센다 | 12.5배 |
| D1 크기 | DB당 500 MB | 사람당 연 약 70 MB(index와 projection 포함 추정) × 2명 = 연 140 MB | 약 3.5년 |
| R2 | 10 GB-월 | 한 사람이 하루 3장이면 연 2.6 GB(4.8의 표) | 약 4년 |
| Workflows | 하루 3,000 step | 제보 1건에 4 step | 충분 |
| Workers Logs | 2026-11-30까지 하루 200,000건, 3일 보존. 2026-12-01부터 하루 0.5 GB 수집, 7일 보존(한도에 닿으면 그날의 수집이 멈춘다) | 하루 1,000건, 약 0.5 MB | 충분 |

출처: https://developers.cloudflare.com/workers/platform/pricing/ , https://developers.cloudflare.com/workers/platform/limits/ , https://developers.cloudflare.com/d1/platform/pricing/ , https://developers.cloudflare.com/d1/platform/limits/ , https://developers.cloudflare.com/r2/pricing/ , https://developers.cloudflare.com/workflows/reference/pricing/ , https://developers.cloudflare.com/workflows/reference/limits/ , https://developers.cloudflare.com/workers/observability/logs/workers-logs/ , https://developers.cloudflare.com/observability/pricing/

### 4.13 검사 장치

**이론.** journey가 든 실패 사례는 hexagonal을 파일 배치로만 하고 파일이 수천 줄이 된 것, oxfmt를 설정하지 않은 것이다(Main이 전달). 규칙은 검사가 있어야 규칙이고, 검사는 첫 커밋부터 켜야 끝에 기계적 분할이 몰리지 않는다.

**전략.** oqa의 검사 장치를 그대로 가져온다(지정). `bun run check` 한 명령이고 CI가 같은 명령을 돈다.

**세부.**

| 층 | 장치 | 잡는 것 | 출처 |
|---|---|---|---|
| type과 Effect 진단 | `@effect/tsgo` patch + tsconfig의 language service plugin | `floatingEffect`, 서비스 id 형식, domain·application의 전역 시계·난수·fetch·env | `oqa/tsconfig.json` |
| layer와 의존 방향 | dependency-cruiser | 3.3의 표 | `oqa/.dependency-cruiser.cjs` |
| Effect 일반 규칙 | `tools/arch-check`(팩 없이 직접 구현. 사설 registry에 GitHub Actions가 닿지 못해서다) | 600줄, cast, tagged error의 tag, entry 밖의 `Effect.run*`과 env, 이유 없는 catch, `Effect.promise`, `JSON.parse`, port method의 `Effect.fn`, 주변 시간, tsconfig의 language service gate | `pack-effect-ts`의 규칙 13개를 같은 뜻으로 옮겼다 |
| 이 레포의 규칙 | `tools/arch-check` | route가 URL 규칙을 따르는지(`docs/api/operations.json`), plugin이 자기 이름만 갖는지, 웹 `ui/` 400줄, 한국어 literal, 금지어 | `oqa/tools/arch-check/rules*.ts` |
| CLI 문법 | `pack-cli-design`, `atip check` | 동사 목록, option 이름, envelope, exit | `oqa/.agent-packs.yaml`, `oqa/docs/cli/atip.md` |
| lint와 format | `vp lint --deny-warnings`, `vp fmt --check`(oxlint, oxfmt) | `vite.config.ts` 한 파일의 `lint { typeAware, typeCheck }`, `fmt` | `oqa/vite.config.ts` |
| FSD | steiger | 웹의 layer와 slice | `oqa/docs/agents/architecture-frontend.md` |
| 검사의 검사 | `bun run check:seeded` | 위 검사마다 위반을 일부러 심어 실제로 실패하는지 | `oqa/tools/seeded-violations.ts` |
| 생성물 | `bun run gen:check` | OpenAPI, operation 목록, CLI 문서, auth schema가 생성기 출력과 같은지 | oqa의 후회 |

- dependency-cruiser는 18.8부터 TypeScript 7.1의 native compiler를 읽는다. journey의 말("deps-cruiser 최신은 ts 7.1 beta 까지 지원해")대로다(비공개 자료 `05-platform-and-sync` 7.2가 release note에서 확인). 그래서 TypeScript를 7.1.0-beta로 맞추고, oqa가 쓰던 우회(TypeScript 5.9를 depcruise에만 준다)는 가져오지 않는다. 분석한 파일이 0개면 실패로 보는 검사는 둔다.
- 팀의 `pack-effect-ts`는 쓰지 않는다. 로컬에서는 사설 registry에서 설치되지만 GitHub-hosted runner는 그 registry에 닿지 못해서, 같은 규칙을 `.dependency-cruiser.cjs`와 `tools/arch-check`가 가진다. 둘을 함께 두지 않는다(9장 결정 5의 답).
- test는 또뚱이가 알아챌 동작(canon scenario), 프로토타입에서 실제로 겪은 결함(`docs/reverse-spec/prototype-analysis.md` §6), port의 conformance suite에 쓴다. test 이름에 canon scenario id를 넣는다(`oqa/docs/agents/testing.md`).
- test는 `vp test`로 돈다(vite-plus가 pin한 vitest 5.1.1과 `@effect/vitest` 4.1.5. 제안). 팀 관례 조사(비공개 자료)에서 본 레포의 다수는 `bun test`인데 그 이유가 `bun:sqlite` adapter였다. 나봄로그에는 그 adapter가 없다.
- SQL adapter의 conformance suite는 workerd의 D1에서 돈다. test가 miniflare로 D1을 띄우고 같은 schema와 migration을 적용한다. production의 D1과 같은지는 같은 suite를 원격에 돌려서 본다(8장 증분 0). `@cloudflare/vitest-pool-workers`는 쓰지 않는다. 0.23.0의 peer가 `vitest ^4.1.0`이라 vitest 5와 맞지 않는다. use case의 test는 port의 fake(`<Port>Memory`)로 돈다.
- 버전은 루트 `package.json`의 `catalog` 한 곳에 고정한다. 2026-11-25의 npm 기준이다(비공개 자료 `05-platform-and-sync` 7.1). 전체 표는 [0001](adr/0001-layers-and-lint.md)에 있다.

| 무엇 | 고정 | 이유 |
|---|---|---|
| TypeScript | 7.1.0-beta | dependency-cruiser 18.8+, `@effect/tsgo` 0.73.4, vite-plus 1.8.0이 모두 이 버전을 지원한다. latest인 7.0.2에서는 dependency-cruiser가 native compiler를 쓰지 못한다 |
| effect와 `@effect/*` | 4.1.5 | 함께 올린다 |
| `@effect/tsgo` | 0.73.4 | TypeScript 7.1.0-beta와 Oxlint 1.94까지 지원한다 |
| vite-plus | 1.8.0 | oxlint 1.94.0, oxfmt 0.79.0, vitest 5.1.1을 pin한다. 이 셋을 따로 올리지 않는다 |
| dependency-cruiser | 18.9.0 | 위 |
| drizzle-orm, drizzle-kit | 1.0.0-rc.6 | latest인 0.45.4에는 Effect driver가 없다 |
| better-auth, `@better-auth/drizzle-adapter` | 1.7.28 | drizzle rc를 peer로 받는다 |
| `@cloudflare/vite-plugin`, wrangler, miniflare | 1.70.1, 4.164.0, 5.20261117.0-beta | 셋이 workerd 1.20261117.1 하나를 쓰는 조합이다. vite plugin 1.70.1이 wrangler 4.164.0과 miniflare 5.20261117.0-beta를 정확한 버전으로 의존한다 `[확인: 2026-11-25, npm registry의 manifest]`. wrangler의 latest(4.168.0)는 다른 miniflare를 묶어서 따르지 않는다. miniflare의 `latest` tag(4.x)는 지금의 wrangler가 쓰지 않는다. vite plugin의 2.0은 rc라 쓰지 않는다 |
| dexie | 4.4.7 | 4.6 |

- 로컬의 workerd는 하나다(제안). `vp dev`, `wrangler dev`, test가 같은 판에서 돈다. `bun run check`의 한 단계가 lockfile에서 `miniflare`와 `workerd`가 한 판씩인지 본다. vite plugin의 새 판이 더 새 wrangler를 묶으면 셋을 함께 올린다([0001](adr/0001-layers-and-lint.md) 결정 8).
- Worker의 `compatibility_date`는 2026-11-17로 둔다(제안). workerd 1.20261117.1의 날짜다. 조사의 실험에서 workerd 1.20260730.1은 2026-08-06까지 받고 더 뒤의 날짜를 거절했다(비공개 자료 `05-platform-and-sync` 7.1). 그래서 workerd의 날짜를 넘지 않게 둔다 `[INFERENCE: 이 판에서 돌려 보지 않았다]`. 위 묶음을 올릴 때 함께 올린다.

### 4.14 계산과 Rust

**이론.** journey의 말은 "computational, mathematical한 부분은 rust로"다(1장의 원문. 지정). journey의 도구에서 Rust는 이미 그 자리에 있다. atip은 Rust crate(`atip`, `atip-check`, `atip-probe`)와 TypeScript 지침이 함께 있고(`atip/Cargo.toml`, `atip/crates/`, `atip/approaches/{rust,typescript}.md`), canon과 forca가 Rust다. 나봄로그에서 물을 것은 계산이 무거운 부분이 있는가다.

**전략.** 지금은 없다고 판단한다(제안). v1의 계산은 `packages/domain`의 TypeScript 순수 함수다. 재지 않고 Rust를 들이지 않는다.

**세부.**

| 후보 | 크기 | 지금 | 이유 | Rust로 옮길 조건 |
|---|---|---|---|---|
| 반복 전개 | 한 달 보기에 반복 수십 개 × 31일. 규칙 종류는 `monthly` 하나 | TypeScript | 달력 계산 몇 백 번이다 `[INFERENCE]`. 웹도 같은 함수를 쓴다 | RRULE 전체(RFC 5545)를 지원해야 한다. 그때는 직접 쓰지 않고 검증된 구현을 싣는다 |
| 지표 | 한 달 수백 행, 한 해 수천 행 | TypeScript | 세기와 나누기다. offline의 웹에서도 돈다 | 증분 6에서 잰 계산 시간이 요청 CPU 한도(10 ms)의 반을 넘는다. 여러 해의 통계나 검색을 기기에서 한다 |
| projection 재생 | 한 사람 한 해 약 7만 event | TypeScript | 주 1회 Workflow가 나눠서 돈다. 시간은 계산보다 D1 읽기와 쓰기가 쓴다 `[INFERENCE]` | 한 step(무료 CPU 10 ms)에 접는 event 수가 적어 재생이 하루 3,000 step 안에 끝나지 않는다 |
| 사진 줄이기와 EXIF | 사진 한 장씩 | 기기의 `createImageBitmap`과 canvas(브라우저의 구현) | 서버 CPU를 쓰지 않는다(4.8) | 두 플랫폼 가운데 하나에서 방향이나 큰 사진을 다루지 못해 codec을 직접 실어야 한다. 그 전에 Cloudflare Images(4.8의 B안)와 견준다 |
| SHA-256, HMAC | — | WebCrypto | 이미 runtime의 구현이다 | — |
| CLI 문법 검사 | — | Rust(`atip check`) | journey의 Rust 도구를 CI에서 부른다 | — |

- 옮길 때의 모양: Rust를 WebAssembly로 빌드해 Worker와 웹이 같은 module을 싣는다. Workers는 Wasm을 실행한다. thread는 없고 Wasm을 실으면 Worker가 커진다 `[확인: https://developers.cloudflare.com/workers/runtime-apis/webassembly/]`.
- 치르는 것: 두 번째 toolchain, Worker와 웹 shell의 크기, 경계에서 값을 옮기는 비용. 그래서 재서 조건에 닿은 함수 하나만 옮긴다.
- 옮길 수 있게 지금 지키는 것: domain의 계산 함수는 Effect도 service도 쓰지 않고 평범한 값을 받아 평범한 값을 낸다(3.3의 domain 규칙). 함수마다 property test가 있다. 옮긴 뒤에는 같은 test를 Rust 구현에 돌린다. 한 함수에 구현 둘을 함께 두지 않는다.
- 재는 곳: 증분 0(Effect와 envelope의 CPU), 증분 6(지표), 증분 8(재생).

## 5. 선례와 표준

### 5.1 내부 선례: 무엇을 어떻게 상속하나

| 관례 | 상속하는 모양 | 출처 파일 | 나봄로그에서 달라지는 점 |
|---|---|---|---|
| 계약 정의 위치 | 동작을 한 번 선언하고 표면은 그 fold | `kino/packages/contract/src/operations/{spec,catalog,table}.ts`, `apps/kino/src/{operations,http,mcp,app-layer}.ts`, `forca/crates/forca-cli/src/{cli,schema,mcp,docargs}.rs`, `atip/approaches/typescript.md` 3장 | 선언의 자리가 effectrum식 port의 spec이다. kino의 콜론 경로(`POST …:query`), operation마다의 MCP tool, stdio MCP는 따르지 않는다([0003](adr/0003-one-declaration-three-surfaces.md)) |
| URL과 method | `/v1/{collection}`, 다섯 표준 연산, slash 뒤의 동사, 읽기는 `GET`·`QUERY` | 팀 URL 규칙 `…/agent-memory/2026-11-19-url-design/05-rules.md` | 같다 |
| 읽기 query | MongoDB 규격의 `where`, collection별 registry, server와 client가 같은 parser | `oqa/packages/contract/src/{query,query-collections}.ts`, `kino/packages/contract/src/query.ts` | HTTP에서는 QUERY의 body다. oqa의 GET + 문자열 filter와 kino의 `POST …:query`는 팀 규칙 이전의 것이다 |
| envelope | `{ ok, data, meta }`, 없는 값은 생략, code는 `<SUBJECT>_<CONDITION>` | `atip/spec/atip-1.md` 6–7장, `atip/schema/{envelope,error}.schema.json`, `agent-memory/README.md`의 API 절, `agent-memory/src/http/errors.ts` | CLI는 atip 그대로, HTTP는 agent-memory의 모양 |
| atip library | `@journeykit/atip`를 npm에서 정확한 버전으로. 복사본을 두지 않는다 | `oqa/docs/cli/atip.md`, `oqa/.dependency-cruiser.cjs`의 `atip-validate-in-tests-only` | 같다 |
| package 경계 | layer package와 composition root | `oqa/docs/agents/architecture-backend.md` 1절, `oqa/.agent-packs.yaml`의 `layers` | `telemetry` 대신 `kernel`. composition root가 Worker entry |
| kernel과 plugin | kernel 계약, port 선언, module 종류, app 정의, profile | `effectrum/docs/design/{kernel,module,composition,scale,vocabulary}.md` | library가 없어 모양만 따른다. plugin을 setup에서 고르는 방식은 better-auth를 따른다(4.1) |
| Effect 결정 | `Schema.TaggedError`, port는 application이 모양만 선언, layer 이름 `<Port><Impl>`, `Effect.fn`, `Clock`, 이유 주석 없는 catch 금지 | `oqa/docs/agents/architecture-backend.md` 2절 | 같다 |
| domain은 값으로 거절 | domain은 `Effect`를 돌려주지 않고 `Result`를 쓴다 | 같은 문서 2절 "Domain and Effect" | 같다 |
| 종류 registry | 작은 interface, 종류마다 파일, registry, 조립자 | `kino/AGENTS.md` 2절, `kino/docs/agents/architecture-backend.md` 3절 | 반복 규칙 종류, 내보내기 형식에 쓴다 |
| 쓰기의 idempotency | 같은 key와 입력은 저장된 결과, 다른 입력은 거절 | `kino/docs/agents/architecture-backend.md` 5절, `effectrum/docs/design/kernel.md`의 Call | key의 이름이 표면의 관례를 따른다 |
| append-only 기록 | 쓰기는 journal 항목, 읽는 표는 fold, 쓰기 때 fold = 전체 재생 | `agent-memory/src/domain/{journal,projection}.ts` | hash chain과 번호 체계는 가져오지 않는다 |
| outbox | 먼저 durable하게 쓰고, 순서대로 보내고, 거절은 옆에 둔다 | `oqa/packages/application/src/ports/state-client.ts` | 파일이 아니라 Dexie로 여는 IndexedDB |
| drizzle | adapter 안에만, 표 정의는 domain Schema와 별개, `generate`만 | `kino/docs/agents/architecture-backend.md` 6절, `kino/packages/adapters/{drizzle.config.ts,src/sqlite/database.ts}` | driver가 D1 |
| better-auth | `betterAuth` + `drizzleAdapter` + `bearer` | `bard/apps/gateway/src/auth.ts` | Postgres가 아니라 D1, Workers 위 |
| GitHub issue | port와 HTTP adapter, token이나 App | `oqa/packages/application/src/ports/github.ts`, `oqa/packages/adapters/src/github-http/` | WebCrypto, Worker secret |
| lint, format, 줄 수 | 4.13 | 4.13의 출처 | 기준선 없이 시작 |
| 웹 구조 | FSD + steiger, `ui/`는 그리기만 | `oqa/docs/agents/architecture-frontend.md` | `@vivid/ui`를 쓰지 않는다 |
| zustand | 기기의 보기 설정에만, 한 폴더, 안쪽 layer는 import 금지 | `pixel-forge/docs/research/effect-way/state-ownership.md`, `pixel-forge/vite.config.ts` | 같다 |
| Cloudflare 배포 | Workers 정적 에셋 + SPA fallback, secret은 Worker에만, 고정 버전 `wrangler deploy` | `eevee/apps/<admin 앱>/wrangler.jsonc`, `eevee/packages/deploy/workers/asc-review-webhook/wrangler.jsonc` | D1, R2 binding, Workflows는 내부 선례가 없다. D1의 동작은 비공개 자료 `05-platform-and-sync` 1.1의 로컬 workerd 실험이 근거다 |
| canon | brief, 승인, scenario, 구현, evidence, 다른 세션의 리뷰 | `nabom-log/AGENTS.md`, `nabom-log/canon.yaml`, `nabom-log/.canon/policy.yaml` | subject가 module 경계다 |

팀 관례 조사(비공개 자료)는 better-auth를 "못 찾음"이라 적었다. bard가 그 조사의 대상 밖이었기 때문이다.

### 5.2 외부 선례

| 선례 | 버전·상태(2026-11-24. `[확인]`이 없는 것은 2026-11-25의 조사) | 푼 문제와 핵심 | 가져오는 것 | 버리는 것 |
|---|---|---|---|---|
| Cloudflare D1 | — | Workers에 붙는 SQLite. batch가 트랜잭션, Time Travel `[확인]` | 기록원본 | 읽기 복제 |
| Durable Objects + SQLite | — | 사람·문서 단위의 단일 thread 객체에 SQLite. 객체당 10 GB, 30일 복구, 무료 요금제에서도 가능. 공식 문서가 "per-user SQL state"를 용도로 든다 `[확인]` | 허용된 선택지다. 옮길 조건과 adapter 자리를 적었다 | v1 사용 |
| Replicache | 15.3.0, 유지보수 모드 `[확인]` | mutation을 쌓아 push, 서버가 다시 실행, pull은 patch, poke는 힌트 | 의도 단위 command, 서버 권위, 순서 보장 | client의 rebase 엔진, library |
| Zero | 1.12.0, 2026-03 GA `[확인]` | query 단위 동기화 | 없음 | 전체. zero-cache와 Postgres가 필요하다 `[확인]` |
| Linear sync engine | — | 로컬 DB + 트랜잭션 큐 + 서버가 순번을 매긴 delta. 28일 넘은 로컬 data는 초기화한다 | 서버가 매기는 단조 순번(`seq`), 낙관적 적용, 오래된 캐시를 버리는 규칙 | 모델 전체의 로컬 복제, 쓰기 오류에 DB를 지우는 반응 |
| PartyServer | 0.5.10 `[확인]` | Durable Object에 room, WebSocket hibernation | 없음. DO로 옮길 때의 후보 | v1 사용 |
| LiveStore | 0.5.1 `[확인: 문서 색인]` | event sourcing + SQLite + Cloudflare 동기화. Effect 4 | event가 동기화 단위라는 구도 | 채택. 정본이 기기 쪽이다 |
| TanStack Query | 5.108.4 `[확인]` | paused mutation 저장과 재개, network mode | 조회 캐시 영속 | 쓰기 대기열로 쓰는 것 |
| TanStack DB | 1.0.0-rc.1.5 | 정규화 collection + live query | 없음 | v1 채택 |
| Effect `effect/eventlog` | effect 4.1.5에서도 `@stability unstable` | journal, IndexedDB 구현, 원격 동기화 | 모양이 같다는 확인 | 의존. 불안정 API를 기록원본에 쓰지 않는다 |
| better-auth | 1.7.28 | 인증을 package로, 조립은 앱 코드에서 | 4.7 | — |
| drizzle | 1.0.0-rc.6(latest tag는 0.45.4) `[확인]` | Effect driver(`effect-d1`, `effect-sqlite-do`) | 4.5 | `push` |
| `@effect/sql-d1` | 4.1.5 | `D1Client.batch`: 원자적 D1 batch | `commit`(4.5) | SqlClient의 transaction(D1에서 지원하지 않는다) |
| effect-local | npm에 없음. pre-v1, peer `effect ~4.0.0` | 서버가 순서를 정하는 mutation log를 Effect로 | receipt의 보존과 만료, 실패 분류를 한 곳에서, 거절된 command는 순서를 쓰지 않는다 | 의존. 서버가 SQL 트랜잭션에 기대어 D1에서 돌지 못한다 |
| Dexie | 4.4.7 | IndexedDB를 transaction과 schema 버전으로 | outbox와 캐시의 저장소 | Dexie Cloud |
| effect-cf | 0.59.0. 한 사람, minor마다 API가 바뀐다 | Cloudflare binding을 Effect로 감싼다 | Worker에서 `McpServer`를 내는 안내와 outbox 예제를 읽는다 | 의존 |
| Neon + Hyperdrive | — | Workers에서 Postgres를 쓴다 | B안과 전환 조건(4.5) | 지금 채택 |
| Cloudflare Containers | Workers Paid 전용 | Worker가 제어하는 Linux container. cold start 1–3초 | B안과 전환 조건([0016](adr/0016-runtime-and-alternatives.md)) | 지금 채택 |
| Vercel Hobby | 비상업 조건 | CPU를 호출당이 아니라 월 4 CPU-hour로 센다 | B안과 전환 조건(같은 ADR) | 지금 채택 |
| iCalendar, JSCalendar | RFC 5545, 7529, 8984, 9253 | 회차 키 = 원래 날짜, override, 말일, FIRST/NEXT | 모델의 모양과 내보내기 어휘 | RRULE 전체, 참가자 |
| Day One JSON | — | 번들 모양 | version, uuid, 미디어 분리 | 기기·날씨·위치 메타 |

출처 URL(2026-11-24에 읽었다).

- D1: https://developers.cloudflare.com/d1/platform/limits/ , https://developers.cloudflare.com/d1/worker-api/d1-database/ , https://developers.cloudflare.com/d1/reference/time-travel/
- Durable Objects: https://developers.cloudflare.com/durable-objects/platform/pricing/ , https://developers.cloudflare.com/durable-objects/platform/limits/ , https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/ , https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/ , https://developers.cloudflare.com/workers/platform/storage-options/
- Replicache: https://replicache.dev/ , https://doc.replicache.dev/concepts/how-it-works
- Zero: https://zero.rocicorp.dev/docs/status , https://zero.rocicorp.dev/docs/deployment
- Linear: https://linear.app/now/scaling-the-linear-sync-engine (영상 링크만 있는 글이다). 팀의 분석은 비공개 study `33-sync-engine-crdt-ot`이고 비공개 자료 `05-platform-and-sync` 5절이 항목마다 맞춰 봤다
- 2026-11-25의 조사: 비공개 자료 `04-effect-ecosystem`(Effect 생태계, effect-local, effect-cf), `05-platform-and-sync`(D1 실험, Neon, Containers, Vercel, Images, PWA 두 플랫폼, QUERY, 버전). 위 표에서 `[확인]`이 없는 버전과 사실은 그 두 문서가 확인한 것이고 출처 URL은 그 문서의 끝에 있다
- PartyServer: https://github.com/cloudflare/partykit
- LiveStore: https://docs.livestore.dev/llms.txt
- TanStack: https://tanstack.com/query/latest/docs/framework/react/guides/mutations , https://tanstack.com/query/latest/docs/framework/react/guides/network-mode , https://tanstack.com/db/latest/docs/overview
- better-auth: https://www.better-auth.com/docs/guides/cloudflare , https://www.better-auth.com/docs/adapters/drizzle , https://www.better-auth.com/docs/authentication/google
- drizzle: https://orm.drizzle.team/docs/connect-cloudflare-d1 , https://orm.drizzle.team/docs/connect-cloudflare-do (driver의 존재는 package의 exports로 확인했고 이 두 page는 정독하지 않았다)
- Fowler의 event sourcing과 bitemporal history, Azure의 event sourcing pattern, RFC들, Day One: 비공개 자료 `03-models-and-interop`이 절 번호까지 인용했다. 이 세션에서 다시 읽지 않았다.

### 5.3 표준

| 경계 | 표준(현재 버전) | 결정 | 제3자가 치르는 비용 |
|---|---|---|---|
| CLI | atip/1 1.6 (spec 1.6.1) | 정본. level L1, 나중에 L2. CI에서 `atip check` | atip을 아는 호출자는 source 없이 쓴다 |
| HTTP 응답 | atip envelope의 HTTP 모양 | 정본 | forca가 읽는 모양과 같다 |
| idempotency | `Idempotency-Key` header (draft-ietf-httpapi-idempotency-key-header-09) | 지원 | 표준 header |
| HTTP의 읽기 | HTTP QUERY, RFC 10008(2026-06, Standards Track) `[확인: https://www.rfc-editor.org/rfc/rfc10008.txt]` | 정본. 조건이 있는 읽기는 QUERY다 | 표준 method다. QUERY를 모르는 proxy를 사이에 넣으면 막힌다 |
| 읽기의 조건 | MongoDB 규격의 `where`(팀 지침) | 정본. 연산자의 부분집합만 받는다 | Mongo의 query 문법을 아는 사람과 도구가 읽는다 |
| URL | 팀 URL 규칙(Google AIP-122·130–136에서 온 것) | 정본 | collection의 이름으로 다섯 연산을 안다 |
| API 기술 | OpenAPI 3.1, JSON Schema 2020-12 | Effect `HttpApi`가 생성한다. QUERY는 3.1에서 `x-oai-additionalOperations` 아래에 나온다. 3.2의 `query` 키로 옮길지는 증분 0에서 정한다 | 표준 client 생성기. QUERY를 모르는 생성기는 읽기를 놓친다 |
| agent 도구 | MCP 2026-07-28, Streamable HTTP | `/mcp`로 제공. Effect 4.1.5의 `McpServer.layerHttpRequestScoped` | MCP client면 붙는다. 인증은 OAuth 2.1 resource server를 요구한다(9장 결정 10) |
| event | CloudEvents 1.0 (읽은 것은 1.0.2. spec 저장소는 1.0.3-wip) | 내보내기 번들의 event 형식. 대응표는 4.10 | 표준 도구가 읽는다. `nabom*` 확장 attribute는 나봄로그만 안다 |
| 로그인 | OAuth 2.0, OpenID Connect | better-auth | — |
| 일정 교환 | iCalendar RFC 5545 + RFC 9253 + RFC 7529 | 가장자리 adapter로 내보내기만 | 표준 캘린더가 읽는다. 미룸의 뜻은 `X-NABOM-*`를 아는 도구만 |
| 사진 저장 | S3 API | 쓰지 않는다. R2 binding만 | — |
| 관측 | OpenTelemetry | span 이름만 붙이고 내보내기는 끈다 | 켜면 표준 backend로 간다 |

### 5.4 가져오지 않는 것

| 무엇 | 어디의 것 | 이유 |
|---|---|---|
| hash chain, 번호 체계, 분류와 심사 | agent-memory | 변조 증명과 사서 업무는 개인 기록에 필요 없다 |
| 224개 dependency-cruiser 규칙 | kino | 영역이 커진 결과다. oqa 규모에서 시작한다 |
| telemetry package, ClickHouse, 파일 서버, Postgres | oqa | 해당 없음 |
| XState actor, `@effect/atom-react` | sprix | 편집기 수명주기가 없다 `[INFERENCE]` |
| `@vivid/ui` | kino, oqa | 4.11 |
| Saga, bridge module, composite, registry, tracer | effectrum | v1에 module 둘을 함께 바꾸는 쓰기가 없고, module이 일곱 개다 |
| 사람 전용 command와 위임 기록 | kino | 감독과 agent 승인 흐름이 없다 |
| 연체, 감점, 연속 기록, 자동 이월, 행동 추천 | 다른 제품들 | 비공개 자료 `00-synthesis` 4절 |
| 콜론 경로(`POST …:query`), operation마다의 MCP tool, stdio MCP | kino | 이전 방식이다(journey). Worker에는 오래 사는 process가 없다 |
| Cloudflare용 Effect library(effect-cf 등) | awesome-effect 목록 | core의 `@effect/sql-d1`, `HttpRouter.toWebHandler`, `McpServer`로 된다. 0.x이고 자주 바뀐다(비공개 자료 `04-effect-ecosystem` 4장) |
| better-auth-effect | 같은 목록 | D1에는 pool도 트랜잭션도 없어 이점이 없다(같은 문서 6장) |
| effect-local의 기기 쪽 SQLite 복제본, Cluster 서버 | effect-local | 기기가 정본의 복제본을 가지면 정본이 둘로 보인다. 서버가 D1에서 돌지 못한다 |

## 6. 버린 옵션

버린 것을 한곳에 모았다. 각 ADR에도 같은 표가 있다.

| 옵션 | 지금 | 이유와 그것이 기대는 근거 | 다시 볼 조건 |
|---|---|---|---|
| 사용자당 Durable Object + SQLite가 기록원본 | 지금은 안 씀(허용된 선택지) | 저장소가 둘이 된다(better-auth는 D1이 필요하다. better-auth 문서). migration이 객체마다 돈다. journey가 한 사람의 data를 한 곳에서 SQL로 볼 수 없다. 단일 작성자에서는 D1의 유일 제약 재시도로 직렬화가 된다(로컬 실험으로 확인) | 두 기기의 동시 쓰기 재시도가 하루 10회를 넘는다. 기기 사이 실시간 반영이 요구된다(그때는 저장이 아니라 hint 채널이 먼저다). DB 하나의 크기 한도에 닿는다. 사람별 격리나 삭제가 요구된다 |
| Neon(Postgres) + Hyperdrive | 지금은 안 씀(B안) | journey의 조건은 "db 가 확실하지 않으면"이다. D1의 불확실은 실험으로 풀렸다. 옮기면 schema 파일과 adapter를 다시 쓰고 운영이 두 곳이 된다 | 4.5의 전환 조건 |
| Supabase | 안 씀 | journey: "supabase 는 싫더라. 그냥 pg 가 아니여서." | — |
| Cloudflare Containers, Vercel Hobby | 지금은 안 씀(B안) | Workers 하나로 된다. Containers는 Workers Paid 전용이고, Vercel은 저장과 실행 엔진을 함께 바꾼다 | [0016](adr/0016-runtime-and-alternatives.md)의 전환 조건 |
| 읽기를 `GET`의 URL query나 `POST …:query`로 | 안 씀 | journey: 읽기는 QUERY method, 콜론을 쓰지 않는다 | 한 경로에서 QUERY가 막힌다. 그 경로에만 GET을 더한다 |
| 사진 장수의 한도 | 안 씀 | journey: 당장은 제한하지 않는다. 비용이 한도를 요구하지도 않는다(4.8의 표) | — |
| Background Sync(Android에서만) | 안 씀 | iOS에 없다. 한쪽에서만 쓰면 outbox를 비우는 길이 둘이 된다 | 두 플랫폼이 모두 지원한다 |
| IndexedDB를 직접 쓰거나 Effect의 `IndexedDb*`로 | 안 씀 | journey가 Dexie를 허용했다. `IndexedDb*`는 unstable이다 | `IndexedDb*`가 stable이 된다 |
| 시험용 bun:sqlite driver, `@cloudflare/vitest-pool-workers`, miniflare의 `latest` tag(4.x) | 안 씀 | test의 D1은 개발 서버와 같은 workerd에서 돈다. pool은 vitest 5를 받지 못한다. miniflare 4는 지금의 wrangler가 쓰지 않는 판이다 | pool이 vitest 5를 받고 같은 workerd를 쓴다 |
| 로컬 우선 동기화 엔진(Zero, Replicache, LiveStore, CRDT) | 안 씀 | Zero는 Postgres와 container가 필요하다(Zero 문서). Replicache는 유지보수 모드다(Replicache 홈). LiveStore는 0.x이고 정본이 기기다. 셋 다 "신뢰가 필요한 쓰기는 서버 use case"와 맞지 않는다(oqa의 후회) | 두 사람 이상이 같은 기록을 함께 고친다 |
| 상태 표 + 변경 이력 표 | 안 씀 | 이력이 부산물이면 빠뜨려도 모른다. 내보내기에 chain을 담으려면 결국 event가 필요하다 `[INFERENCE]` | "모든 변경은 기록"이 철회된다 |
| module마다 package | 지금은 안 씀 | oqa의 lint(pack의 `layers`, dependency-cruiser)가 layer package를 전제한다. effectrum도 package를 배포 형태로만 본다 | effectrum이 library와 lint를 낸다 |
| effectrum의 module별 outbox 표 | 지금은 안 씀 | 내보내기와 동기화가 한 사람의 변경을 한 순서로 읽는다. DB가 하나다 | module이 자기 DB를 갖는다 |
| effectrum 초안의 소문자 failure code | 안 씀 | atip 1.6이 더 나중이고 journey의 계약이다(팀 관례 조사(비공개 자료)의 "충돌·불일치" 표에서 에러 코드 형식 행) | effectrum이 atip을 따르지 않기로 정한다 |
| Saga | 지금은 안 씀 | module 둘을 함께 바꾸는 쓰기가 없다. effectrum의 saga는 모델만 있다 | 보상이 필요한 module 간 쓰기가 생긴다 |
| operation마다 MCP tool 하나(kino) | 안 씀 | operation 약 60개가 tool 60개가 된다. forca가 영역마다 하나로 한다. 팀 규칙에서는 아직 수정안이다(9장 결정 19) | 수정안이 기각된다. agent가 `{ op, args }`에서 자주 틀린다는 측정이 나온다 |
| Cloudflare Queues | 안 씀 | 무료 요금제의 message 보존이 24시간이다 `[확인: https://developers.cloudflare.com/queues/platform/pricing/]`. 재시도와 여러 step은 Workflows가 한다. 같은 일을 하는 port는 하나다 | 초당 여러 건의 fan-out이 생긴다 |
| Cloudflare Access로 로그인 | 안 씀 | journey가 better-auth를 지정했다. 로그인 화면과 초대 관리를 우리가 통제하지 못한다 | — |
| OAuth 직접 구현 | 안 씀 | 이미 있는 것을 다시 만들지 않는다. better-auth가 session, cookie, callback을 갖는다 | better-auth가 Workers에서 CPU 한도를 넘는다 |
| Cloudflare Images 변환 | 지금은 안 씀(B안) | 쓰기 경로에 넣으면 원본이 서버를 지난다. 무료는 월 5,000 unique 변환이고 사진 수에 한도가 없으면 넘는다 `[확인: https://developers.cloudflare.com/images/pricing/]` | 기기 압축이 한 플랫폼에서 서지 않는다(4.8). 여러 크기나 형식이 필요해지면 읽는 쪽에서 쓴다 |
| R2 presigned URL | 안 씀 | R2 binding이 만들지 못하고 S3 자격 증명이 필요하다(R2 문서). 사진은 1.5 MB 이하라 Worker를 거쳐도 된다 | 수십 MB 파일을 올린다 |
| GitHub fine-grained personal access token | 안 씀 | journey 개인에 묶이고 만료마다 바꿔야 한다. GitHub 문서가 오래 가는 연동에는 App을 권한다. 둘을 함께 받는 fallback은 두지 않는다 | App 설치가 저장소 정책에 막힌다 |
| GitHub webhook으로 상태 받기 | 지금은 안 씀 | endpoint와 secret이 하나씩 는다. 목록을 열 때 읽으면 된다 | 제보 상태를 즉시 알려야 한다 |
| TanStack Query의 mutation 저장을 쓰기 대기열로 | 안 씀 | 저장이 persister의 주기에 달려 "쓰고 나서 받았다"를 지키기 어렵다 `[기억]` | — |
| `@vivid/ui` | 안 씀 | 비공개 git 의존, workbench용(팀 관례 조사(비공개 자료)의 프런트 상속 항목) | 종이 감성의 theme이 vivid-ui에 생긴다 |
| trace 내보내기 | 안 씀 | 2026-12-01부터 로그와 수집 한도를 나눠 쓴다. URL에 자격 증명이 섞일 수 있다 | 로그만으로 원인을 못 찾는 장애가 난다 |
| 제3자 plugin, 런타임 plugin 로딩과 격리 | 안 씀 | journey의 말은 "자체 플러그인들을 골라서 셋업"이다. 고르는 일은 build 때 끝나고 배포가 하나다 | 남이 만든 plugin을 실어야 한다 |
| optional service 조회로 꺼진 plugin을 견디기 | 안 씀 | effectrum이 module 코드에서 금한다(`effectrum/docs/design/module.md`). "없을 때"의 가지가 코드 곳곳에 생긴다. slot으로 한다 | — |
| 고르지 않은 전략 후보를 함께 싣고 runtime에 고르기 | 안 씀 | 이중 경로다. setup에서 하나를 고른다 | — |
| plugin이 다른 plugin의 event를 구독 | 지금은 안 씀 | v1에 그런 반응이 없다. 읽는 쪽은 slot과 `JournalReader`로 충분하다 | 한 plugin의 event에 다른 plugin이 써야 한다(예: 알림) |
| 계산을 Rust(WebAssembly)로 | 지금은 안 씀 | 무거운 계산이 없다(4.14의 표). toolchain과 bundle이 는다 | 4.14의 조건 |

## 7. 품질

### 7.1 실패와 복구

| 실패 | 알아채는 법 | 가두기 | 복구 |
|---|---|---|---|
| offline, 요청이나 응답을 잃음 | fetch 실패 | command는 outbox에 남는다 | 같은 idempotency key로 다시 보낸다. 서버가 한 번만 적용한다 |
| 두 기기가 동시에 씀 | `(owner, seq)` 유일 제약으로 batch가 되돌아감 | 그 command | wrapper가 idempotency 기록부터 다시 읽고 다시 판단한다(3회). 그래도 안 되면 `STORE_UNAVAILABLE` |
| 같은 idempotency key의 요청이 동시에 옴 | idempotency 기록의 유일 제약으로 뒤의 batch가 되돌아감 | 그 command | wrapper가 idempotency 기록을 다시 읽어 먼저 commit한 결과로 답한다. 한 번만 적용된다 |
| 다른 기기가 먼저 지운 항목에 command | domain의 거절 | 그 command | "반영하지 못한 기록"으로 옮기고 조회를 다시 읽는다 |
| D1 불가용 | driver 오류 | 503 + `Retry-After` | outbox가 나중에 다시 보낸다. 읽기는 캐시 |
| projection이 journal과 어긋남 | 주 1회 재생 비교 | 읽기만 틀린다 | `RebuildProjections` |
| 잘못된 배포 | failure code 비율, 제보 | Worker 버전 | 버전을 되돌린다. migration이 더하기뿐이라 옛 코드가 돈다 |
| 대량 손상 | 재생 비교, 제보 | — | projection이면 다시 만들고, journal이면 Time Travel과 주간 백업 |
| R2 업로드 중단 | SHA-256 불일치 | `uploads` 행 | 같은 `photoId`로 다시 올린다 |
| GitHub 불가용, rate limit | adapter의 typed failure | 제보 행은 D1에 있다 | Workflow 재시도, Cron이 다시 시작 |
| OS가 저장소를 비움(iOS, Android) | 앱이 열릴 때 캐시가 비어 있음 | 잃는 것은 캐시와 보내지 않은 command | 서버에서 다시 받는다. 올리지 못한 수를 늘 보인다 |
| 기기에 쓰지 못함(저장 공간 부족 등) | `outbox`의 `put` 오류 | 그 command | 그 자리에서 "기록하지 못했어요"를 보인다. DB를 지우지 않는다 |
| QUERY가 중간에서 막힘 | 읽기가 400, 405, 501로 온다 | 그 읽기 | 증분 0의 smoke가 먼저 잡는다. 막히는 경로에만 GET을 더한다 |
| session 만료, 초대 취소 | 401, 403 | outbox를 멈춘다(버리지 않는다) | 다시 로그인하면 이어서 보낸다 |
| CPU 10 ms 초과 | 로그의 CPU 시간 | 그 요청 | 유료 요금제(9장 결정 4) |

시간 제한: 웹의 요청 10초, GitHub 호출 10초, R2 쓰기 30초. 재시도는 1초부터 두 배씩 최대 5분, jitter를 넣는다.

### 7.2 늘리기

**예: "매주 반복"을 더한다.** (1) `.canon/changes/weekly-repeat/brief.md`를 승인받는다. (2) `packages/domain/src/schedule/recurrence/kinds/weekly.ts`가 규칙 종류 interface를 구현하고 registry에 한 줄을 더한다. 규칙의 합집합에 `{ freq: "weekly", byDay }`를 더하면 registry에 항목이 없어 compile되지 않는다. (3) `data-ics` adapter의 규칙 → `RRULE` 표에 한 줄. (4) 웹의 반복 추가 화면에 선택지 하나. kernel, event envelope, 다른 module, 표 schema는 바뀌지 않는다(규칙은 event의 payload와 `series.rule` JSON 열에 있다).

**예: 제3자가 붙는다.** MCP client는 `/mcp`의 `schedule` tool에 `{ op: "plan-items.create", args }`를 보낸다. HTTP client는 collection의 이름만 알면 `GET /v1/plan-items`와 `QUERY /v1/plan-items`를 부른다. 캘린더 앱은 내보낸 `.ics`를 가져온다. 다른 구현은 `/v1/operations`에서 operation 목록과 Schema를 읽어 자기 표면을 만든다. 넷 다 내부를 읽지 않는다.

### 7.3 바꾸기

| 결정 | 되돌리기 | 왜 |
|---|---|---|
| event의 종류와 payload의 뜻 | 어렵다 | journal은 영구다 |
| kernel 계약, port 선언의 모양, plugin 계약의 칸 | 어렵다 | 모든 plugin이 기댄다 |
| operation과 collection의 이름, 입력 | 중간 | 새 이름으로 바꾸고 옛 client는 거절한다. 그래서 collection의 이름은 증분 1 전에 journey가 본다(9장 결정 21) |
| D1인가 Durable Object인가 | 쉽다 | 같은 port의 다른 adapter. journal을 옮기고 projection을 다시 만든다 |
| D1인가 Neon인가 | 중간 | schema 파일과 SQL adapter를 다시 쓰고 journal을 옮긴다. domain과 application은 그대로다 |
| Workers인가 다른 런타임인가 | 어렵다 | 저장, 실행 엔진, 배포가 함께 바뀐다([0016](adr/0016-runtime-and-alternatives.md)) |
| better-auth | 중간 | port 뒤에 있지만 사용자 표를 옮겨야 한다 |
| projection schema | 쉽다 | 버리고 다시 만든다 |
| 프런트의 상태 library | 쉽다 | 경계가 폴더다 |

### 7.4 떼어 놓기

- 공유 상태는 D1 하나다. better-auth의 표(`auth_*`)와 도메인 표를 이름으로 나누고 foreign key를 걸지 않는다.
- 웹이 domain의 순수 함수를 쓴다. 의도한 결합이다. offline에서 같은 숫자를 내야 한다. 저장되는 판정은 서버의 것이다.
- GitHub 호출과 내보내기는 요청 경로 밖(Workflows)이다. 로그인만 Google에 바로 기댄다.
- 따로 실패하는 것: GitHub가 죽어도 기록은 된다. R2가 죽어도 글 기록은 된다. D1이 죽으면 읽기는 캐시, 쓰기는 outbox다.

## 8. 적용 순서

증분마다 쓸 수 있는 것을 내고 시스템을 동작하는 상태로 둔다. 확인은 두 기기에서 한다: Android(Chrome)에 PWA로 설치한 또뚱이의 상태, iOS(Safari)에 설치한 journey의 상태.

| 증분 | 내는 것 | 끝나는 조건 |
|---|---|---|
| 0. 뼈대 | 모노레포, `bun run check`의 모든 검사, `check:seeded`, CI, 빈 Worker 배포(dev), kernel과 `defineSetup`·`defineApp`, operation 하나(`GET /v1/status`)가 HTTP와 CLI에서 같은 envelope으로 답함, QUERY로 읽는 list 하나, 생성물 대조 | 위반을 심으면 각 검사가 실패한다. `atip check` L1 통과. 대표 요청의 CPU p99를 쟀다. D1 batch 위의 idempotency suite가 로컬과 원격에서 통과한다. trigger가 든 migration이 `--local`과 `--remote`에 적용된다. `curl -X QUERY`가 dev Worker에 닿고 두 기기의 앱 안 `fetch`가 QUERY를 보낸다. test용 plugin을 setup에서 빼면 그 route와 명령이 사라지고, 배열에서만 빼면 compile되지 않는다 |
| 1. 얇은 한 줄기 | Google 로그인(초대)과 로그아웃, 단건 일정 추가·함·삭제, 월 보기, journal + projection, outbox 뼈대(Dexie), PWA 설치 | 두 기기의 설치한 앱에서 로그인하고 일정을 적고 함으로 바꾼다. 4.7의 절차로 로그인 뒤 session이 남는지 두 기기에서 확인했다. 로그아웃 뒤 다른 계정이 로그인해도 앞 사람의 대기 쓰기가 올라가지 않고 남는다 |
| 2. 제보 | 제보 화면, Workflow, GitHub issue, 내가 보낸 제안 | 또뚱이가 보낸 제보가 issue로 뜬다. GitHub를 끊고 보내도 나중에 뜬다 |
| 3. 미룸, 언젠가, 반복 | schedule-status, someday-list, monthly-repeat, plan-suggest | brief의 흐름대로 된다 |
| 4. 루틴 | routine-manage, routine-check, 쉬는 날, extra-sticker | 쉬는 날이 분모에 없다. 요일을 바꾸거나 보관해도 지난 주의 회차 수와 스티커가 그대로다. 오늘 스티커를 붙인 루틴의 요일 변경은 내일부터 적용된다 |
| 5. 하루 기록 | 감정(목록 편집), 한 줄, 일기, 사진 여러 장 | 사진이 EXIF 없이 저장되고 로그인 없이는 열리지 않는다. iPhone에서 고른 HEIC와 큰 사진, Android에서 고른 사진이 줄어서 올라간다 |
| 6. 성장 | month-banner, growth-stats, moments-gallery, 이 달의 한 장 | 숫자가 domain 함수 하나에서 나온다. 달력 아래 한 줄, 성장 탭, 이 달의 한 장의 숫자가 같다. 오늘 계획한 안함 일정이 분모에 든다 |
| 7. offline 완성 | 조회 캐시 영속, 낙관적 갱신, 반영하지 못한 기록 화면, 오래된 캐시 버리기 | 두 기기에서 비행기 모드로 적고 켜면 올라간다 |
| 8. data 안전 | 내보내기(JSON, `.ics`), 미리보기 뒤 가져오기, 주간 백업, 첫 달의 시작 동작(onboarding-empty) | 내보낸 번들을 빈 계정에 가져오면 같은 화면이 된다. 충돌하는 기록은 건너뛰고 미리보기와 결과에 이유별 수가 보인다. 새 계정에 샘플 기록이 없다 |
| 9. CLI와 MCP 넓히기 | CLI level L2, `/mcp` | `atip check` L2. MCP client로 일정을 더한다 |

- 제보를 두 번째에 둔 이유: 또뚱이가 쓰기 시작하는 날부터 말할 길이 있어야 한다.
- 되돌리기: 증분마다 Worker 버전을 되돌린다. event 종류를 더한 증분을 되돌리면 옛 코드가 모르는 event가 journal에 남는다. projection은 모르는 종류에서 실패하므로, 그런 되돌리기는 하지 않고 앞으로 고친다.

## 9. 위험과 열린 결정

### 9.1 journey가 정할 것

가정이 맨 위다(3, 그리고 1에 남은 해석 둘). 1과 2는 journey의 원문으로 지정이 됐다. 12, 13, 14, 18은 `docs/design/decisions.md`에서 결정됐다. journey가 세부 질문을 UX·서비스 디자인 관점에서 정하라고 위임한 결정이다(그 문서의 머리말). 번호는 문서의 다른 곳이 가리키는 이름이라 바꾸지 않았다. 19–22는 2026-11-25의 갱신에서 생겼다. 내 추천은 "제안"이다.

| # | 결정 | 제안 | 답이 다르면 바뀌는 것 |
|---|---|---|---|
| 1 | "microkernel"의 뜻. **지정됨(2026-11-25의 원문)**: 작은 kernel 위에 자체 plugin을 setup에서 골라 꽂는다. 남은 확인은 forca 세션의 해석 둘이다(가정): 제3자 plugin은 목표가 아니다, 전략 후보도 setup에서 고른다 | 이 해석대로 | 제3자 plugin이 목표면 4.1에 격리와 버전 협상이 필요하다 |
| 2 | "durable"의 뜻. **지정됨(2026-11-25)**: "그리고 durable 은.. 뭐 너가 해석한게 맞아. durable object 를 써도 되긴하지만." 남은 결정이 없다 | — | — |
| 3 | 나봄로그를 effectrum의 pilot으로 삼나. 지금은 library 없이 모양만 따른다(가정) | 모양만 | `@nabom/kernel`을 effectrum의 package로 바꾸는 시점 |
| 18 | 일찍 해낸 일과 분모. **결정됨(위임)**: 일찍 해낸 일은 계획한 날이 와도 분모에 돌아오지 않는다. 보너스 스티커로만 센다(`docs/design/decisions.md`의 "일찍 해낸 일과 분모" 결정). 앞 판에서는 가정이었다 | — | 4.4의 `P`, [0005](adr/0005-time-and-metrics.md) |
| 4 | Workers 무료(호출당 CPU 10 ms)로 시작하나, 유료(월 $5)로 시작하나 | 무료로 시작하고 증분 0에서 잰다. p99가 7 ms를 넘으면 유료. 유료도 쓰지 않겠다면 Vercel Hobby로 옮긴다([0016](adr/0016-runtime-and-alternatives.md)) | [0015](adr/0015-observability-cost-privacy.md) |
| 5 | 검사와 CI를 어디서 돌리나. 팀의 `pack-effect-ts`는 사설 registry에 있다 | 사설 registry에 닿는 runner. 안 되면 팩 없이 dependency-cruiser와 `tools/arch-check`로만(둘 다 두지 않는다) | [0001](adr/0001-layers-and-lint.md) |
| 6 | 운영자가 다른 사람의 기록 내용을 읽을 수 있나 | 못 읽는다 | 4.2의 audience, 4.7의 `Authorizer` |
| 7 | 뗀 사진의 bytes와 지운 글을 얼마나 남기나 | event는 영구. 뗀 사진 bytes는 30일 뒤 삭제. "완전히 지우기"는 별도 command | [0004](adr/0004-journal-and-projections.md), [0010](adr/0010-photo-pipeline.md) |
| 8 | GitHub 인증 | GitHub App | [0013](adr/0013-feedback-to-github.md) |
| 9 | 바꾼 이유를 `change`와 `correction`으로 나누나 | 나눈다. 화면의 흔적은 `change`만 | [0004](adr/0004-journal-and-projections.md) |
| 10 | CLI와 MCP의 자격 증명을 better-auth의 무엇으로 내나 | 웹 설정에서 발급하는 개인 token | [0009](adr/0009-auth-better-auth.md) |
| 11 | 내가 보낸 제안에 journey의 답글을 보이나 | 상태만 | [0013](adr/0013-feedback-to-github.md) |
| 12 | 프로토타입 기록 이관. **결정됨(위임)**: 증분 8에 넣지 않는다. 또뚱이의 프로토타입에 옮길 기록이 있다고 확인되면 한 번 쓰는 가져오기를 별도 change로 만든다(`docs/design/decisions.md`의 "프로토타입 기록 이관" 결정) | — | [0014](adr/0014-backup-export.md) |
| 13 | 이 달의 한 장과 늦은 기록. **결정됨(위임)**: 뒤늦은 기록을 반영한다. 한 장은 볼 때마다 계산한다(`docs/design/decisions.md`의 "이 달의 한 장과 늦은 기록" 결정) | — | [0005](adr/0005-time-and-metrics.md) |
| 14 | 이번 달 숫자의 범위. **결정됨(위임)**: 오늘까지다. 오늘 아직 안함인 일정도 분모에 든다. 달력 아래 한 줄과 성장 탭이 같은 규칙으로 센다(`docs/design/decisions.md`의 "이번 달 숫자의 범위" 결정) | — | [0005](adr/0005-time-and-metrics.md) |
| 15 | 반복의 "전체 삭제"는 지난 회차의 기록을 남기나 | 남긴다(어제까지로 끝낸다) | [0006](adr/0006-plan-model.md) |
| 16 | "더 해냄"을 일정에도 기록하나 | 루틴의 회차 없는 날 스티커로만 | [0006](adr/0006-plan-model.md) |
| 17 | Cloudflare 계정과 도메인, issue 저장소. 계정은 `personal` profile, 도메인은 `nabom.chorok.day`로 정해져 배포됐다(3.4). 남은 것은 issue 저장소다 | private 저장소 | 3.4 |
| 19 | MCP tool의 단위. 승인된 팀 규칙은 operation마다 tool 하나이고 "영역마다 tool 하나, `op`는 operation 이름"은 승인을 기다리는 수정안이다 | 수정안대로(plugin마다 tool 하나) | [0003](adr/0003-one-declaration-three-surfaces.md) |
| 20 | 읽기의 paging을 어디에 두나. Main이 전한 지시는 body에 `page`를 적었고, 승인된 팀 규칙은 `limit`과 `cursor`를 URL에 두고 body에 넣지 않는다 | 팀 규칙대로(URL) | [0003](adr/0003-one-declaration-three-surfaces.md) |
| 21 | collection의 이름(`plan-items`, `plan-series`, `feedback-reports`, 뿌리의 `summarize` 등) | 4.2의 표 | [0003](adr/0003-one-declaration-three-surfaces.md) |
| 22 | 기기 압축이 한 플랫폼에서 서지 않으면 Cloudflare Images로 가나. 원본이 서버를 지나게 된다 | 증분 5의 기기 확인 뒤에 정한다 | [0010](adr/0010-photo-pipeline.md) |

### 9.2 위험

| 위험 | 영향 | 대응 |
|---|---|---|
| Workers 무료의 CPU 10 ms 안에 Effect, better-auth, drizzle이 들어가는지 재지 않았다. Workflow step의 무료 CPU는 10 ms다 `[확인]`. DB를 Neon으로 바꿔도 같은 위험이다 | 요청 실패 | 증분 0에서 가장 먼저 잰다 |
| 설치한 앱(iOS, Android)에서 Google로 나갔다 돌아올 때 session이 유지되는지 확인하지 못했다 | 로그인 불가 | 증분 1에서 4.7의 절차로 두 기기에서 확인한다. 안 되면 better-auth의 `idToken` 로그인으로 교체한다 |
| QUERY가 나봄로그의 workers.dev 주소와 실제 두 기기에서 지나가는지 확인되지 않았다. 다른 층은 조사의 실험이 확인했다 | 읽기 전체 | 증분 0의 smoke. 막히는 경로에만 GET을 더한다 |
| drizzle의 `toSQL()` 결과를 `D1Client.batch`의 statement로 넘기는 방법을 확인하지 못했다. D1 binding의 `prepare().bind()`와 `batch()`로 넘기는 길은 로컬 실험으로 확인됐다 | `commit`의 구현 | 증분 0에서 하나로 정한다 |
| D1 batch 위의 idempotency 순서, trigger, 표식 조건은 로컬 workerd에서 확인됐고 원격 D1에서는 확인되지 않았다 | 중복 적용, append-only | 증분 0의 conformance suite를 원격에도 돌린다. 다르면 4.5의 B안을 연다 |
| `wrangler d1 migrations apply`가 여러 줄 trigger(`BEGIN … END;`)를 그대로 적용하는지 확인되지 않았다 | trigger migration | 증분 0에서 `--local`과 `--remote`로 migration 하나를 적용한다. trigger는 안전망이라 실패해도 쓰기 경로와 suite가 남는다 |
| better-auth의 drizzle adapter가 drizzle 1.0.0-rc와 D1에서 도는지, 기본 entry와 `relations-v2` entry 중 무엇을 써야 하는지 확인하지 못했다 | 로그인 | 증분 1에서 정한다 |
| drizzle 1.0은 rc다(rc.6). TypeScript 7.1은 beta다. kino는 drizzle rc.4에 patch를 댔다(`kino/patches/`) | upgrade 비용 | 버전을 catalog 한 곳에 고정한다. stable이 나오면 올린다 |
| vite-plus + Cloudflare Vite plugin + PWA plugin의 `vp build`는 조사의 실험에서 통과했다. PWA plugin이 Worker 산출물 폴더에도 `registerSW.js`와 manifest를 낸다 | 배포물 | 증분 0에서 산출물을 검사해 뺀다 |
| 고정한 Cloudflare 도구의 묶음(wrangler 4.164.0, miniflare 5.20261117.0-beta)이 조사의 D1 실험(miniflare 4.20260730.0)과 다른 workerd다. miniflare 5는 beta tag다. wrangler는 latest가 아니다 | 로컬 실험의 근거가 한 단계 멀어진다 | 증분 0의 conformance suite를 이 판과 원격에서 돈다. `compatibility_date`는 이 workerd의 날짜(2026-11-17)로 둔다. lockfile 검사가 workerd가 하나인지 본다 |
| `@journeykit/atip` 0.1.1이 workerd에서 도는지 확인하지 못했다 | 계약 공유 | contract는 Schema와 `defineError`만 쓰고 runner는 CLI(bun)만 쓴다. 증분 0에서 확인 |
| MCP의 최신 revision은 서버를 OAuth 2.1 resource server로 본다. 개인 token이 client들과 맞는지 모른다 | 증분 9 | 그때 확인한다(결정 10) |
| Effect 4.1.5의 `McpServer`는 unstable 표시가 붙어 있다(비공개 자료 `04-effect-ecosystem` 7장) | effect를 올릴 때 `/mcp`가 깨질 수 있다 | `edge-mcp` 하나에 가둔다. 기록원본에 닿지 않는다. effect를 올릴 때 MCP의 smoke를 돈다 |
| iPhone의 HEIC 변환과 큰 사진, Android Chrome의 같은 경로를 기기에서 확인하지 못했다 | 사진 | 증분 5에서 두 기기로 확인한다. 안 되면 결정 22 |
| OS가 보내지 않은 command를 담은 저장소를 비울 수 있다 | 최근 기록 유실 | 올리지 못한 수를 늘 보인다. online이면 바로 보낸다 |

## 10. ADR 색인

| # | 제목 | 근거 |
|---|---|---|
| [0001](adr/0001-layers-and-lint.md) | oqa의 layer와 검사 장치를 첫 커밋부터 | 지정 |
| [0002](adr/0002-kernel-and-modules.md) | kernel과 plugin: better-auth식 setup, effectrum의 계약 | 지정(뜻), 제안(계약의 모양) |
| [0003](adr/0003-one-declaration-three-surfaces.md) | 한 번 선언한 port에서 API·CLI·MCP | 지정 |
| [0004](adr/0004-journal-and-projections.md) | journal과 projection | 지정(원칙), 제안(방법) |
| [0005](adr/0005-time-and-metrics.md) | 달력 날짜와 기록 시각, 지표 | 제안 |
| [0006](adr/0006-plan-model.md) | 계획 항목, 옮김 link, 반복과 회차 override, 언젠가, 루틴 | 지정(원칙), 제안(모델) |
| [0007](adr/0007-d1-drizzle-storage.md) | D1과 drizzle. Neon은 B안, Durable Object는 허용된 선택지 | 지정, 제안 |
| [0008](adr/0008-sync-outbox-pwa.md) | 서버 권위, outbox, PWA(iOS와 Android) | 지정(두 플랫폼, Dexie 허용), 제안(구조) |
| [0009](adr/0009-auth-better-auth.md) | better-auth + Google + 초대 | 지정 |
| [0010](adr/0010-photo-pipeline.md) | 사진 | 지정(장수 제한 없음), 제안(기기에서 압축) |
| [0011](adr/0011-frontend-state.md) | 프런트의 구조와 상태 경계 | 지정(도구), 제안(경계) |
| [0012](adr/0012-durable-execution.md) | durable 실행: `pending`, Workflows, Cron | 지정(뜻), 제안(방법) |
| [0013](adr/0013-feedback-to-github.md) | 제보를 GitHub issue로 | 지정 |
| [0014](adr/0014-backup-export.md) | 백업과 내보내기 | 제안 |
| [0015](adr/0015-observability-cost-privacy.md) | 관측, 비용, 개인 자료 | 지정(원칙), 제안(방법) |
| [0016](adr/0016-runtime-and-alternatives.md) | 런타임: Workers 하나, B안과 전환 조건 | 지정(Cloudflare), 제안(Workers 하나) |
