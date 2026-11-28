# 뼈대: 모노레포, 검사 장치, 빈 Worker, 첫 계약 method

Source: `docs/architecture/architecture.md` 8장 증분 0, ADR 0001–0003·0007, `docs/research/05-platform-and-sync.md` 7장.

## Intent

레포에는 설계 문서만 있고 코드가 없다. 기능 전에 journey의 다른 레포와 같은 구조와 검사 장치가 서야 한다. 검사를 늦게 켜면 마지막에 기계적 분할이 몰린다. 설계의 큰 위험인 Worker CPU, D1 batch와 trigger, QUERY 메소드도 아직 재지 않았다.

## Desired outcome

- 모노레포가 설계의 package 레이어로 서 있다.
- 의존성은 최신 버전표대로 catalog 한 곳에 고정돼 있다.
- ==**`bun run check`가 모든 검사를 돌리고, 위반을 심으면 각 검사가 실패한다.**==
- dev Worker가 배포돼 있고, operation 하나가 HTTP와 CLI에서 같은 envelope으로 답한다.
- 위험 세 가지의 측정 결과가 남아 있다.

## User flow

1. F1 개발자가 레포를 받는다 → `bun run check`를 돌린다 → 모든 검사가 통과한다.
2. F2 개발자가 위반을 심는다 → `bun run check:seeded`를 돌린다 → 심은 위반마다 검사가 실패한다.
3. F3 누구나 dev Worker를 부른다 → `GET /v1/status`를 보낸다 → ==**atip envelope으로 상태가 온다.**==
4. F4 개발자가 CLI를 쓴다 → `nabom status --json`을 돌린다 → F3과 같은 envelope이 온다.
5. F5 개발자가 조건 목록을 원한다 → `QUERY /v1/{collection}`에 조건을 보낸다 → 맞는 항목만 온다.
6. F6 개발자가 plugin을 고른다 → setup에서 plugin 하나를 뺀다 → 그 route와 명령이 사라진다.

## Step detail

### F1 도구와 검사

- ==**도구는 Bun, vite-plus, TypeScript 7.1.0-beta다.**== 검사 보조로 @effect/tsgo와 dependency-cruiser 18.8 이상을 쓴다.
- 라이브러리는 Effect 4.1.5, drizzle 1.0.0-rc.6, wrangler, Cloudflare Vite plugin이다.
- 검사는 타입, oxlint, oxfmt, 600줄 제한, 의존 방향, 아키텍처 규칙이다.

### F2 위반 심기

- 검사 장치는 oshiz-qa와 같다: dependency-cruiser 규칙, `tools/arch-check`, `check:seeded`.
- `@kantoregion/pack-effect-ts`는 인트라넷 레지스트리에서 설치되면 쓴다. 안 되면 팩 없이 나머지로 같은 규칙을 검사한다.

### F3 HTTP 표면

- contract의 operation 정의 하나에서 HTTP route를 만든다.
- envelope과 에러 코드는 atip 1.6이다.

### F4 CLI 표면

- 같은 operation 정의에서 CLI 명령을 만든다.
- CI에서 `atip check` L1을 돌린다.

### F5 QUERY 읽기

- RFC 10008의 QUERY 메소드다. body는 `{where, sort, include}`이고, `limit`·`cursor`는 URL에 둔다(MEM-VIV-2611-0218-0).
- where는 MongoDB 규격이다(MEM-VIV-2611-0213-8). 경로에 콜론 접미사를 쓰지 않는다.
- 대상은 증분 0용 시험 컬렉션 하나다.

### F6 plugin setup

- ADR 0002의 better-auth식 setup이다. 시험용 plugin 하나로 확인한다.
- 위험 측정도 이 증분에서 한다. 대표 요청의 CPU p99를 잰다.
- D1 batch 위 idempotency suite와 trigger가 든 migration을 로컬과 원격에서 돌린다.
- `curl`과 두 기기(Android Chrome, iOS Safari)의 앱 안 `fetch`로 QUERY가 dev Worker에 닿는지 본다.
- 배포는 `cf` CLI의 `personal` 프로필 계정이고, CI는 GitHub Actions다.

## Acceptance

- F1: 깨끗한 checkout에서 `bun run check`가 exit 0이다. 실패 경로: 설정되지 않은 검사가 있으면 그 이름을 대며 실패한다.
- F2: 심은 위반마다 해당 검사가 실패한다. 실패 경로: 위반을 심었는데 통과하는 검사가 있으면 `check:seeded`가 실패한다.
- F3: `GET /v1/status`가 200과 `{ok: true, data, meta}`를 준다. 실패 경로: 없는 경로는 atip 에러 envelope의 404다.
- F4: CLI의 `--json` 출력이 F3과 같고 `atip check` L1이 통과한다. 실패 경로: 잘못된 옵션은 `USAGE` 에러와 exit 2다.
- F5: 조건에 맞는 항목만 온다. 실패 경로: 허용되지 않은 필드나 `$regex`는 에러 envelope으로 거절된다.
- F6: plugin을 빼면 route와 명령이 사라진다. 실패 경로: setup과 배열이 어긋나면 compile 에러다.
- ==**위험 측정의 숫자와 통과 여부가 레포의 측정 문서에 남는다.**== CPU p99가 무료 한도 10 ms를 넘으면 그 사실과 유료 전환 검토를 적는다.

## Questions and assumptions

- 가정: `@kantoregion/pack-effect-ts`가 설치되지 않으면 팩 없이 간다.
- 가정: dev Worker는 workers.dev 주소로 시작하고 도메인은 나중에 붙인다.
- 가정: 원격 저장소는 journey 개인 계정의 private 저장소다.

## Out of scope

- 로그인, 일정, 화면 같은 사용자 기능은 증분 1부터다.
- MCP 표면은 증분 9, PWA 설치는 증분 1이다.

Approved: journey 2026-11-25T12:43:07Z — "그 쭉 해.. 그 mcp 표면 줄이는건 하면 돼 그 프론트 컴포넌트 크기는 너무 타이트하게 잡진마. 너무 루즈하게도 하지말고" (relayed by planner nabom-log-OCO via chat) (code tree 519930df7233a46000ea419d56b7bcb316ce0d08) (brief sha256:e7fc3c409ce70a4705e6a24417fee0a6e362bf714ad284afe9fcebec1e657cf0)
