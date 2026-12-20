# 성장 탭이 느린 이유: D1 왕복

성장 탭은 뼈대가 2.6초 머물렀다(에뮬 QA N9). 서버 `insights.list`를 재고, 같은 결과를 더 적은 왕복으로 고치고, 요청마다 약 0.9초가 어디서 오는지 갈랐다. dev Worker(`nabom-log-dev`)에서 쟀다.

## 결론

1. **느림은 CPU가 아니라 D1 왕복이다.** 이 경로의 Worker는 LAX colo가 받고 D1 primary는 APAC(SIN)이다. D1 문장 하나가 약 0.15–0.19초이고, 한 클라이언트의 문장은 하나씩 차례로 간다(`Effect.all`로 묶어도 같다). 요청 시간은 `150 ms + 문장 수 × 약 0.17초`에 가깝다.
2. **`insights.list`는 달마다 문장 8개를 차례로 보냈다.** 성장 탭의 첫 요청(한 달, `routines`+`moods`)은 인증 3 + 문장 8(계획 4, 루틴 2, 감정 2) = 11번, 두 번째 요청(`hasMoments`, `moments`)은 인증 3 + 달 찾기 1 + 계획 4 + 일기·사진 2 = 10번이다. 그래서 둘이 2.2초와 2.0초였다.
3. **고쳤다.** 한 쪽(page)의 모든 달과 모든 블록을 D1 `batch` 한 번으로 읽는다(`InsightReader.read`). 결과는 같다.
4. **요청마다 0.9초는 인증이다.** 로그인한 요청은 인증에서만 D1을 3번(세션, 그 사람, 초대) 차례로 부른다. `whoami`는 4–5번이라 약 0.9초이고, 호출이 0번인 `/v1/status`는 0.15초다. 콜드가 아니다(7번을 거듭해도 같다).
5. **Worker를 D1 옆에 두면 왕복 값이 거의 사라진다.** `placement: { region: "aws:ap-southeast-1" }`(dev 설정)를 켜자 같은 요청이 모두 0.4초 안팎이 되었다.

## 숫자 (클라이언트가 잰 한 요청의 시간, ms, 중앙값, 7번)

| 요청 | D1 호출 (전) | 전 | 묶은 뒤 (호출) | 묶은 뒤 | 묶고 + 배치 지역 |
|---|---|---|---|---|---|
| 한 달 + routines, moods (성장 탭 1) | 11 | 2185 | 4 | 918 | 434 |
| 달의 moments (성장 탭 2) | 10 | 2007 | 5 | 1111 | 414 |
| 한 달, 블록 없음 | 7 | 1436 | 4 | 894 | 409 |
| `whoami` | 4–5 | 896 | 4–5 | 931 | 392 |
| `/v1/status` (D1 없음) | 0 | 161 | 0 | 159 | 348 |

- 호출 수는 `node tools/perf/count-queries.ts`(프로세스 안의 앱, D1 binding을 센 것)이다. 한 달 + routines, moods는 문장 11번에서 **문장 3(인증) + batch 1**로 줄었다. moments 요청의 "전" 10과 "후" 5는 시드가 없는 이 스크립트가 아니라 코드의 문장 수에서 센 값이다(스크립트의 계정에는 일기가 없어 달 찾기에서 끝난다).
- 묶은 뒤의 숫자가 `whoami`(약 0.9초)와 같아졌다. 남은 시간은 인증이다.
- `/v1/status`가 0.16 → 0.35초로 늘었다: 배치 지역이 켜지면 D1을 안 부르는 요청도 SIN을 지나간다. 앱 화면이 쓰는 API는 모두 D1을 부르므로 `status`만의 값이다.
- 배치 지역은 이 측정의 클라이언트가 LAX colo로 들어간 값이다. 어느 쪽이든 차례로 D1을 4번 이상 부르는 요청은 Worker가 D1 옆에 있을 때 유리하다. 한국 회선도 ICN이 아닌 SEA로 들어오고, 운영 D1은 SIN이 아닌 ICN·KIX에 있다(`placement-latency.md`).

## 인증: 세 번에서 두 번으로

로그인한 요청의 인증은 D1 문장 세 개였다: 세션(`auth_session`), 그 사람(`auth_user`), 초대(`invites`). 세션과 사람은 better-auth가 차례로 읽었다.

- **고친 것:** better-auth의 공식 `advanced.database.joins`를 켜고, drizzle 어댑터의 공식 `relations-v2` 진입으로 바꿨다(세션 → 사람, 사람 → 계정 관계를 `defineRelations`로 준다). 세션을 읽는 일이 사람과 함께 한 문장이 된다. better-auth를 우회하지 않았고 세션 확인, 만료, 갱신은 그대로다. 문서에 "증분 1에서 확인 필요"로 남아 있던 relations-v2와 drizzle 1.0.0-rc.6의 호환도 이것으로 확인됐다.
- **초대는 그대로 요청마다 읽는다.** 초대 취소는 다음 요청에서 바로 `MEMBER_DENIED`(403)이다(`account.login.05` 통과).
- **D1 호출:** 인증 3 → 2. `whoami` 4 → 3(두 번째부터), 일정 목록 4 → 3, 성장 탭 첫 요청 3 + batch → 2 + batch.
- **쿠키 캐시를 쓰지 않은 이유:** 쓰면 세션·사람 읽기가 0번이 되어 인증이 초대 한 번만 남는다. 그러나 (1) 캐시가 낡을 때마다 새 쿠키를 응답에 실어 보내려면 인증 결과가 응답 머리까지 닿아야 해서 요청 경로를 바꿔야 하고, (2) 로그아웃이나 세션 삭제가 캐시 시간(`maxAge`)만큼 늦게 듣는다. 배치 지역을 켠 뒤 D1 한 번은 약 10 ms라, 얻는 것은 10 ms 안쪽이고 잃는 것은 즉시 끊김이다.

| 요청 (배치 지역 없이, 중앙값 ms) | 인증 3번 | 인증 2번 (joins) |
|---|---|---|
| `whoami` | 896 | 719 |
| 한 달 + routines, moods | 918 | 739 |
| moments | 1111 | 911 |
| 한 달, 블록 없음 | 894 | 718 |

한 왕복(약 0.18초)이 줄었다. 배치 지역까지 켠 최종값(7번, 중앙값): `whoami` 384, 한 달 + routines, moods 446, moments 382, 한 달 390. 배치 지역만 켰을 때(위 표)와 같은 자릿수라, 왕복이 거의 공짜인 지금은 인증의 한 번이 보이지 않는다.

## 어떻게 고쳤나

- `InsightReader`(포트)의 달별 메서드 여섯 개(`planFacts`, `routineFacts`, `moodCounts`, `emotionOrder`, `latestPhotos`, `momentFacts`)를 `read(owner, months, wants)` 하나로 바꿨다. `monthsWithMoments`는 달 목록을 알아야 해서 따로 한 번이다.
- D1 어댑터는 drizzle로 만든 질의의 `toSQL()`을 모아 `D1Client.batch` 한 번으로 보낸다. 달이 `maxLimit`(12)개여도, 블록이 몇 개여도 왕복은 한 번이다. 행은 drizzle과 같은 키로 되돌려 기존 `*OfRow`가 그대로 읽는다.
- 플러그인은 한 쪽의 달을 한 번에 읽고 달마다 숫자를 만든다.

## 하지 않은 것

- **세션 쿠키 캐시(`session.cookieCache`)**: 인증을 한 왕복으로 더 줄일 수 있지만 쓰지 않았다. 아래 "인증" 절의 이유.
- **운영 Worker의 배치 지역**: 이 측정 뒤 `aws:ap-southeast-1`로 배포되었으나 운영 D1은 SIN에 없었다. 운영 값은 `placement-latency.md`에서 `aws:ap-northeast-3`으로 고쳤다.
- 달이 없는 계정의 `hasMoments`는 D1 호출이 인증 3 + 1번이다. 이미 더 줄일 것이 없다.
- 콜드 요청은 따로 재지 않았다. 7번 거듭해 중앙값을 썼고 첫 요청의 값이 크게 나오는 것은 표에 섞이지 않는다(중앙값). 잰 스크립트는 저장소에 넣지 않았다.

## 다시 재는 법

```sh
node tools/perf/count-queries.ts                  # D1 호출 수 (성장 탭의 두 요청 포함)
bun run dev:seed-qa --run insight-benchmark --only ttottungi
curl -fsS -c "$JAR" -X POST "$URL/api/qa/login" -H 'content-type: application/json' \
  -d '{"runId":"insight-benchmark","persona":"ttottungi"}'
# JAR은 작업용 쿠키 파일이다. 새로 잴 때는 새 run id를 사용한다.
# 해당 쿠키로 `QUERY $URL/v1/insights?limit=1`을 7번 재고 중앙값과 `cf-placement`를 확인한다.
```
