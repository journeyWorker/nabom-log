# 나봄로그

나봄로그는 한 사람을 위한 라이프로그 PWA다. 달력 위에 하루의 감정, 루틴, 일정, 사진 일기를 겹쳐 쓰고, 해낸 일을 스티커로 붙이며 한 달을 돌아본다. Android Chrome과 iOS Safari에서 홈 화면에 설치해 쓴다. 서버는 Cloudflare Workers(D1, R2) 위의 Effect이고, 웹은 React이며, 동작 하나를 한 번 선언하면 HTTP, CLI(`nabom`), MCP가 같은 계약에서 나온다.

## 실행

Bun 1.4.4와 Node 22.18 이상이 필요하다.

```bash
bun install --frozen-lockfile
cp .env.example .env                 # 로컬 비밀 값을 채운다(Google 로그인 등)
bun run dev                          # API (5175)
bun run dev:web                      # 웹 (5173)
bun run --cwd apps/web dev:mock      # API 없이 화면만
```

## 검사와 테스트

정적 검사, 단위 테스트, 실제 Chrome 브라우저 테스트를 각각 실행한다.

```bash
bun run check                        # 타입, lint, 포맷, 줄 수, 구조, 의존 방향, 생성물
bun run test                         # 단위와 통합 테스트(Chrome 브라우저 테스트 제외)
bun run test:e2e                     # 실제 Chrome이 필요한 브라우저 테스트
```

## 구조

- `packages/{kernel,domain,contract,application,adapters}`: layer. 의존은 안쪽으로만 간다.
- `apps/{api,cli,web}`: Worker, CLI, PWA.
- [docs/architecture/000-architecture.md](docs/architecture/000-architecture.md): 아키텍처와 [결정 기록(ADR)](docs/architecture/adr/).
- [docs/design/000-decisions.md](docs/design/000-decisions.md): 제품 결정과 [디자인 시스템](docs/design/system/README.md).
- [docs/agents/000-architecture-backend.md](docs/agents/000-architecture-backend.md): 백엔드 규칙과 [QA 절차](docs/agents/010-qa.md).
- `.canon/`: canon이 관리하는 brief, 시나리오, 증거. 기능은 brief의 승인에서 시작한다.

사용자 조사와 리뷰, QA 보고서는 공개하지 않는다. 문서에서 "비공개 자료"라고 적은 곳이 그것이다.

## 라이선스

[MIT](LICENSE)
