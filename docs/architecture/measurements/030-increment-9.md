# 증분 9의 실측: dev Worker

증분 8·9의 서버를 진짜 Cloudflare에 올려 재 본 결과다. 해석과 결정은 [0014](../adr/0014-backup-export.md)와 [0003](../adr/0003-one-declaration-three-surfaces.md)에 있다.

## 무엇을 어디서 돌렸나

- Worker `nabom-log-dev`(workers.dev, 버전 `3ab35a0e`), D1 `nabom-log-dev`, R2 `nabom-log-media-dev`, Workflow `nabom-log-jobs-dev`. wrangler 4.164.0, `compatibility_date` 2026-11-17.
- 2026-11-26 한국에서 요청했다. 요청은 LAX colo가 받았고 D1의 primary는 SIN이다([increment-0](010-increment-0.md)). 그래서 D1을 부르는 요청의 시간(wall)에는 대륙 사이의 왕복이 든다.
- 로그인은 `tools/dev-session.ts`가 만든 세션이다(dev D1에 초대·user·session을 넣고 dev secret으로 서명한 쿠키). 확인은 `tools/dev-verify.ts`가 HTTP로 한다. Cron의 일요일 일은 `tools/dev-verify-sunday/`의 임시 Worker(`wrangler dev --remote`, 배포하지 않음)가 같은 코드를 일요일 시계로 돌렸다.
- CPU와 wall은 `wrangler tail --format json`의 `cpuTime`과 `wallTime`(ms, 정수)이다.

## 확인 결과

| 항목 | 결과 |
|---|---|
| `/v1/status` 200, 로그인 없는 `/v1/whoami`와 `/mcp` 401 | 통과 |
| Workflow: 내보내기 `pending` → `ready`, 묶음·달력 내려받기 | 통과. 요청에서 `ready`까지 9.6초와 6.6초(2초마다 물었다) |
| Workflow: 묶음을 다른 사람에게 복원(미리보기, 적용, `done`) | 통과. 적용에서 `done`까지 9.7초와 6.6초, 복원된 일정이 읽힘 |
| Cron: 분마다로 바꿔 진짜 Cron이 불렀다 | 통과. 지난 내보내기와 미리보기 행(`expires_at`을 과거로 둔 것)이 D1에서 사라지고 R2의 `exports/…/head.txt`가 없어졌다. 지나지 않은 것은 그대로다 |
| Cron의 일요일 주간 사본 | 통과(일요일 시계로 같은 코드). 사본 196개가 `ready`이고 R2 `backups/<owner>/bkp_2026-11-29/`에 `head.txt`와 `tail.txt`가 있다 |
| R2 put·get·delete | put·get은 내보내기와 사본, delete는 Cron의 만료 정리로 확인 |
| MCP: 공식 SDK 클라이언트가 token으로 connect, `tools/list`, 쓰기 3번과 읽기 | 통과. tool 7개, 일기는 길이만 |
| 마이그레이션 | dev D1에 7개 모두 적용(`deploy:dev`가 이제 적용한다) |

Cron 한 번의 cpuTime은 17–29 ms(아무 일도 없을 때). 분마다로 바꾼 뒤 첫 10분쯤은 Cron이 불리지 않았다(반영에 걸린 시간으로 보이며 이유는 확인하지 않았다). 반영된 뒤에는 분마다 불렸다. 확인이 끝나서 원래 일정(`0 3 * * *`)으로 되돌렸다.

## 시작 시간과 크기

| 항목 | 값 |
|---|---|
| Worker Startup Time(`wrangler deploy`가 알려 준 값) | 237 ms |
| 올린 크기, `vp build` 결과로 배포 | 3928.70 KiB, gzip 866.61 KiB |
| 같은 코드를 wrangler가 직접 묶은 크기(`wrangler dev`) | 5227 KiB, gzip 950 KiB |

## 대표 요청의 CPU

D1을 부르는 요청은 wall이 0.7–1.3초다. 아래 CPU는 한 요청이 쓴 CPU다. 표본이 15개 안팎이라 최댓값은 한두 번의 차갑게 시작한 요청이 잡힌다.

| 요청 | 표본 | CPU ms 최소/중앙/최대 | wall 최대 ms |
|---|---|---|---|
| `GET /v1/status` | 10 | 0 / 1 / 10 | 11 |
| `GET /v1/whoami`(세션) | 16 | 3 / 5 / 27 | 775 |
| `GET /v1/whoami` 401 | 2 | 7 / 10 / 10 | 11 |
| `QUERY /v1/plan-items` 한 달 | 13 | 6 / 7 / 16 | 744 |
| `POST /v1/plan-items` | 15 | 8 / 9 / 29 | 1325 |
| `POST /mcp`(tools/list·tools/call) | 30 | 6 / 10 / 29 | 947 |
| `POST /mcp` 401 | 2 | 2 / 3 / 3 | 4 |
| `POST /v1/tokens` | 3 | 9 / 14 / 27 | 768 |
| `POST /v1/days/{day}/line` · `/diary` | 4 | 12 / 17 / 21 | 1322 |
| `POST /v1/exports` | 4 | 10 / 12 / 13 | 1773 |
| 내보내기 묶음·달력 받기 | 4 | 6 / 10 / 17 | 1750 |
| `POST /v1/imports`(미리보기) | 3 | 20 / 21 / 28 | 2592 |
| `POST /v1/imports/{id}/apply` | 3 | 10 / 13 / 13 | 1479 |
| Workflow 인스턴스 한 번(내보내기나 복원의 걸음 전부) | 7 | 56 / 88 / 137 | 6535 |

## 알게 된 것

- 요청 CPU의 중앙값은 10 ms 안팎이고 MCP는 SDK를 얹은 뒤에도 그렇다. 몇몇 요청은 20–30 ms를 쓰고도 거절되지 않았다. 이 계정의 Workers 플랜은 이 측정으로 정해지지 않는다(`usage_model: standard`). 무료 플랜의 호출당 CPU 10 ms 안에 들지 않는 경로가 있다는 뜻이므로 플랜 결정이 날 때 이 표를 쓴다.
- 플랜 결정(2026-11-26): 무료 플랜을 유지한다. 10 ms는 요청 한 번의 CPU 상한이고 사용량 한도가 아니다. 그런데 20–30 ms 요청과 88–137 ms Workflow도 거절되지 않았고, 두 사람의 요청 수는 하루 10만 건 한도와 멀다. 운영 로그에 1102(`Worker exceeded CPU time limit`)가 보이면 Workers Paid로 바꾼다.
- 일요일 사본을 시작하던 `runDaily`는 사람마다 D1 몇 번과 Workflow `create` 한 번을 불러 한 번의 Cron이 subrequest 1000개를 넘으면 `StoreFailed`로 죽었다. dev D1에는 시험이 남긴 owner가 323명이라 235번째 사람 근처에서 멈췄다(`save a job` 실패). 이제 한 번에 사본 100개, 만료 정리 50개, 이어받기 50개까지만 하고 나머지는 다음 날 Cron이 `jobs` 표의 빈 자리부터 잇는다(`DAILY_LIMITS`, scenario `data.export.07`·`08`). 이 상한으로 실제 Worker에서 다시 돌려 보지는 않았다.
- 시험이 dev에 남긴 것(일요일 시험의 사본, 시험 사람 `usr_devverify*`)은 지웠다. journal은 append-only trigger가 있어 시험 사람들의 journal 행은 남는다.
