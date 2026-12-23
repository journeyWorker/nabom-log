# 나봄로그 아키텍처

작성일 2026-11-24. 상태: 제안(journey 승인 전). 이 문서는 나봄로그의 전체 구조, 영역마다 어떻게 작동하는지, 어떤 순서로 만드는지를 정한다. 읽고 나면 어느 package에 무엇을 두는지, API·CLI·MCP가 어떤 선언 하나에서 나오는지, 각 결정이 어느 ADR에 있는지 알 수 있다.

읽는 순서는 전체 아키텍처(3장), 영역별 작동 방식(4장), 적용 순서(8장)다. 선례와 버린 옵션은 5장과 6장에 모았다.

이 문서의 표 58개는 정본 데이터 [architecture-tables.json](architecture-tables.json)에서 생성한 [architecture-tables.gen.md](architecture-tables.gen.md)에 있다.

표기:

- **지정**: journey가 말한 것이다. **제안**: journey가 말하지 않아 내가 고른 것이다. **가정**: journey의 말을 내가 해석한 것이다. 가정은 9장 열린 결정의 맨 위에 있다.
- `[확인]`: 이 세션에서 1차 출처(파일, 공식 문서, package)를 직접 읽었다. `[기억]`: 내 지식에서 왔고 구현 전에 확인해야 한다. `[INFERENCE]`: 근거에서 내가 끌어낸 추론이다.
- 레포 약칭: kino, oqa, sprix, agent-memory, agent-governance, forca, vivid-ui, eevee, atip, effectrum은 이 저장소 밖의 팀 저장소다. 공개되지 않은 것이 많고, 본문의 경로는 각 저장소의 루트에서 시작한다. effectrum은 2026-11-22 판을 읽었다.
- 사용자는 또뚱이, 운영자는 journey다.

## 1. 한눈에

나봄로그는 Cloudflare Worker 하나가 PWA와 API를 같은 출처로 내보내는 Effect 4 모노레포다. PWA는 Android(Chrome)와 iOS(Safari) 둘 다에서 같은 코드로 돈다. 또뚱이는 Android를, journey는 iOS를 쓴다. 작은 kernel(공유 계약) 위에 제품 자신의 plugin 일곱 개(canon subject마다 하나)를 setup에서 골라 꽂는다. better-auth가 자기 plugin을 `plugins: [...]`에서 고르는 것과 같은 방식이다. plugin의 port를 한 번 선언하면 API·CLI·MCP가 그 선언에서 나온다. 또뚱이의 모든 변경은 지워지지 않는 journal에 event로 쌓이고, 화면이 읽는 표와 뒤에서 도는 일은 commit된 event와 사실에서 시작한다.

표 데이터는 [1. 영역별 설계 요약](architecture-tables.gen.md#area-r01)(16행)에 있다.

journey가 정해야 할 것은 9장에 있다. 맨 위는 가정이다: effectrum을 library로 쓰지 않고 모양만 따른다는 것, 일찍 해낸 일을 분모에 넣지 않는다는 것.

journey가 구조에 대해 한 말이다(2026-11-25에 Main이 전달했다. forca 세션이 journey에게 직접 받은 원문이다).

> 마이크로 커널은 얼만큼 확장성있게인가인데. … 구조 자체가 유연해야한다는거지. better-auth 가 하는 식으로 자체 플러그인들을 골라서 셋업할 수 있다거나. 그래서 hexagonal, microkernel, eda, 를 말한거야. 기본적인 DDD 적인 사고도 필요한거고. 그래서 effect-ts 를 쓰는거지. computational, mathmatical 한 부분은 rust로 하고. 그래서 atip 도 rust, effect 이렇게 있는거잖닝

표 데이터는 [1. 아키텍처 방향 원문과 뜻](architecture-tables.gen.md#arch-quote-r01)(6행)에 있다.

journey가 설계 보고를 보고 한 말이다(2026-11-25. 띄어쓰기까지 원문 그대로 옮겼다). 조사는 비공개 자료 `04-effect-ecosystem`과 `05-platform-and-sync`가 했다.

표 데이터는 [1. 설계 보고 원문과 반영](architecture-tables.gen.md#design-quote-r01)(13행)에 있다.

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

표 데이터는 [2.2 약속과 실패의 정의](architecture-tables.gen.md#promise-r01)(10행)에 있다.

재는 것: 대표 method 세 개의 Worker CPU 시간, 기기의 "아직 올리지 못한 기록" 수와 가장 오래된 것의 나이, 제보가 issue가 되기까지의 시간. 사람이나 기록을 식별하는 값은 재지 않는다.

### 2.3 개인 자료 원칙

라이프로그는 전부 개인 자료다. journey의 원칙은 "개인 자료는 수집하지 않는다, 자동으로 바뀌는 것은 없다"이다(Main이 전달한 agent-memory 설계의 원칙). 이 설계에서의 뜻은 다음과 같다.

- 기록은 또뚱이의 D1 행과 R2 객체에만 있다. 분석 도구, 오류 수집 SaaS, 광고 SDK를 넣지 않는다.
- 운영자는 다른 사람의 기록 내용을 읽는 method를 갖지 않는다. CLI와 MCP는 로그인한 본인의 기록만 다룬다(제안. 9장 결정 6).
- 외부로 보내는 정보는 두 종류다. Google에는 로그인(이메일, 계정 식별자), GitHub에는 또뚱이가 직접 쓴 제보 글과 4.9의 자동 첨부.
- 무엇이 로그와 제보에 들어가고 들어가지 않는지는 4.9와 4.12의 표에 있다.

### 2.4 규모, 제약, 비목표

- **사용자 수**: 구조는 처음부터 여러 사람이다(journey의 물음 "여러명이 쓸 수 있는 구조는 맞지?"의 답). 사람마다 principal이 있고, journal의 순서(`seq`)가 사람마다 따로이며, 모든 행이 주인(owner)을 갖고, `Authorizer`의 규칙이 "자기 route의 resource만"이다. 몇 명이 쓰는지는 초대 목록이 정하고 code에 상한이 없다.
- **한 사람의 크기(추정)**: 하루 command 200개 이하, 사진 하루 3장 안팎(장수 제한은 없다). 10년이면 event 약 70만 건이다 `[INFERENCE]`.
- **용량 추정**: 아래 표는 무료 한도에 언제 닿는지의 계산이고 구조의 제한이 아니다. 2명으로 시작한다.

표 데이터는 [2.4 사용자 규모별 용량 추정](architecture-tables.gen.md#capacity-r01)(3행)에 있다.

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

표 데이터는 [3.3 패키지와 의존 규칙](architecture-tables.gen.md#dep-rule-r01)(20행)에 있다.

### 3.4 배포 토폴로지

표 데이터는 [3.4 배포 리소스와 무료 한도](architecture-tables.gen.md#deploy-resource-r01)(7행)에 있다.

- Worker의 설정은 `apps/api/cloudflare.config.ts` 하나다. mode가 Worker를 고른다: `prod`는 운영, `dev`는 dev Worker, `development`는 로컬이다. mode를 말하지 않은 build는 Vite의 기본값 `production`이 되고, 그 이름의 Worker가 없어 거절된다. 선언된 것은 Worker, D1, R2(`MEDIA`), Workflow(`JOBS`), Cron이다. D1의 id와 migration 폴더는 `tools/lib/d1.ts` 한 곳에 있다. R2 bucket은 `cf --profile personal r2 buckets create`로 만든다. 구현하지 않은 것을 미리 선언하지 않는다([0016](adr/0016-runtime-and-alternatives.md) 결정 5).
- 출처가 하나다. SPA와 API가 같은 도메인이라 cookie가 1st-party이고 CORS가 없다. 로컬에서도 같다(아래 표의 proxy).
- 환경은 셋이다. 저장소(D1, R2)는 환경마다 따로다.

표 데이터는 [3.4 실행과 배포 환경](architecture-tables.gen.md#deploy-env-r01)(3행)에 있다.

- 로컬의 두 port는 고정이다(`--strictPort`). 5173은 Google에 등록한 redirect 주소(`http://localhost:5173/api/auth/callback/google`)의 port다. port가 쓰이고 있으면 다른 port로 옮기지 않고 실패한다.
- 로컬의 proxy는 `apps/web/vite.config.ts`에 있다. `VITE_API_PROXY`가 가리키는 주소로 `/v1`과 `/api`를 넘기고, 값이 없으면 proxy하지 않는다. 로컬 API를 쓸 때 그 값은 `http://localhost:5175`다. `/mcp`는 proxy하지 않는다. 이 proxy 덕분에 로컬에서도 웹과 API가 같은 출처이고 session cookie가 1st-party다.
- 로컬 Worker는 `apps/api/.dev.vars`(루트 `.env`의 링크)에 있는 이름을 모두 binding으로 받고, 같은 이름이면 설정의 값보다 앞선다. 로컬 D1과 R2는 `apps/api/.cloudflare/state`에 있다. 로컬 D1에 migration을 넣을 때는 `apps/api`에서 `cf d1 migrations apply <dev D1의 id> --local --dir ../../packages/adapters/migrations --pattern '../../packages/adapters/migrations/*/migration.sql'`을 돌린다.
- `bun run deploy:prod`(`tools/deploy-prod.ts`)는 차례로 한다. 더하기만 하지 않는 migration을 거절하고, D1 Time Travel bookmark와 지금 트래픽을 받는 Worker 버전을 `.deploy-bookmarks.log`에 적고, 웹(`apps/web/dist`)과 Worker(`cf build --mode prod`)를 build하고, 운영 D1에 migration을 적용하고(`cf d1 migrations apply`), 남은 migration이 없는 것을 확인하고(`cf d1 migrations list`), build한 것을 배포한다(`cf deploy --prebuilt --mode prod`). build가 실패하면 운영은 바뀌지 않는다. 버전을 읽지 못하거나 트래픽이 여러 버전에 나뉘어 있으면 아무것도 바꾸기 전에 멈추고, migration이 남아 있으면 배포하지 않는다.
- 배포 뒤의 확인은 `curl https://nabom.chorok.day/v1/status`다. 되돌리기는 앞 버전에 트래픽을 다시 100% 주는 `cf workers deployments create`이고, 그 버전을 넣은 명령은 배포 script가 올리기 전에 출력하고 `.deploy-bookmarks.log`에 적는다(아직 돌려 보지 않았다). migration은 더하기만 하므로(표와 열 추가) 바로 앞 버전의 Worker가 새 schema에서 돈다. data는 Worker를 되돌려도 돌아가지 않고, Time Travel(DB 전체, 마지막 수단)로만 되돌린다.
- `bun run deploy:dev`(`tools/deploy-dev.ts`)는 지금 트래픽을 받는 버전을 적고, 테스트 로그인이 든 웹(`apps/web/dist-qa`)과 Worker를 build하고, dev D1에 migration(QA 전용 표 포함)을 적용하고, 남은 migration이 없는 것을 확인한 뒤 `nabom-log-dev`로 배포한다.
- 배포 script는 `cf`의 `personal` profile에서만 돈다(`tools/lib/cf-profile.ts`). 다른 profile이나 환경의 API token이면 거절한다. secret은 건드리지 않는다: 배포는 Worker에 있는 secret을 그대로 두고, 설정에 선언한 필수 secret이 Worker에 없으면 멈춘다. CI는 배포하지 않고 사람이 손으로 돌린다.
- 빌드는 Cloudflare의 빌드 서비스가 아니라 위의 배포 script가 로컬에서 한다. 사설 package는 검사에만 쓰는 devDependency라 배포 산출물에 들어가지 않는다([0001](adr/0001-layers-and-lint.md)).
- 런타임은 Workers 하나다. Containers와 Vercel Hobby는 B안이고 전환 조건은 [0016](adr/0016-runtime-and-alternatives.md)에 있다. Worker의 `compatibility_date`는 test가 쓰는 workerd가 받는 날짜에 맞춘다(4.13).

### 3.5 구조와 기능의 대응

구조마다 그것이 받치는 기능을, 기능마다 그것을 받치는 구조를 댄다.

표 데이터는 [3.5 구조별 받치는 기능](architecture-tables.gen.md#struct-feat-r01)(13행)에 있다.

표 데이터는 [3.5 모듈별 기능과 구조](architecture-tables.gen.md#mod-struct-r01)(7행)에 있다.

## 4. 영역별 작동 방식

영역마다 이론(왜 이 모양인가), 전략(무엇을 고르고 버렸나), 세부(어떻게 생겼나) 순서로 적는다.

### 4.1 kernel과 plugin

이론. journey의 말은 "구조 자체가 유연해야 한다, better-auth가 하는 식으로 자체 플러그인들을 골라서 셋업"이다(1장의 원문. 지정). better-auth는 core가 기본을 갖고, plugin이 endpoint와 표(schema)와 hook을 더하며, 앱은 `plugins: [...]` 배열에서 고른다. 서버 plugin과 client plugin이 짝이다 `[확인: https://www.better-auth.com/docs/concepts/plugins]`. 이 방식이 서려면 두 가지가 필요하다. 모두가 기대는 계약(kernel)이 작고 드물게 바뀌어야 하고, plugin이 더하는 것이 정해진 칸으로만 들어와야 한다. effectrum이 같은 순서를 hardware IP 재사용에서 가져왔다: bus(kernel)를 먼저 합의하고, 각 block을 port로 기술하고, 조립할 때 연결을 검사한다(`effectrum/README.md`). kernel 계약의 모양은 거기서 가져온다(제안).

**전략.**

- plugin은 제품 자신의 것이다. 외부 제3자 plugin은 목표가 아니다(forca 세션의 해석이다. journey의 "자체 플러그인"에 기댄다). 그래서 런타임 로딩, 격리, plugin의 버전 협상을 만들지 않는다. 고르는 일은 build 때 끝난다.
- plugin이 기여하는 칸은 정해져 있다(세부의 plugin 계약). 칸 밖으로는 더하지 못한다. 다른 plugin의 표를 읽지 못하고, kernel의 계약을 바꾸지 못하고, edge를 직접 만지지 못한다.
- plugin끼리는 서로의 이름을 모른다. 만나는 길은 둘이다. 하나짜리 port(provider가 정확히 하나)와 slot(한 plugin이 열고 여러 plugin이 채우는 자리)이다. 꺼질 수 있는 plugin에 기대는 일은 slot으로 한다. "있으면 쓰고 없으면 건너뛰는" optional service 조회는 쓰지 않는다. effectrum이 module 코드에서 금한다(`effectrum/docs/design/module.md`의 lint 표 "Optional lookups").
- 전략 후보도 setup에서 고른다(forca 세션의 해석이다). 길은 둘이다. plugin의 option(예: `schedule`이 켜는 반복 종류의 목록)과 adapter 선택(예: `app/IssueTracker`를 GitHub로)이다. 후보가 하나뿐인 자리에는 option을 만들지 않는다. 두 번째 후보를 실제로 지을 때 생긴다. 고르지 않은 후보는 bundle에 없고 runtime에 갈아타는 길도 없다(journey의 "이중 경로와 fallback을 두지 않는다").

effectrum에서 가져오는 것과 검증되지 않은 것.

표 데이터는 [4.1 effectrum 채택과 미검증 범위](architecture-tables.gen.md#effectrum-r01)(5행)에 있다.

- 나봄로그는 effectrum library에 의존하지 않는다. 아직 없기 때문이다. `@nabom/kernel`에 같은 모양을 작게 쓴다(port 선언 helper, module 선언의 type, 여섯 계약의 Schema). effectrum이 library를 내면 그 package로 바꾼다. 나봄로그를 effectrum의 pilot으로 삼을지는 journey가 정한다(9장 결정 3).
- effectrum 초안과 다르게 가는 곳이 넷 있다. failure code는 effectrum 초안의 소문자가 아니라 atip의 `<SUBJECT>_<CONDITION>`을 쓴다(더 나중에 정해진 journey의 계약이다. 4.2). journal은 module마다가 아니라 사람마다 하나의 순서를 갖는다(4.3). port 선언을 spec(contract)과 service tag(application)로 나눈다(4.2). 여러 plugin이 채우는 slot을 둔다(effectrum의 port는 provider가 하나다).
- Saga는 넣지 않는다. module 둘을 함께 바꾸는 쓰기가 v1에 없다. 가져오기는 module마다 자기 command를 차례로 부르는 일이고 Workflows가 그 순서를 끝까지 민다(4.10).

세부. kernel 계약 여섯 개.

표 데이터는 [4.1 kernel 계약 여섯 개](architecture-tables.gen.md#kernel-contract-r01)(6행)에 있다.

plugin(domain module) 일곱 개와 adapter, edge.

표 데이터는 [4.1 모듈 목록과 소유 범위](architecture-tables.gen.md#module-r01)(14행)에 있다.

- **같은 일을 하는 port는 하나다.** blob 저장은 `Blobs` 하나다(사진, 백업, 제보 스크린샷이 같은 port를 쓰고 key prefix로 나눈다). 뒤에서 도는 일은 `Jobs` 하나다. module이 쓰는 SQL client는 하나다. GitHub는 `app/IssueTracker` 하나다.
- **better-auth의 DB 접근은 예외다.** better-auth의 drizzle adapter는 Promise를 돌려주는 `drizzle-orm/d1` instance를 받는다. `sql-d1`의 Effect client를 넘길 수 없다. 그래서 `account-better-auth`는 같은 D1 binding 위에 `auth_*` 표만 아는 자기 instance를 연다. 이 instance는 그 adapter 밖으로 나오지 않고 도메인 표를 읽지 않는다(4.7).
- **port wrapper.** published port는 `providePort(Port, implementation)` 하나로 제공한다. wrapper가 모든 module에 대해 한 번 한다: `Authorizer.check`, idempotency 기록 읽기, `prepare` 실행, commit, span 열기, failure → code 대응(`effectrum/docs/design/module.md` "Providing a port"). method의 구현은 `prepare`(읽기, 다른 module의 query)와 `body`(쓰기) 둘로 나뉜다.

세부: setup과 app 정의. 고르는 곳은 한 군데다. 서버와 웹은 그 선택에 맞는 조각을 `plugins` 배열에 꽂고, CLI는 그 선택의 spec을 접는다. 어긋나면 compile되지 않는다(제안. better-auth는 서버와 client의 배열을 사람이 맞춘다).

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

세부: plugin 계약. plugin이 기여할 수 있는 칸이다.

표 데이터는 [4.1 plugin 선언 칸](architecture-tables.gen.md#plugin-field-r01)(11행)에 있다.

slot은 셋이다.

표 데이터는 [4.1 plugin slot 목록](architecture-tables.gen.md#plugin-slot-r01)(3행)에 있다.

**세부: plugin마다 기여하는 것.**

표 데이터는 [4.1 plugin별 구성과 끄기 여부](architecture-tables.gen.md#plugin-cap-r01)(7행)에 있다.

세부: plugin 하나를 끄면(`routine`). setup에서 `routine`을 지우고 서버와 웹의 배열에서 `routine()`, `routineWeb()`을 지운다. 한쪽만 지우면 compile되지 않는다.

표 데이터는 [4.1 routine plugin을 끌 때 빠지는 것](architecture-tables.gen.md#routine-disable-r01)(8행)에 있다.

- 남는 것: `schedule`, `record`, `insight`의 나머지 지표. `schedule`과 `record`는 `routine`을 모른다.
- 다시 켜면 journal에 남은 routine event로 projection을 다시 만든다(`RebuildProjections`). 꺼져 있던 동안의 기록은 없다.
- `account`나 `data`를 지우면 조립 검사에서 멈춘다.

### 4.2 계약: 한 번 선언, 세 표면

이론. journey의 말은 "cli, mcp, api가 같은 인터페이스로 헥사고날하게 작동해야 한다"(2026-11-21), "아니 :query 는 안쓰고. QUERY http method 로 하는게 맞지?" "쿼리 body 는 mongodb 규격인거 알지?" "내가 저거 콜론 쓰지말라고 했던거 같은데. kino 는 이전에 만든거라 그렇지만"(2026-11-25)이다. 표면마다 손으로 나열하면 어긋난다. 그래서 동작 하나를 한 번 선언하고 표면은 그 선언을 접어서(fold) 만든다. forca가 Rust에서 CLI와 MCP를 이렇게 만들고(`forca/crates/forca-cli/src/{cli,schema,mcp,docargs}.rs`), kino가 TypeScript에서 HTTP·MCP를 이렇게 만든다(`kino/packages/contract/src/operations/{spec,catalog,table}.ts`, `apps/kino/src/{operations,http,mcp,app-layer}.ts`). 경로와 method는 팀의 URL 규칙을 따른다(journey가 2026-11-19에 승인했다. 비공개 자료).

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

표 데이터는 [4.2 operation과 HTTP 대응](architecture-tables.gen.md#op-http-r01)(6행)에 있다.

세 표면.

표 데이터는 [4.2 HTTP·CLI·MCP 세 표면 대응](architecture-tables.gen.md#surface-r01)(8행)에 있다.

collection(제안. 전체 표와 action은 [0003](adr/0003-one-declaration-three-surfaces.md)).

표 데이터는 [4.2 plugin의 컬렉션과 연산](architecture-tables.gen.md#plugin-col-r01)(7행)에 있다.

읽기 query.

- `where`는 MongoDB 규격이다: `$eq $ne $lt $lte $gt $gte $in $nin $exists $contains $startsWith`, `$and $or $not`. 맨값은 `$eq`다. `$regex`, `$where`, raw SQL은 받지 않는다. 값은 bound parameter다(팀 메모리의 "Reads take a Mongo-style JSON query" 지침).
- collection마다 registry가 허용하는 필드, 연산자, 정렬, `limit`의 상한을 정한다. registry에 없는 것은 무시하지 않고 `QUERY_INVALID`(422)로 거절하고 `field`에 JSON pointer를 싣는다. parser는 `packages/contract/src/query.ts` 하나이고 서버, 웹, CLI가 같이 쓴다(`oqa/packages/contract/src/query.ts`의 `parseQuery`가 선례다).
- 한 달의 계획은 `QUERY /v1/plan-items`에 `{ "where": { "on": { "$gte": "2026-11-01", "$lte": "2026-11-30" } } }`다. 언젠가 목록과 추천은 같은 list에 `{ "where": { "placement": "someday" } }`다.
- QUERY는 safe이고 idempotent다 `[확인: https://www.rfc-editor.org/rfc/rfc10008.txt]`. idempotency key가 없고 다시 보내도 된다. 요청은 `Content-Type: application/json`, 모르는 형식은 415, 풀지 못하는 질의는 422다.
- QUERY 응답의 캐시: Cache API는 GET만 저장한다. service worker와 Workers cache는 QUERY 응답을 캐시하지 않고 응답은 `Cache-Control: no-store`다. offline에서 마지막으로 본 것은 TanStack Query 캐시가 맡는다(4.6). query key는 `[operation 이름, { where, sort, include }, { limit, cursor }]`다. service worker는 `/v1/*`를 route로 잡지 않는다(Workbox 7.4.1의 method 목록에 QUERY가 없다). 예외는 사진 bytes의 `GET`이다.
- 조건이 있는 읽기의 GET 판을 함께 두지 않는다. workerd, WebKit과 Chrome의 `fetch`, Effect 4.1.5(`HttpApiEndpoint.query`)가 QUERY를 통과시킨다(비공개 자료 `05-platform-and-sync` 6.3의 실험). 증분 0에서 dev Worker와 두 기기로 한 번 확인하고, 막히는 경로가 있으면 그 경로에만 GET을 더한다.

Worker 위의 edge.

- HTTP: `HttpRouter.toWebHandler`가 `Request → Response` 함수를 주고 Worker의 `fetch`가 부른다. 정적 SPA는 Workers static assets가 낸다. 이름에 해시가 있는 `/assets/*`는 1년 동안 다시 묻지 않게 하고(`apps/web/public/_headers`), 나머지 파일과 Worker가 내는 404에는 그 헤더가 붙지 않는다. schema 검증 실패는 failure envelope로 바꾼다(kino `apps/kino/src/http.ts`의 방식).
- MCP: Effect 4.1.5의 `McpServer.layerHttpRequestScoped`와 `McpProtocol.v2026_07_28`로 `/mcp`에 낸다. 그 revision은 session과 `initialize`를 없애 stateless다 `[확인: https://modelcontextprotocol.io/specification/2026-07-28/changelog]`. 요청마다 요청 scope에서 돌고 응답 뒤에 남는 fiber가 없다. 역방향 요청, 구독, session 종료는 이 층에 없고 나봄로그의 tool은 쓰지 않는다(비공개 자료 `05-platform-and-sync` 8.3, `04-effect-ecosystem` 7장). kino는 stdio와 `v2025_11_25`다(`kino/apps/kino/src/mcp.ts`).
- plugin마다 tool 하나에 `{ op, args }`를 받는 모양은 forca의 것이다. 팀 규칙에서는 아직 수정안이다(9장 결정 19). operation이 약 60개라 tool 7개가 agent의 목록을 덜 채운다 `[INFERENCE]`.
- 구현하지 않은 operation을 미리 선언하지 않는다(`kino/docs/agents/architecture-backend.md`).
- `/api/auth/*`는 spec 밖이다. better-auth의 handler를 그대로 붙인다(protocol이 OAuth다). 사진 bytes를 올리고 받는 operation은 spec에 있고 `surfaces`가 `http`뿐이다.

envelope와 failure.

- 성공 `{ ok: true, data, meta }`, 실패 `{ ok: false, error: { code, message, hint, retryable, field?, expected?, reason?, details? }, meta }`. 없는 값은 생략한다.
- code는 `<SUBJECT>_<CONDITION>`이고 condition이 CLI exit와 retryable을 정한다(`atip/spec/atip-1.md` 7.2). HTTP status는 condition에서 나오지 않는다. edge의 code → status 표 하나에서 나온다(`apps/api/src/edge-http/status.ts`). 같은 `REQUIRED`라도 `AUTH_REQUIRED`는 401이고 빠진 입력은 400이며, core code(`OPERATION_REUSED`, `INTERNAL`)에는 condition이 없기 때문이다. 표의 키는 failure registry의 code 전체라서 빠지면 compile되지 않는다. agent-memory가 같은 표를 쓴다(`agent-memory/src/http/errors.ts`의 `CODES`).
- failure registry는 data다. `defineError`가 code의 문법과 condition을 module load 때 검사한다(`atip/approaches/typescript.md` 3.1). tagged error → code 대응은 `Match.valueTags`로 써서 빠지면 compile되지 않는다(`agent-memory/src/http/errors.ts`).

표 데이터는 [4.2 오류 코드와 HTTP·outbox 대응](architecture-tables.gen.md#failure-code-r01)(12행)에 있다.

outbox는 HTTP status가 아니라 envelope의 `retryable`과 code로 가른다. 429여도 `retryable: false`면 거절이다.

idempotency key의 계약(제안). 세 표면에 같다. [0003](adr/0003-one-declaration-three-surfaces.md) 결정 10과 같은 내용이다.

표 데이터는 [4.2 멱등성 키 규칙](architecture-tables.gen.md#idempotency-r01)(6행)에 있다.

- 순서: 형식과 앞선 시각 → 저장된 기록 조회(있으면 저장된 결과나 `OPERATION_REUSED`) → 기록이 없고 89일보다 오래됐으면 `OPERATION_EXPIRED` → 실행. 기록이 남아 있는 동안에는 오래된 key도 저장된 결과를 받는다.
- 만료가 보존보다 하루 짧은 이유: 시계가 24시간까지 앞선 기기의 key는 실제보다 하루 젊어 보인다. 기록이 90일에 지워진 뒤 그 key가 다시 오면 89일의 문턱이 먼저 걸러 다시 실행하지 않는다. 앞선 쪽의 허용(24시간)과 두 기간의 차이(하루)를 같게 둔다.
- 시계가 뒤진 기기: 89일 넘게 뒤졌으면 새 command가 모두 `OPERATION_EXPIRED`가 된다. 조용히 사라지지 않고 "반영하지 못한 기록"에 이유와 함께 보인다. 그보다 적게 뒤진 것은 해가 없다.
- `OPERATION_EXPIRED`는 나봄로그의 code이고 condition이 atip의 `EXPIRED`다(exit 2, retryable 아님. `atip/spec/atip-1.md` 7.2). atip은 key를 문서에 적은 보존 기간 뒤에 다시 쓰지 말라고 한다(같은 문서 12.4). 그 기간이 89일이다.

버전: operation의 출력은 `schemaVersion` `<major>.<minor>`를 갖는다. 필드 추가는 minor다. 뜻이 바뀌는 변경은 새 operation 이름으로 한다. 옛 이름을 호환용으로 남기지 않는다. 옛 client는 `CLIENT_UNSUPPORTED`로 거절하고 갱신을 안내한다(`agent-memory/src/http/errors.ts`의 같은 code. journey의 "하위호환·shim을 두지 않는다").

### 4.3 기록: journal과 projection

이론. "모든 변경은 기록으로 남는다"(비공개 자료 `00-synthesis` 6절의 불변식 가운데 마지막)를 이력 표를 따로 쓰는 것으로 지키면, 빠뜨린 변경이 생겨도 아무도 모른다. 변경 자체를 기록원본으로 삼으면 빠뜨릴 수 없다. agent-memory가 같은 구조다: 모든 쓰기는 journal의 항목이고 읽는 표는 그 projection이며, 쓰기 때의 fold와 밤마다의 전체 재생이 같은 행을 내야 한다(`agent-memory/src/domain/{journal,projection}.ts`).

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

표 데이터는 [4.3 journal과 projection 보장](architecture-tables.gen.md#journal-guar-r01)(5행)에 있다.

projection은 켠 plugin의 event에서 모르는 `type`을 만나면 건너뛰지 않고 실패한다. 조용히 틀리지 않기 위해서다. 꺼진 plugin의 event(`type`의 첫 마디가 setup에 없는 것)는 접지 않고 그대로 둔다(4.1).

세부: event-driven 구조. journey가 말한 EDA는 이 순서다. 사실을 먼저 commit하고, 반응은 commit된 사실에서 시작한다. 쓰는 쪽은 누가 읽는지 모른다. broker와 Queues는 없다. 순서 있는 journal 표가 log이고, 읽는 쪽이 자기 위치(`seq`)를 든다. 새 인프라는 없고 이미 있는 것을 이 이름으로 묶었다.

journal event는 또뚱이의 기록이다(`schedule`, `routine`, `record`, 가져오기). 운영 사실은 "제보를 받았다", "내보내기를 요청했다", "사진을 올렸다"이고 평범한 표의 행이다. 운영 사실은 journal에 넣지 않는다(전략의 선택 적용).

표 데이터는 [4.3 commit된 사실과 반응](architecture-tables.gen.md#event-react-r01)(8행)에 있다.

- event 목록은 계약이다. `type`, payload Schema, `schemaVersion`은 plugin의 `events` 기여이고 내보내기 번들로 밖에 나간다. 주인은 그 plugin이고 더하기만 한다.
- 받지 못한 것이 쌓이는 곳은 둘이다. 기기에서는 "반영하지 못한 기록", 서버에서는 실패로 남은 작업 행이다. 둘 다 사람이 볼 수 있다.
- plugin이 다른 plugin의 event에 반응하는 구독은 v1에 없다. 필요해지면 plugin 계약에 `consumes` 칸(받는 `type`, 처리하지 못한 event를 어떻게 할지)을 더하고, 받는 쪽이 처리한 event id를 자기 변경과 같은 batch에 적는다(`effectrum/docs/design/kernel.md`의 Event 계약에 있는 소비 규칙). 그때도 journal을 `seq`로 읽고 broker를 들이지 않는다.

### 4.4 도메인 모델

이론. 표준에는 "미룸" 상태가 없다. iCalendar와 JSCalendar는 옮김을 날짜 변경과 관계로만 표현하고, 회차 하나의 변경은 "규칙이 만든 원래 날짜"를 키로 하는 override로 표현한다. 계획 대 실적을 재는 분야(SAP, Jira, 제조업)는 분모를 계획한 시점에 고정하고 뒤늦게 한 일을 따로 센다. 근거는 비공개 자료 `03-models-and-interop`의 종합 1–19다.

**전략.**

- 미룸은 상태가 아니라 link다. 원래 자리는 그대로 두고, link를 달고, 목적지에 새 항목을 만든다.
- 반복은 규칙(계획)과 회차 결과를 나눈다. 회차는 저장하지 않고 펼친다.
- 쉬는 날은 "회차 없음"이다. "안함"(회차가 있었는데 하지 않음)과 data에서 다르다.
- 날짜는 "하려고 계획한 날"이고 마감이 아니다. 언젠가는 날짜 null이 아니라 명시적 배치다.
- domain은 시계를 읽지 않는다. "오늘"이 필요한 command는 입력으로 날짜를 받는다.
- 지표는 `packages/domain`의 순수 함수이고 서버와 웹이 같은 함수를 쓴다.

세부: bounded context와 aggregate. plugin 하나가 bounded context 하나다. 낱말은 context 안에서만 뜻을 갖는다(`schedule`의 회차와 `routine`의 회차는 다른 type이다). aggregate는 불변식을 지키는 가장 작은 덩어리이고 command의 `decide`가 그 안에서 판단한다.

표 데이터는 [4.4 도메인 aggregate와 불변식](architecture-tables.gen.md#aggregate-r01)(11행)에 있다.

- 한 command는 한 context 안에서 한 사람의 aggregate 여럿을 batch 하나로 바꿀 수 있다. 회차를 옮기면 반복의 override와 chain이 함께 바뀐다. 순서와 원자성의 단위가 사람(route)이기 때문이다. context 둘을 함께 바꾸는 command는 없다.
- context 사이의 관계: `account`는 principal을 낸다(상류). `insight`와 `data`는 slot으로 받은 것만 읽는다(하류). 바깥의 모델(better-auth의 user, GitHub의 issue, iCalendar)은 adapter가 옮기고 domain에 들어오지 않는다.
- aggregate마다 `decide(state, command)`가 event나 거절(`Result`)을 내고 `evolve(state, event)`가 다음 상태를 낸다. 둘 다 `packages/domain/src/<plugin>/`의 순수 함수다.
- 낱말은 화면과 code가 같다: 함 `done`, 안함 `open`, 미룸 `postponed` link, 언젠가 `someday`, 회차 `occurrence`, 스티커 `sticker`, 쉬는 날 `rest`, 보너스 `early`와 `more`.

**세부: 값.**

표 데이터는 [4.4 일정 상태 값](architecture-tables.gen.md#item-status-r01)(5행)에 있다.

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
- **회차를 옮기면** 목적지에 단건 항목이 생긴다. 언젠가로 옮긴 회차는 반복에서 떨어진 독립 항목이다. 규칙을 바꿔도 독립 항목은 바뀌지 않는다. chain은 이어져 있어서 원래 회차로 미룸 취소를 할 수 있다.
- **언젠가.** 배치가 `someday`인 항목의 목록이다. 오늘 화면과 지표에 들어가지 않는다. 나가는 길은 날짜로 올리기(`promoted` link)와 버리기 둘이다.
- **추천.** 저장하는 상태가 없다. 언젠가 목록에서 기다리는 항목을 돌려주는 query다. 카드를 닫은 것은 기기의 보기 설정이고 event가 아니다(`docs/design/decisions.md`의 "추천" 결정: 닫아도 흔적을 남기지 않는다).

**세부: 루틴(`routine`).**

- 루틴: `{ id, name(8자 이하), color, order, dayRules: [{ from, days(요일 집합) }], archivedFrom? }`. 요일에는 적용일이 붙은 이력이 있다. 어느 날의 요일(`plannedDays`)은 `from`이 그날이거나 그 이전인 항목 가운데 마지막 것이다. 이름과 색에는 이력이 없다.
- 쉬는 기간: `{ id, from, to, routines, reviewOn? }`. 하루 쉼은 길이 1인 기간이다. 오늘부터만 정하고 스티커가 붙은 날은 포함하지 못한다.
- 루틴의 회차 = 그날에 적용되는 요일에 드는 날에서 쉬는 기간에 드는 날을 뺀 것이다. 회차는 루틴을 만든 날부터 생기고 `archivedFrom`부터는 없다.
- 변경의 경계(승인된 brief `.canon/changes/routine-manage/brief.md`): 요일 변경, 보관, 쉬기 끝내기는 오늘부터 적용된다. 오늘 그 루틴의 스티커가 있으면 내일부터 적용된다. 그래서 오늘의 회차 수가 붙인 스티커 수보다 작아지지 않고, 지난 회차와 지난 루틴 성취는 바뀌지 않는다. 적용일은 domain 함수 하나가 정하고 event에 적힌다([0006](adr/0006-plan-model.md) 결정 15–16).
- 스티커: `{ id, routineId, on }`. 요일 있는 루틴은 회차인 날에만, 요일 없는 루틴(`days`가 빈 목록, D68)은 와 있는 어느 날에나 붙는다(`isMarkableDay`). 요일 없는 루틴은 회차가 없고 만든 날 이전에도 붙는다(첫 요일 규칙이 만든 날 앞으로 이어진다). 앞날은 어느 루틴도 거절한다. 종류(`kind`)는 없어졌다(D68, `더 해냄` 폐지): D1 `stickers.kind` 열은 남아 있지만 읽지 않고 새 행에는 고정 값을 쓰며, 옛 사건의 `kind`는 읽고 버린다. 열을 지우는 정리는 따로 한다.

세부: 스티커 보기. 달력이 읽는 스티커는 세 원천의 합이다. 일정의 함(카테고리 색), 루틴 스티커(`planned`), 보너스(`early`: 계획한 날보다 먼저 한 일정). `early`는 실제로 한 날(`doneOn`)에, `more`는 스티커를 붙인 날(`on`)에 붙는다. 보너스는 모양이 다르고 분모에 들어가지 않는다.

세부: 하루 기록(`record`). 키는 `LocalDate`다.

표 데이터는 [4.4 날짜와 시각 필드 규칙](architecture-tables.gen.md#time-field-r01)(3행)에 있다.

- 감정 목록은 첫 로그인 때 14종(프로토타입의 8종과 D109의 6종)으로 시작한다. 바꾸지 않은 기본 감정은 줄로 저장하지 않고 도메인이 자리를 정한다: 처음 여덟은 1~8, 뒤의 여섯은 다른 감정이 차지하지 않은 첫 자리들이라 그 전에 있던 모든 감정 뒤에 선다(`emotionsOf`). 추가, 이름·이모지 변경, 숨기기, 순서 변경이 event다. 숨긴 감정으로 남긴 지난 기록은 그대로 보인다.
- "기록한 날"은 그날에 지금 남아 있는 것이 하나라도 있는 날이다(감정, 한 줄, 일기, 사진, 스티커, 함). 감정을 눌렀다 해제한 날은 journal에는 남고 기록한 날은 아니다.

세부: 실제 날짜와 기록 시각. 일요일에 금요일 운동을 표시하면 `occurredAt`은 금요일, `recordedAt`은 일요일이다. 지표는 `occurredAt`과 `doneOn`으로 센다. 그래서 31일에 하고 1일에 표시한 일은 31일이 속한 달에 들어간다.

세부: 지표. 일찍 해냄은 날짜 있는 항목이나 회차의 `doneOn`이 계획한 날보다 앞선 것이다. `P(기간, asOf)`는 그 기간에 계획된 날짜 있는 항목과 회차 가운데 계획한 날이 `asOf`이거나 그 이전인 것에서, 옮겨 나간 것, 제외한 회차, 일찍 해낸 것을 뺀 집합이다. 화면은 `asOf`에 오늘을 넣는다. 그래서 오늘 계획한 일은 아직 안함이어도 분모에 든다(`docs/design/decisions.md`의 "이번 달 숫자의 범위" 결정). 일찍 해낸 일은 보너스 스티커로만 세고 분모에 넣지 않는다. 계획한 날이 와도 분모에 돌아오지 않는다(같은 문서의 "일찍 해낸 일과 분모" 결정. 이 문서의 앞 판에서는 가정이었다). 일찍 해낸 일을 안함으로 되돌리면 그 일은 계획한 날의 분모로 돌아온다.

표 데이터는 [4.4 지표 정의](architecture-tables.gen.md#metric-r01)(8행)에 있다.

화면의 기본 표기는 개수다("계획한 일 12개 중 10개 해냄 · 다시 챙긴 일 2 · 보너스 스티커 3").

- 달력 아래 한 줄, 성장 탭, 이 달의 한 장은 같은 함수에 같은 `asOf`(오늘)를 넣어 얻는다. 화면마다 따로 세지 않으므로 세 곳의 숫자가 늘 같다.
- 이 달의 한 장은 저장하지 않고 열 때마다 계산한다. 달이 끝난 뒤에 남긴 기록도 그 달의 한 장에 반영된다(`docs/design/decisions.md`의 "이 달의 한 장과 늦은 기록" 결정). 지난 달은 달 전체가 `asOf` 안에 든다.
- 한 장 맨 아래의 "이번 달도 초록해."는 실적과 상관없이 나온다(같은 문서의 "'초록해' 위치" 결정). 그래서 `insight`의 출력에는 "모두 해냈다" 같은 판정 값을 두지 않는다(제안). 판정 값이 있으면 화면이 계획을 평가하는 문구를 달기 쉽다.
- 미뤘다가 계획한 날보다 앞서 해낸 일은 다시 챙긴 일과 보너스 스티커에 모두 센다(승인된 brief `.canon/changes/month-banner/brief.md`). 그 일은 일찍 해낸 일이라 `P`에는 들지 않는다.

### 4.5 저장: D1과 drizzle

이론. journey의 "durable"은 "받은 일은 잃지 않는다"는 성질이다. journey가 이 해석을 확인했고 Durable Object도 써도 된다고 했다(2026-11-25. 지정). effectrum은 그 성질을 `durability` guarantee로 적고 규모를 profile로 적는다: T0은 한 process에 아무것도 durable하지 않고, T1은 한 node에 durable store다. 작은 앱은 adapter와 topology가 단순할 뿐 계약은 단순하지 않다(`effectrum/docs/design/scale.md`). 나봄로그는 Cloudflare 위의 T1이다. 배포에서는 in-memory adapter를 거절하고, published port는 처음부터 `Call`(idempotency key), `Outcome`, `Page`를 갖는다.

**전략.**

- 기록원본은 D1 하나다(제안). journey의 조건은 "db 가 확실하지 않으면. neon 을 쓸까해."이다. 앞 판이 확인하지 못했던 것들(batch의 원자성, 유일 제약 충돌, trigger, drizzle `toSQL()`의 bind)은 로컬 workerd의 D1 실험에서 모두 동작했다(비공개 자료 `05-platform-and-sync` 1.1의 실험. 이 세션에서 다시 돌리지 않았다). 불확실이 풀렸으므로 D1을 유지한다. 원격 D1에서의 확인은 증분 0에 남는다.
- B안은 Neon(Postgres) + Hyperdrive다. Hyperdrive는 journey의 말이 아니라 Workers에서 Postgres에 닿는 길로 조사가 고른 것이다. Supabase는 후보가 아니다(journey: "그냥 pg 가 아니여서"). 전환 조건과 바뀌는 것은 세부의 표에 있다.
- Durable Object는 허용된 선택지다(journey). 지금은 쓸 이유가 없다. 한 사람의 쓰기를 직렬화하는 일은 D1의 유일 제약 재시도로 되고, 열린 기기에 변경을 밀어 주는 일은 요구되지 않았다. 쓰게 되면 저장이 아니라 상태 없는 hint 채널이 먼저다: 사람별 객체가 WebSocket을 쥐고 command 성공 뒤 head를 민다. 정본은 D1 그대로다([0016](adr/0016-runtime-and-alternatives.md)).
- route(사람) 안에서만 순서와 원자성을 약속한다. 나중에 사용자별 Durable Object나 DB로 옮기면 같은 port의 adapter만 바꾼다.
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

표 데이터는 [4.5 D1 표 무리와 drizzle schema](architecture-tables.gen.md#table-group-r01)(4행)에 있다.

- event의 payload는 JSON text 열이다. 쓸 때 domain Schema로 encode하고 읽을 때 `Schema.fromJsonString`으로 decode한다. 표의 열은 찾는 데 쓰는 것만 둔다(`owner`, `seq`, `module`, `type`, `occurred_at`, `recorded_at`).
- projection 표는 버려도 된다. journal에서 다시 만든다.
- 도메인 표는 `auth_user.id`를 값으로만 들고 foreign key를 걸지 않는다. 인증을 바꿔도 도메인 표를 옮기지 않는다.
- driver는 하나다: D1(`drizzle-orm/effect-d1`, drizzle 1.0.0-rc.6). test도 workerd의 D1에서 돈다. `vp dev`가 쓰는 것과 같은 workerd다(4.13). 앞 판의 시험용 bun:sqlite driver는 두지 않는다. 같은 SQL을 두 engine에서 돌릴 이유가 없어졌다. Durable Object로 옮기게 되면 `drizzle-orm/effect-sqlite-do`가 그때의 driver다.
- "여러 문장을 한 번에 원자적으로"는 adapter 안의 함수 하나(`commit`)에 있다. drizzle의 `effect-d1`에는 `batch`가 없고 그 `transaction`은 D1이 지원하지 않는 `withTransaction`을 부른다. `@effect/sql-d1` 4.1.5의 `D1Client.batch(statements)`가 원자적 D1 batch를 낸다(비공개 자료 `04-effect-ecosystem` 5장, `05-platform-and-sync` 1.1이 package 소스에서 확인). `commit`은 그것을 쓴다(제안). drizzle의 `toSQL()`이 낸 `{ sql, params }`를 `D1Client.batch`의 statement로 넘기는 방법은 확인되지 않았다. 안 되면 `commit`이 D1 binding의 `prepare(sql).bind(...params)`와 `batch()`를 직접 부른다. 이 길은 실험으로 확인됐다. 둘 중 하나만 둔다.
- D1의 제약 가운데 설계에 닿는 것(비공개 자료 `05-platform-and-sync` 1.1의 표와 실험).

표 데이터는 [4.5 D1 제약과 닿는 곳](architecture-tables.gen.md#d1-limit-r01)(5행)에 있다.

- trigger는 경계가 아니라 안전망이다. binding을 가진 코드는 `DROP TRIGGER`를 할 수 있다. 버그와 실수를 막고 악의는 막지 못한다. Postgres는 role의 권한으로 경계를 만든다.
- B안: Neon(Postgres) + Hyperdrive.

표 데이터는 [4.5 D1과 Neon + Hyperdrive 비교](architecture-tables.gen.md#storage-cmp-r01)(7행)에 있다.

전환 조건(하나라도): 증분 0의 원격 확인에서 batch의 원자성, trigger, migration 가운데 하나가 로컬과 다르다. 사람 사이를 가로지르는 트랜잭션이 필요해진다. 동시 쓰기 재시도가 하루 10회를 넘는다. 근거와 수치는 비공개 자료 `05-platform-and-sync` 1.2–1.3이 Neon과 Cloudflare 문서에서 확인했다. `@effect/sql-pg`와 drizzle의 Effect Postgres client가 Workers에서 도는지는 확인되지 않았다.

- `drizzle-kit push`는 쓰지 않는다. 적용된 migration은 고치지 않는다(`kino/docs/agents/architecture-backend.md`의 migration 규칙).

### 4.6 동기화와 오프라인

이론. 연결이 끊겨도 한 사람의 쓰기를 각각 한 번씩만 서버에 전한다. Replicache의 구조가 이 문제의 정석이다: client의 변경을 이름 있는 mutation으로 쌓아 순서대로 push하고, 서버가 다시 실행해 권위 상태를 만들고, 알림은 내용 없는 힌트다 `[확인: https://doc.replicache.dev/concepts/how-it-works]`. oqa의 CLI outbox가 같은 계약을 파일로 쓴다(`oqa/packages/application/src/ports/state-client.ts`의 머리 주석). journey가 가리킨 Linear sync engine 분석(팀의 비공개 study `33-sync-engine-crdt-ot`)도 같은 뼈대다: 서버가 주는 하나의 순서, 낙관적 적용, 재시작에도 남는 로컬 queue, client가 만든 id. 그 분석의 결론은 이 문제의 "충돌"이 갈라진 복사본이 아니라 오래된 화면이나 잃은 의도이고, 한 사람의 journal이 서버에서 직렬이면 CRDT가 답할 질문이 없다는 것이다(비공개 자료 `05-platform-and-sync` 5.1이 항목마다 맞춰 봤다. 이 세션에서 study를 직접 읽지는 않았다).

**전략.**

- 서버가 권위다. 저장되는 판정(옮김 chain, journal, 완료율)은 서버 use case가 한다. 기기는 낙관적으로 그릴 뿐이다.
- 로컬 우선 동기화 엔진(Replicache, Zero, LiveStore, CRDT)은 들이지 않는다(6장). effect-local은 같은 계약을 library로 낸 선례이고 참고만 한다. 서버가 SQL 트랜잭션에 기대어 D1에서 돌지 못하고, npm에 없고, peer가 `effect ~4.0.0`이다(비공개 자료 `04-effect-ecosystem` 3.7).
- 쓰기는 자체 outbox, 읽기는 TanStack Query 캐시의 영속화다. TanStack Query의 paused mutation 저장을 쓰기 대기열로 쓰지 않는다. outbox는 "기기에 쓴 뒤에만 화면이 받았다고 한다"를 지켜야 한다.
- 기기의 저장소는 Dexie(4.4.7)로 여는 IndexedDB DB이고 사람마다 하나다(`nabom:<쓴 사람의 id>`; journey가 허용했다. 채택은 제안). Dexie는 transaction, schema 버전과 upgrade, 구독(`liveQuery`)을 준다. 순서와 "거절된 것을 지우지 않는다"는 우리 계약이라 그대로 우리가 쓴다. Dexie Cloud는 쓰지 않는다. Effect의 `@effect/platform-browser` `IndexedDb*`도 후보였지만 unstable 표시가 붙어 있다(비공개 자료 `04-effect-ecosystem` 10장).
- outbox를 비우는 길은 하나다. Background Sync는 Android Chrome에 있고 iOS Safari에 없다 `[확인: MDN browser-compat-data의 SyncManager]`. Android에서만 쓰면 둘째 길이 생긴다. 어느 쪽에도 쓰지 않고, 앱이 열릴 때, 보일 때, online이 될 때 비운다.
- 코드는 하나다. 같은 service worker, outbox, manifest가 두 플랫폼에 올라간다. 플랫폼마다 다른 것은 설치 안내와 시험 절차뿐이다.

**세부.**

표 데이터는 [4.6 동기화 방향과 계약](architecture-tables.gen.md#sync-contract-r01)(6행)에 있다.

기기의 DB(사람마다 `nabom:<쓴 사람의 id>`, Dexie. 앱은 마지막으로 로그인한 사람의 것만 연다. 로그아웃은 그 DB를 지운다: 결정은 ADR 0008 결정 12).

표 데이터는 [4.6 기기 Dexie 저장소 표](architecture-tables.gen.md#client-table-r01)(4행)에 있다.

- 낙관적 갱신: 잦은 동작(함, 스티커, 감정)은 같은 domain 함수(`evolve`)로 캐시를 먼저 바꾼다. 서버의 답이 오면 캐시를 서버 것으로 바꾼다. 거절되면 낙관적 변경을 되돌리고 남은 대기 command를 다시 얹는다.
- 화면은 "아직 올리지 못한 기록 N개"를 늘 보인다(`outbox`와 `photos`의 수). OS에서 저장소를 비우면 캐시와 아직 보내지 않은 command만 잃는다.
- 오래된 캐시는 버린다(Linear에서 가져온 규칙. Linear는 28일 넘은 로컬 data를 초기화한다). 캐시의 계약 버전이 앱과 다르거나 30일 넘게 열지 않았고 `outbox`가 비어 있으면 `queryCache`를 지우고 서버에서 다시 읽는다. `outbox`, `rejected`, `photos`는 이 규칙으로 지우지 않는다.
- 쓰기 오류를 숨기지 않는다. `outbox`의 `put`이 실패하면(저장 공간 부족 포함) 그 자리에서 "기록하지 못했어요"를 보인다. Linear처럼 DB를 지우고 다시 시작하는 반응은 쓰지 않는다. 보내지 않은 기록이 거기 있다.
- 실패의 분류는 한 곳(`shared/outbox`)에서 한 번 한다: 닿지 않음(그대로 두고 다시), 다시 보낼 수 있음, 로그인 필요(멈춤), 거절(`rejected`로). 4.2의 failure 표가 그 대응이다.
- 앱 갱신(D82): 앱은 스스로 최신으로 바뀐다. 앱이 보일 때마다(그리고 열려 있으면 10분마다) 새 빌드를 찾고, 기다리는 새 service worker는 사람이 입력칸에 쓰거나 손가락을 대고 있지 않을 때 곧바로 켜져 화면을 다시 그린다(그렇지 않으면 입력이 끝나거나 앱이 뒤로 갈 때). 사진을 줄이는 중이거나 글·초안을 기기에 담는 중이면 앱이 뒤에 있어도 그 일이 끝난 다음에 켠다(쓰기는 끊지 않는다). 서버가 422 `CLIENT_UNSUPPORTED`로 옛 앱을 거절하면 기다리지 않고 바로 바꾼다. 보내지 않은 기록(`outbox`)과 초안은 IndexedDB에 저장하므로 다시 그려도 남는다. worker는 `clients.claim`을 하지 않는다(옛 빌드로 그린 화면에 새 파일을 내주지 않으려고 새 worker가 켜진 뒤 화면을 다시 그린다).

두 플랫폼의 차이(비공개 자료 `05-platform-and-sync` 4.1이 WebKit의 글, MDN browser-compat-data, Chromium 문서에서 확인).

표 데이터는 [4.6 iOS와 Android PWA 차이](architecture-tables.gen.md#pwa-platform-r01)(8행)에 있다.

PWA의 공통 결정.

표 데이터는 [4.6 PWA 결정](architecture-tables.gen.md#pwa-dec-r01)(7행)에 있다.

확인하지 못한 것: 설치한 앱에서 Google로 나갔다 돌아올 때 session cookie가 유지되는지(4.7의 절차로 두 기기에서 확인한다). 두 기기의 앱 안에서 QUERY가 나가는지(증분 0).

### 4.7 인증

이론. 로그인은 또뚱이가 가장 먼저 만나는 일이고 실패하면 아무것도 못 한다. 직접 만들 이유가 없는 영역이다. better-auth는 data와 보안을 가진 코드를 package로 두고 앱 코드에서 조립하는 방식이고(`effectrum/README.md`가 드는 예), journey 레포에 선례가 있다(`bard/apps/gateway/src/auth.ts`: `betterAuth` + `drizzleAdapter` + `bearer`).

**전략.**

- better-auth 1.7 + Google provider + 초대 allowlist(지정).
- better-auth의 type은 adapter module `account-better-auth` 밖으로 나오지 않는다. application은 kernel의 `Authenticator`·`Authorizer`와 `account/Sessions` port만 import한다.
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

표 데이터는 [4.7 인증 결정](architecture-tables.gen.md#auth-dec-r01)(11행)에 있다.

`Authorizer`의 규칙은 하나다. member는 자기 route의 resource만 다룬다. 운영자 method는 초대와 제보 관리뿐이고 다른 사람의 기록을 읽는 method는 없다.

설치한 앱에서의 로그인은 문서로 풀리지 않는다. iOS의 홈 화면 앱은 Safari와 저장소가 분리돼 있고, Google로 나갔다 돌아올 때 cookie가 어느 컨테이너에 남는지 1차 출처에서 찾지 못했다(비공개 자료 `05-platform-and-sync` 4.2). 그래서 증분 1에서 두 기기로 확인한다.

1. journey의 iPhone에서 dev Worker를 홈 화면에 추가하고 앱 안에서 로그인한다.
2. 앱을 완전히 닫았다가 다시 열어 session이 남는지 본다. 이틀 뒤에도 본다.
3. 또뚱이의 Android(Chrome이 설치한 앱)에서 같은 절차를 한다.
4. 한쪽이라도 실패하면 Google의 ID token을 받아 better-auth의 `idToken` 로그인으로 바꾼다(redirect가 없다). redirect 방식과 함께 두지 않고 교체한다.

### 4.8 사진

이론. 프로토타입은 사진을 원본 크기 그대로 localStorage에 넣어 저장이 조용히 실패했다. journey의 말은 "첨부할 수 있는 이미지 수는 당장은 제한하지말고. 대신 클라이언트에서 미리 압축해서 주거나 서버에서 압축하는 cloudflare 의 image 관련 기능을 쓰든 해야겠지."이다(2026-11-25). 둘 가운데 기기에서 압축하는 쪽을 고른다(제안). 서버가 원본을 받으면 위치 정보가 든 bytes가 서버를 지난다. Workers 무료 요금제의 CPU 10 ms로는 서버에서 다시 인코딩할 수도 없다 `[확인: https://developers.cloudflare.com/workers/platform/limits/]`.

**전략.**

- 하루에 붙이는 사진의 수에 한도가 없다(지정). 한 장의 크기에는 상한을 둔다(제안): 올라오는 사진은 장당 3 MB까지이고 넘으면 `PHOTO_TOO_LARGE`다. 기기가 줄인 결과는 그보다 작다.
- 기기에서 줄이고 JPEG 하나로 다시 인코딩한다. Safari의 canvas는 WebP를 인코딩하지 못한다(비공개 자료 `05-platform-and-sync` 3.1의 browser-compat-data).
- 다시 인코딩한 JPEG에서 EXIF를 비롯한 메타데이터 세그먼트를 제거한다. 서버는 EXIF가 남은 파일을 거절한다.
- 파일 입력은 `accept="image/*"`로 둔다. HEIC 원본이 넘어오면 웹 워커에서 libheif로 디코딩한다.
- bytes는 Worker를 거쳐 R2 binding으로 쓴다. presigned URL은 쓰지 않는다. R2 binding은 presigned URL을 만들지 못하고 S3 자격 증명이 따로 필요하다 `[확인: https://developers.cloudflare.com/r2/api/s3/presigned-urls/]`.
- Cloudflare Images는 B안이다(세부의 표).
- 위치·기기·날씨 같은 사진 메타는 저장하지 않는다.

**세부.**

1. 사진을 여러 장 고르면 즉시 파일 읽기를 시작한다. 웹 워커에서 ExifReader로 헤더를 읽고 긴 변 2048 px 본과 512 px 썸네일을 JPEG로 만든다. 전체 크기의 canvas는 만들지 않는다.
2. 사진 한 장을 줄일 때마다 기기 DB에 두 JPEG의 바이트와 붙이기 command를 함께 담는다. 연속된 사진의 파일을 Uppy XHR Upload로 최대 세 장씩 병렬 전송한다. `POST /v1/photos`의 multipart에는 장마다 `id`, `image`, `thumbnail`, 각 SHA-256을 싣는다. 기기에서 `id`를 만든다.
3. Worker가 크기를 보고, 앞부분에서 EXIF segment를 찾아 있으면 `PHOTO_INVALID`로 거절한다. 없으면 `Blobs.put(key, bytes, { sha256 })`으로 쓴다. key는 `u/<owner>/p/<photoId>/<variant>.jpg`다.
4. 묶음의 파일 업로드가 끝나면 성공한 사진부터 대기열 순서대로 `POST /v1/photos/{id}/attach`에 `{ day }`를 보내 고른 날에 붙인다. 붙이기가 반영되면 `record/PhotoAttached` event를 남기고 기기의 대기 파일을 지운다. 떼기는 `POST /v1/photos/{id}/detach`다. 파일 업로드와 command 쓰기 경합의 차이는 [ADR 0010](adr/0010-photo-pipeline.md)을 따른다.
5. 읽기는 `GET /v1/photos/{id}/image`와 `GET /v1/photos/{id}/thumbnail`이다. session과 주인을 확인하고 내보낸다. R2 bucket은 공개하지 않는다. 응답은 `Cache-Control: private, immutable`이고 service worker가 캐시한다. 그날의 사진과 순간 모음은 같은 list다: `QUERY /v1/photos`에 `{ "where": { "day": { "$gte": …, "$lte": … } } }`.

- 올렸지만 붙이지 않은 업로드는 24시간 뒤 Cron이 지운다.
- 뗀 사진의 bytes를 언제 지우는지는 journey가 정한다(9장 결정 7). event는 남는다.
- 여러 장일 때 달력과 "이 달의 한 장"이 어느 사진을 보이는지는 디자인이 정한다. 모델은 순서 있는 여러 장이다.

용량(추정. 장당 본과 thumbnail을 합쳐 1.2 MB, 두 사람).

표 데이터는 [4.8 사진 저장 용량 추정](architecture-tables.gen.md#photo-cap-r01)(3행)에 있다.

무료를 넘으면 GB-월 $0.015다 `[확인: https://developers.cloudflare.com/r2/pricing/]`. 100 GB를 두면 월 $1.35다. 장수를 제한하지 않아도 비용이 사진 한도를 정할 일은 없다.

B안: Cloudflare Images(비공개 자료 `05-platform-and-sync` 3.3이 Cloudflare 문서에서 확인).

표 데이터는 [4.8 기기 압축·Cloudflare Images](architecture-tables.gen.md#photo-cmp-r01)(4행)에 있다.

전환 조건: 두 플랫폼 가운데 하나에서 기기 압축이 서지 않는다(HEIC가 그대로 넘어오거나 큰 사진에서 죽는다). 그때 쓰기 경로를 Images로 바꾸고 기기 경로를 지운다. 둘을 함께 두지 않는다. 원본이 서버를 지나게 되므로 journey의 결정이 필요하다. 여러 크기나 다른 형식이 필요해지는 경우는 다르다. 그때는 R2의 JPEG를 읽는 쪽에서 변환한다.

확인하지 못한 것: iPhone에서 `accept`를 제한했을 때 HEIC가 JPEG로 오는지와 48 MP 사진이 죽지 않는지, Android Chrome에서 같은 경로가 도는지. 증분 5에서 두 기기로 확인한다.

### 4.9 제보

이론. 또뚱이가 쓰다가 바로 말하고, journey가 바로 고친다. 그러려면 제보가 journey가 이미 일하는 곳(GitHub issue)에 도착해야 한다. GitHub token이 기기에 있으면 안 된다. oqa에 같은 port와 adapter가 있다(`oqa/packages/application/src/ports/github.ts`, `oqa/packages/adapters/src/github-http/`).

**전략.**

- 제보는 서버 use case다. 기기는 `app/App`의 method를 부를 뿐이다.
- 받는 것과 GitHub에 올리는 것을 나눈다. 받으면 D1에 쓰고 `pending`으로 답한다. 올리는 일은 Workflows가 끝낸다. GitHub가 죽어도 제보는 받는다.
- GitHub 인증은 GitHub App이다(제안). GitHub 문서가 오래 가는 연동에는 App을 쓰라고 한다 `[확인: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens]`. issue가 journey 본인이 아니라 bot 이름으로 올라와 구분된다. installation token은 1시간짜리다. 버린 옵션은 6장.
- 자동 첨부에 기록 내용을 넣지 않는다.

**세부.**

표 데이터는 [4.9 제보 포함·제외 항목](architecture-tables.gen.md#feedback-scope-r01)(3행)에 있다.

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

이론. Day One의 내보내기는 `{ version, entries[] }`에 미디어를 따로 두는 가장 단순한 선례지만 snapshot뿐이라 이력이 없다. 나봄로그는 옮김 chain이 내보내기에서 사라지면 안 된다(비공개 자료 `03-models-and-interop` 종합 18).

**전략.**

- 정본은 JSON 번들이다: journal 전체와 현재 snapshot. 다시 가져오면 같은 상태가 된다.
- event는 CloudEvents 1.0 JSON 형식으로 내보낸다. 독자 형식을 만들지 않는다. kernel의 Event와 이름이 같지 않은 곳은 표 하나로 옮기고, 내보냈다 가져오면 같은 Event가 된다(아래).
- iCalendar는 상호운용용 보기다. 표준에 없는 뜻(미룸)은 `X-NABOM-*` 속성으로 남긴다.
- 가져오기는 미리보기 뒤에 한다. 덮어쓰지 않는다. 가져온 것도 event다.

**세부.**

표 데이터는 [4.10 백업 층](architecture-tables.gen.md#backup-layer-r01)(3행)에 있다.

- 번들: `{ format: "nabom-log/export/1", exportedAt, zone, owner, events[](CloudEvents), snapshot{…}, photos[{ id, date, sha256, file }] }`.
- kernel Event → CloudEvents 1.0. 확장 attribute 이름은 소문자와 숫자만 쓴다(spec의 MUST) `[확인: https://github.com/cloudevents/spec/blob/v1.0.2/cloudevents/spec.md]`.

표 데이터는 [4.10 Event와 CloudEvents](architecture-tables.gen.md#cloudevents-r01)(13행)에 있다.

- 가져올 때 route는 가져오는 사람이다. `nabomactor`가 번들의 `owner`를 가리키면 가져오는 사람으로 바꾼다. "kernel Event → CloudEvents → kernel Event가 같다"를 property test로 둔다.
- `.ics`: 계획 항목은 VTODO다. 반복은 `RRULE`(말일은 `BYMONTHDAY=-1`), 회차 override는 `RECURRENCE-ID`, chain은 `RELATED-TO;RELTYPE=NEXT`와 `FIRST`(RFC 9253), 옮김은 `X-NABOM-MOVED-TO`다. 함은 `STATUS:COMPLETED`, 안함은 `NEEDS-ACTION`이다. 안함을 `CANCELLED`로 쓰지 않는다. 언젠가 항목은 별도 파일로 낸다. 표준 도구가 날짜 없는 VTODO를 "매일 오늘에 걸리는 일"로 읽기 때문이다(RFC 5545 3.6.2).
- 가져오기: 번들을 올리면 서버가 미리보기를 주고(`committed: false`, `planDigest`), 그 digest로 다시 부르면 적용한다(atip 11.4–11.7의 파괴적 명령 규칙). 적용은 켠 plugin이 `Restorers` slot에 낸 `restore` command를 차례로 부르는 Workflow(`ApplyImport`)다. 각 호출의 idempotency key는 `<key>/<plugin>`이라 중간에 끊겨도 다시 하면 한 번만 들어간다.
- 미리보기와 결과는 개수로 말한다(승인된 brief `.canon/changes/backup-restore/brief.md`). 종류별로 더해질 개수와 날짜 범위, 같은 id라서 건너뛰는 `이미 있는 기록`의 수, `들어오지 않는 기록`의 이유별 수가 들어간다. 일정 제목과 일기 글은 싣지 않는다.
- 충돌하는 기록은 건너뛴다(`docs/design/decisions.md`의 "복원 충돌" 결정). 지금 기록과 충돌해 적용할 수 없는 event와 꺼진 plugin의 event는 `들어오지 않는 기록`으로 센다. 덮어쓰기와 합치기는 없다. 가져오기는 지금의 기록을 지우지 않고 더하기만 하며, 실시간 병합은 비목표다(2.4). 충돌 여부는 plugin의 `restore`가 정한다. event를 지금 상태에 얹었을 때 4.4의 불변식이 깨지면 그 event를 건너뛰고 이유의 code로 센다(제안).
- 번들의 `owner`가 가져오는 사람과 다르면 미리보기에 그 사실이 실리고 화면이 확인을 받은 뒤에만 적용한다. 적용하지 않은 미리보기는 7일 뒤 지운다. 한 사람의 가져오기는 한 번에 하나만 진행한다.
- 프로토타입의 백업 JSON을 읽는 가져오기는 증분 8에 넣지 않는다. 또뚱이의 프로토타입에 옮길 기록이 있다고 확인되면 한 번 쓰는 가져오기를 별도 change로 만든다(같은 문서의 "프로토타입 기록 이관" 결정).

### 4.11 프런트엔드

이론. 상태는 있어야 할 곳에 하나만 둔다. 같은 값이 두 곳에 있으면 어느 쪽이 맞는지 모른다. sprix가 이 원칙으로 상태마다 주인을 정했다(`pixel-forge/docs/research/effect-way/state-ownership.md`).

**전략.**

- 구조는 FSD다(app, pages, widgets, features, entities, shared). `ui/`는 그리기만 하고 조회와 command는 `model/` hook이 한다(`oqa/docs/agents/architecture-frontend.md`, `kino/docs/agents/architecture-frontend.md`).
- 상호작용 부품은 `shared/ui`에 둔다. 포커스, 키보드, 오버레이 격리는 Radix가 맡고 모양은 제품 토큰과 Tailwind로 정한다. 화면에서는 생 `<button>`, `<input>`과 `onClick` 대신 `shared/ui` 부품을 쓴다. `interaction-via-shared-ui`로 검사한다(3.3).
- 공개 npm의 `@journeykit/vivid-ui` 4.75.0을 CLI 검사에 쓴다([ADR 0011](adr/0011-frontend-state.md), D141). 화면 부품은 `shared/ui`에 두고 제품 토큰의 값을 유지한다. 감사 항목은 공개 CI의 고정 버전 설치·CLI 실행과 Android 전후 0픽셀 차이를 확인한 뒤 닫는다.
- 상태 library는 전역을 오염시키지 않는 범위에서 쓴다.

**세부.**

표 데이터는 [4.11 프런트엔드 상태 주인](architecture-tables.gen.md#fe-state-r01)(6행)에 있다.

- jotai는 journey 레포에 실제 쓰임이 없다(팀 관례 조사 7절. 비공개 자료). 그래서 역할을 좁게 잡았다: 화면이 닫히면 사라지는 값만. 증분 5 뒤에 쓰는 곳이 셋보다 적으면 뺀다.
- route는 파일 기반이다(`@tanstack/router-plugin`). search는 contract의 Schema로 검증하고, decode되지 않는 값은 버린다(oqa의 `web-urls.ts`).
- 움직임은 `motion/react`를 `shared/ui/motion`의 이름 있는 primitive로만 쓴다: 스티커 붙기, 화살표 그리기, sheet spring. `useReducedMotion`을 따른다. 움직임은 상태를 갖지 않고 입력을 막지 않는다.
- 문구는 메시지 카탈로그에만 있다. 카탈로그는 `apps/web/messages/ko/<group>.json`이고 한국어 하나다. 키는 평평한 snake_case다(`day_add`). Paraglide JS가 이것을 메시지 함수로 컴파일하고, 화면은 `shared/i18n`의 `m`으로 읽는다(`m.day_add()`). 승상이 문구를 나중에 바꾸기 쉽게 i18n 도구로 관리하라고 해서 정했다([0011](adr/0011-frontend-state.md) 결정 8, `docs/design/system/copy.md`). 컴파일한 폴더(`apps/web/src/shared/i18n/paraglide/`)는 생성물이라 커밋하지 않고, 컴파일러가 삼키는 오류는 `bun run i18n:check`가 막는다. UI는 스스로를 설명하지 않는다: 라벨만 두고, 문장은 상태나 실패에만 쓴다. 내부 상태 이름을 화면에 내지 않는다.
- 아직 보내지 않은 일정 쓰기는 읽은 결과 위에 덧그린다(`entities/plan-item/model/overlay.ts`). 덧그린 모습은 서버가 같은 쓰기로 만드는 모습과 같아야 한다. `apps/web/test/schedule-v3-rules.test.ts`가 쓰기를 mock 서버(도메인의 규칙 그대로)와 덧그림 양쪽에 하고 두 결과를 한 칸씩 견준다. 날짜 없는 할 일은 어느 날의 읽기에도, 어느 일정의 묶음에도 없으므로, 체크·딸리기·떼기·날짜에 놓기 쓰기는 누른 줄의 모습(`seen`)을 함께 들고 있고 덧그림만 그것을 읽는다(서버로는 가지 않는다). 딸린 할 일은 부모의 열쇠(사슬의 처음 일정, 반복은 `<반복>/<날>`)로 묻고 읽기 key에 서버가 쓰기에 돌려주는 범위 `schedule:children:<열쇠>`를 단다(`entities/plan-item/model/children.ts`). 날짜 없는 할 일을 체크해 오늘에 남긴 일은 하루 보기의 줄이지만 그날의 계획 숫자에는 들어가지 않고 보너스로만 센다.
- 첫 달(`docs/design/decisions.md`의 "첫 달의 동작" 결정, 승인된 brief `.canon/changes/onboarding-empty/brief.md`): 샘플 기록을 만들지 않는다. 새 계정에 서버가 넣는 것은 감정 목록 14종뿐이다(4.4). 처음 연 캘린더의 격자 아래에 `오늘 일정 추가`와 `기록 가져오기`를 라벨로만 두고 설명 문장은 쓰지 않는다. `기록 가져오기`가 가져오기(4.10)를 열기 때문에 이 화면은 증분 8에서 나온다(8장). "처음"은 일정, 루틴, 일기, 사진, 스티커가 하나도 없는 계정이라는 사실이다. 저장하는 상태가 아니고 onboarding을 마쳤다는 flag도 두지 않는다. 웹은 이미 있는 list operation을 `limit=1`로 읽어 판정한다(제안. 새 operation을 만들지 않는다).

### 4.12 관측, 비용, 개인 자료

이론. 혼자 운영하는 서비스에서 관측은 "무슨 일이 있었나"를 request id 하나로 따라갈 수 있으면 된다. 개인 자료를 수집하지 않는다는 원칙이 무엇을 남기지 않을지를 정한다.

**전략.**

- 로그는 Workers Logs에 요청마다 한 줄 JSON이다. 내용은 없다. Cloudflare가 자동으로 남기는 invocation log는 요청 URL을 담으므로 끈다(`observability.logs.invocation_logs: false`) `[확인: https://developers.cloudflare.com/workers/observability/logs/workers-logs/]`.
- trace는 끈다. 2026-12-01부터 로그와 trace가 수집 한도 하나를 나눠 쓰고 `[확인: https://developers.cloudflare.com/observability/pricing/]`, eevee의 Worker도 URL에 자격 증명이 섞인다는 이유로 껐다(`eevee/packages/deploy/workers/asc-review-webhook/wrangler.jsonc`).
- 무료 요금제로 시작하고 CPU를 잰다.

**세부.**

표 데이터는 [4.12 로그 포함·제외 항목](architecture-tables.gen.md#log-scope-r01)(3행)에 있다.

무료 한도와 예상 사용량(2026-11-24).

표 데이터는 [4.12 무료 한도와 두 사람 예상](architecture-tables.gen.md#free-tier-r01)(8행)에 있다.

출처: https://developers.cloudflare.com/workers/platform/pricing/ , https://developers.cloudflare.com/workers/platform/limits/ , https://developers.cloudflare.com/d1/platform/pricing/ , https://developers.cloudflare.com/d1/platform/limits/ , https://developers.cloudflare.com/r2/pricing/ , https://developers.cloudflare.com/workflows/reference/pricing/ , https://developers.cloudflare.com/workflows/reference/limits/ , https://developers.cloudflare.com/workers/observability/logs/workers-logs/ , https://developers.cloudflare.com/observability/pricing/

### 4.13 검사 장치

이론. journey가 든 실패 사례는 hexagonal을 파일 배치로만 하고 파일이 수천 줄이 된 것, oxfmt를 설정하지 않은 것이다(Main이 전달). 규칙은 검사가 있어야 규칙이고, 검사는 첫 커밋부터 켜야 끝에 기계적 분할이 몰리지 않는다.

전략. oqa의 검사 장치를 그대로 가져온다(지정). `bun run check` 한 명령이고 CI가 같은 명령을 돈다.

**세부.**

표 데이터는 [4.13 층별 검사 장치](architecture-tables.gen.md#check-tool-r01)(9행)에 있다.

- dependency-cruiser는 18.8부터 TypeScript 7.1의 native compiler를 읽는다. journey의 말("deps-cruiser 최신은 ts 7.1 beta 까지 지원해")대로다(비공개 자료 `05-platform-and-sync` 7.2가 release note에서 확인). 그래서 TypeScript를 7.1.0-beta로 맞추고, oqa가 쓰던 우회(TypeScript 5.9를 depcruise에만 준다)는 가져오지 않는다. 분석한 파일이 0개면 실패로 보는 검사는 둔다.
- 팀의 `pack-effect-ts`는 쓰지 않는다. 로컬에서는 사설 registry에서 설치되지만 GitHub-hosted runner는 그 registry에 닿지 못해서, 같은 규칙을 `.dependency-cruiser.cjs`와 `tools/arch-check`가 가진다. 둘을 함께 두지 않는다(9장 결정 5의 답).
- test는 또뚱이가 알아챌 동작(canon scenario), 프로토타입에서 실제로 겪은 결함(`docs/reverse-spec/prototype-analysis.md` §6), port의 conformance suite에 쓴다. test 이름에 canon scenario id를 넣는다(`oqa/docs/agents/testing.md`).
- test는 `vp test`로 돈다(vite-plus가 pin한 vitest 5.1.1과 `@effect/vitest` 4.1.5. 제안). 팀 관례 조사(비공개 자료)에서 본 레포의 다수는 `bun test`인데 그 이유가 `bun:sqlite` adapter였다. 나봄로그에는 그 adapter가 없다.
- SQL adapter의 conformance suite는 workerd의 D1에서 돈다. test가 miniflare로 D1을 띄우고 같은 schema와 migration을 적용한다. production의 D1과 같은지는 같은 suite를 원격에 돌려서 본다(8장 증분 0). `@cloudflare/vitest-pool-workers`는 쓰지 않는다. 0.23.0의 peer가 `vitest ^4.1.0`이라 vitest 5와 맞지 않는다. use case의 test는 port의 fake(`<Port>Memory`)로 돈다.
- 버전은 루트 `package.json`의 `catalog` 한 곳에 고정한다. 2026-11-25의 npm 기준이다(비공개 자료 `05-platform-and-sync` 7.1). 전체 표는 [0001](adr/0001-layers-and-lint.md)에 있다.

표 데이터는 [4.13 도구와 버전 고정](architecture-tables.gen.md#toolchain-r01)(9행)에 있다.

- 로컬의 workerd는 하나다(제안). `vp dev`, `cf`의 `--local`, test가 같은 판에서 돈다. `bun run check`의 한 단계가 lockfile에서 `miniflare`와 `workerd`가 한 판씩인지 본다. `cf`, `@cloudflare/vite-plugin`, `miniflare`는 함께 올린다([0001](adr/0001-layers-and-lint.md) 결정 8).
- Worker의 `compatibility_date`는 2026-11-17로 둔다(제안). workerd가 받는 날짜(지금 판은 1.20261217.1)를 넘지 않게 둔다. 조사의 실험에서 workerd 1.20260730.1은 2026-08-06까지 받고 더 뒤의 날짜를 거절했다(비공개 자료 `05-platform-and-sync` 7.1). 도구를 올렸다고 함께 올리지 않는다. 날짜는 운영 Worker의 동작을 바꾸므로 그것이 필요한 변경에서 따로 올린다.

### 4.14 계산과 Rust

이론. journey의 말은 "computational, mathematical한 부분은 rust로"다(1장의 원문. 지정). journey의 도구에서 Rust는 이미 그 자리에 있다. atip은 Rust crate(`atip`, `atip-check`, `atip-probe`)와 TypeScript 지침이 함께 있고(`atip/Cargo.toml`, `atip/crates/`, `atip/approaches/{rust,typescript}.md`), canon과 forca가 Rust다. 나봄로그에서 물을 것은 계산이 무거운 부분이 있는가다.

전략. 지금은 없다고 판단한다(제안). v1의 계산은 `packages/domain`의 TypeScript 순수 함수다. 재지 않고 Rust를 들이지 않는다.

**세부.**

표 데이터는 [4.14 Rust 전환 후보와 조건](architecture-tables.gen.md#rust-cand-r01)(6행)에 있다.

- 옮길 때의 모양: Rust를 WebAssembly로 빌드해 Worker와 웹이 같은 module을 싣는다. Workers는 Wasm을 실행한다. thread는 없고 Wasm을 실으면 Worker가 커진다 `[확인: https://developers.cloudflare.com/workers/runtime-apis/webassembly/]`.
- 치르는 것: 두 번째 toolchain, Worker와 웹 shell의 크기, 경계에서 값을 옮기는 비용. 그래서 재서 조건에 닿은 함수 하나만 옮긴다.
- 옮길 수 있게 지금 지키는 것: domain의 계산 함수는 Effect도 service도 쓰지 않고 평범한 값을 받아 평범한 값을 낸다(3.3의 domain 규칙). 함수마다 property test가 있다. 옮긴 뒤에는 같은 test를 Rust 구현에 돌린다. 한 함수에 구현 둘을 함께 두지 않는다.
- 재는 곳: 증분 0(Effect와 envelope의 CPU), 증분 6(지표), 증분 8(재생).

## 5. 선례와 표준

### 5.1 내부 선례: 무엇을 어떻게 상속하나

표 데이터는 [5.1 내부 선례 상속](architecture-tables.gen.md#int-prec-r01)(21행)에 있다.

팀 관례 조사(비공개 자료)는 better-auth를 "못 찾음"이라 적었다. bard가 그 조사의 대상 밖이었기 때문이다.

### 5.2 외부 선례

표 데이터는 [5.2 외부 선례](architecture-tables.gen.md#ext-prec-r01)(21행)에 있다.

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

표 데이터는 [5.3 외부 표준 결정](architecture-tables.gen.md#ext-std-r01)(13행)에 있다.

### 5.4 가져오지 않는 것

표 데이터는 [5.4 가져오지 않는 것](architecture-tables.gen.md#not-adopted-r01)(12행)에 있다.

## 6. 버린 옵션

버린 것을 한곳에 모았다. 각 ADR에도 같은 표가 있다.

표 데이터는 [6. 버린 옵션](architecture-tables.gen.md#rejected-opt-r01)(31행)에 있다.

## 7. 품질

### 7.1 실패와 복구

표 데이터는 [7.1 실패와 복구](architecture-tables.gen.md#failure-mode-r01)(15행)에 있다.

시간 제한: 웹의 요청 10초, GitHub 호출 10초, R2 쓰기 30초. 재시도는 1초부터 두 배씩 최대 5분, jitter를 넣는다.

### 7.2 늘리기

예: "매주 반복"을 더한다. (1) `.canon/changes/weekly-repeat/brief.md`를 승인받는다. (2) `packages/domain/src/schedule/recurrence/kinds/weekly.ts`가 규칙 종류 interface를 구현하고 registry에 한 줄을 더한다. 규칙의 합집합에 `{ freq: "weekly", byDay }`를 더하면 registry에 항목이 없어 compile되지 않는다. (3) `data-ics` adapter의 규칙 → `RRULE` 표에 한 줄. (4) 웹의 반복 추가 화면에 선택지 하나. kernel, event envelope, 다른 module, 표 schema는 바뀌지 않는다(규칙은 event의 payload와 `series.rule` JSON 열에 있다).

예: 제3자가 붙는다. MCP client는 `/mcp`의 `schedule` tool에 `{ op: "plan-items.create", args }`를 보낸다. HTTP client는 collection의 이름만 알면 `GET /v1/plan-items`와 `QUERY /v1/plan-items`를 부른다. 캘린더 앱은 내보낸 `.ics`를 가져온다. 다른 구현은 `/v1/operations`에서 operation 목록과 Schema를 읽어 자기 표면을 만든다. 넷 다 내부를 읽지 않는다.

### 7.3 바꾸기

표 데이터는 [7.3 결정의 되돌리기 난이도](architecture-tables.gen.md#reversibility-r01)(9행)에 있다.

### 7.4 떼어 놓기

- 공유 상태는 D1 하나다. better-auth의 표(`auth_*`)와 도메인 표를 이름으로 나누고 foreign key를 걸지 않는다.
- 웹이 domain의 순수 함수를 쓴다. 의도한 결합이다. offline에서 같은 숫자를 내야 한다. 저장되는 판정은 서버의 것이다.
- GitHub 호출과 내보내기는 요청 경로 밖(Workflows)이다. 로그인만 Google에 바로 기댄다.
- 따로 실패하는 것: GitHub가 죽어도 기록은 된다. R2가 죽어도 글 기록은 된다. D1이 죽으면 읽기는 캐시, 쓰기는 outbox다.

## 8. 적용 순서

증분마다 쓸 수 있는 것을 내고 시스템을 동작하는 상태로 둔다. 확인은 두 기기에서 한다: Android(Chrome)에 PWA로 설치한 또뚱이의 상태, iOS(Safari)에 설치한 journey의 상태.

표 데이터는 [8. 적용 증분 순서](architecture-tables.gen.md#increment-r01)(10행)에 있다.

- 제보를 두 번째에 둔 이유: 또뚱이가 쓰기 시작하는 날부터 말할 길이 있어야 한다.
- 되돌리기: 증분마다 Worker 버전을 되돌린다. event 종류를 더한 증분을 되돌리면 옛 코드가 모르는 event가 journal에 남는다. projection은 모르는 종류에서 실패하므로, 그런 되돌리기는 하지 않고 앞으로 고친다.

## 9. 위험과 열린 결정

### 9.1 journey가 정할 것

가정이 맨 위다(3, 그리고 1에 남은 해석 둘). 1과 2는 journey의 원문으로 지정이 됐다. 12, 13, 14, 18은 `docs/design/decisions.md`에서 결정됐다. journey가 세부 질문을 UX·서비스 디자인 관점에서 정하라고 위임한 결정이다(그 문서의 머리말). 번호는 문서의 다른 곳이 가리키는 이름이라 바꾸지 않았다. 19–22는 2026-11-25의 갱신에서 생겼다. 내 추천은 "제안"이다.

표 데이터는 [9.1 journey가 정할 결정](architecture-tables.gen.md#open-dec-r01)(22행)에 있다.

### 9.2 위험

표 데이터는 [9.2 위험과 대응](architecture-tables.gen.md#risk-r01)(15행)에 있다.

## 10. ADR 색인

표 데이터는 [10. ADR 색인](architecture-tables.gen.md#adr-r01)(16행)에 있다.
