# 0014. 백업과 내보내기

상태: 제안(2026-11-26에 고침). 근거: 제안. "기록은 또뚱이의 것이고 들고 나갈 수 있다"는 비공개 자료 `00-synthesis`의 원칙에서 온다. 2026-11-26에 가져오기의 충돌 처리와 프로토타입 기록 이관을 `docs/design/decisions.md`의 결정에 맞췄다.

## 맥락

프로토타입의 백업은 localStorage를 JSON 파일로 내려받는 것이고, 복원은 묻지 않고 덮어쓴다(`docs/reverse-spec/prototype-analysis.md` §6).

10년을 쓰는 기록이다. 잃는 길은 셋이다: 플랫폼의 사고, 잘못된 배포가 data를 망가뜨림, 서비스를 접음.

옮김 chain과 회차 override는 나봄로그의 핵심 정보다. 내보내기에서 사라지면 안 된다. 표준 일정 형식(iCalendar)에는 미룸이 없다(비공개 자료 `03-models-and-interop` 종합 18).

선례: Day One의 JSON 내보내기는 `{ version, entries[] }`와 미디어 폴더다. 단순하고 널리 읽히지만 snapshot뿐이다(같은 문서 F절).

## 결정

1. **세 층으로 지킨다.**

| 층 | 무엇 | 얼마나 | 막는 것 |
|---|---|---|---|
| 플랫폼 | D1 Time Travel | 7일(무료) `[확인: https://developers.cloudflare.com/d1/reference/time-travel/]` | 방금의 대량 손상 |
| 자체 백업 | 주 1회 Cron이 사람마다 journal을 R2 `backups/<owner>/<date>.json`에 쓴다 | 8주치 | 7일을 넘긴 손상, D1의 사고 |
| 내보내기 | 또뚱이가 요청해 자기 기기에 받는다 | 요청할 때 | 서비스를 접음, 계정을 잃음 |

2. **정본은 JSON 번들이다.** `{ format: "nabom-log/export/1", exportedAt, zone, owner, events[], snapshot, photos[] }`. journal 전체와 현재 snapshot을 함께 담는다. snapshot만 읽어도 지금 상태를 알고, events를 접으면 같은 snapshot이 나온다.
3. **event는 CloudEvents 1.0 JSON 형식이다.** kernel의 Event를 아래 표로 옮긴다. 확장 attribute 이름은 소문자와 숫자만 쓰고(spec의 MUST) 20자를 넘지 않는다(SHOULD). `subject`는 문자열이다 `[확인: https://github.com/cloudevents/spec/blob/v1.0.2/cloudevents/spec.md]`.

| kernel Event | CloudEvents attribute | type | 가져올 때 |
|---|---|---|---|
| — | `specversion` = `"1.0"` | String | 다른 값이면 거절 |
| `id` | `id` | String | 그대로. 이미 있는 id는 건너뛴다 |
| `type`의 module | `source` = `/nabom-log/<module>` | URI-reference | `type`에서 다시 나온다 |
| `type` | `type`(그대로. `schedule/ItemMoved`) | String | 그대로 |
| `subject.kind`, `subject.id` | `subject` = `<kind>/<id>` | String | 첫 `/`에서 나눈다 |
| `subject.route` | event마다 싣지 않는다. 번들의 `owner` 하나다 | — | 가져오는 사람 |
| `recordedAt` | `time` | Timestamp | 그대로 |
| `data` | `data`, `datacontenttype` = `application/json` | — | `type`과 `nabomschemaversion`의 Schema로 decode |
| `seq` | `nabomseq` | Integer | 번들 안의 순서로 쓴다. 가져온 사람의 `seq`는 새로 매긴다 |
| `occurredAt` | `nabomoccurredat`(`YYYY-MM-DD`) | String | 그대로. 없으면 없다 |
| `schemaVersion` | `nabomschemaversion` | Integer | 그대로 |
| `cause` | `nabomcause`(`change`, `correction`) | String | 그대로. 없으면 없다 |
| `actor` | `nabomactor` = `<kind>/<id>` | String | 번들의 `owner`를 가리키면 가져오는 사람으로 바꾼다 |

   - `type`은 kernel의 이름 그대로다. spec은 reverse-DNS prefix를 권한다(SHOULD). 따르지 않는다. 내보냈다 가져올 때 이름이 하나여야 하고 서비스의 도메인이 정해지지 않았다.
   - "kernel Event → CloudEvents → kernel Event가 같다"를 property test로 둔다. route와 `seq`는 가져올 때 매기므로 비교에서 뺀다. 빈 계정에 가져오면 `seq`도 번들과 같고 가져오기 기록이 그 뒤에 붙는다.
4. **사진은 파일로 따로 둔다.** 번들의 `photos[]`가 `{ id, date, sha256, file }`로 가리킨다. zip은 기기에서 묶는다(Worker의 CPU를 쓰지 않는다).
5. **내보내기는 resource이고 `pending`이다.** `POST /v1/exports`가 작업 행을 쓰고 답하며 `BuildExport` Workflow가 번들을 R2에 만든다. 상태는 `GET /v1/exports/{id}`, 번들은 `GET /v1/exports/{id}/bundle`이다. 로그인한 본인만 연다. 7일 뒤 지운다.
6. **iCalendar는 보기다.** adapter `data-ics`가 `data/CalendarWriter` port를 구현한다. 내보내기만 한다.

| 나봄로그 | iCalendar |
|---|---|
| 계획 항목 | `VTODO`. 계획한 날은 `DTSTART;VALUE=DATE` |
| 함, 안함 | `STATUS:COMPLETED`와 `COMPLETED`, `STATUS:NEEDS-ACTION`. 안함을 `CANCELLED`로 쓰지 않는다 |
| 반복 | `RRULE:FREQ=MONTHLY;BYMONTHDAY=n`. 말일은 `-1` |
| 회차 override | `RECURRENCE-ID`. 제외는 `EXDATE` |
| 옮김 chain | `RELATED-TO;RELTYPE=NEXT`와 `FIRST`(RFC 9253), `X-NABOM-MOVED-TO` |
| 언젠가 | 별도 파일 `someday.ics`의 날짜 없는 `VTODO` |

7. **가져오기는 미리보기 뒤에 한다.** `POST /v1/imports`에 번들을 올리면 무엇이 더해지는지 답한다(`committed: false`, `planDigest`). `POST /v1/imports/{id}/apply`에 그 digest를 실어 부르면 적용한다. digest가 미리보기와 다르면 거절한다.
   - 미리보기와 결과는 개수로 말한다(승인된 brief `.canon/changes/backup-restore/brief.md`). 종류별로 더해질 개수와 날짜 범위, `이미 있는 기록`의 수, `들어오지 않는 기록`의 이유별 수가 들어간다. 일정 제목과 일기 글은 싣지 않는다.
   - 같은 id의 event는 이미 있는 것이라 건너뛰고 `이미 있는 기록`으로 센다.
   - 지금 기록과 충돌해 적용할 수 없는 event는 건너뛰고 `들어오지 않는 기록`으로 센다. 덮어쓰기와 합치기는 없다(`docs/design/decisions.md`의 "복원 충돌" 결정). 꺼진 plugin의 event도 `들어오지 않는 기록`이다.
   - 충돌 여부는 plugin의 `restore`가 정한다. event를 지금 상태에 얹었을 때 aggregate의 불변식(`architecture.md` 4.4의 표)이 깨지면 그 event를 건너뛰고 이유의 code로 센다(제안).
   - 번들의 `owner`가 가져오는 사람과 다르면 미리보기에 그 사실이 실리고, 화면이 확인을 받은 뒤에만 적용한다.
   - 적용하지 않은 미리보기는 7일 뒤 지운다. 한 사람의 가져오기는 한 번에 하나만 진행한다.
8. **가져온 것도 기록이다.** `data/BundleImported` event가 남는다. 가져온 event의 `actor`, `schemaVersion`, `cause`, `occurredAt`은 위 표대로 돌아온다. 가져오기를 승인한 사람과 번들의 `owner`는 `BundleImported`에 적힌다.
9. **적용은 Workflow다(`ApplyImport`).** 켠 plugin이 `Restorers` slot에 낸 `restore` command를 차례로 부른다. idempotency key는 `<key>/<plugin>`이다. `<key>`는 `imports.apply`가 받은 UUIDv7이다([0003](0003-one-declaration-three-surfaces.md) 결정 10의 내부 key). D1은 한 문장의 bound parameter가 100개까지라 `restore`는 행을 나눠 쓴다([0007](0007-d1-drizzle-storage.md)). 진행은 `GET /v1/imports/{id}`로 본다.
10. **복구 연습.** 증분 8의 끝나는 조건: 내보낸 번들을 빈 계정에 가져오면 같은 화면이 된다.

## 받치는 기능

backup-export, backup-restore, onboarding-empty(빈 상태에서 가져오기).

## 버린 옵션

| 옵션 | 지금 | 이유와 근거 | 다시 볼 조건 |
|---|---|---|---|
| snapshot만 내보내기(Day One) | 안 씀 | chain과 바꾼 이력이 사라진다. "모든 변경은 기록"이 내보내기에서 끊긴다 | — |
| iCalendar를 정본으로 | 안 씀 | 미룸, 쉬는 날, 스티커, 감정이 표준에 없다. `X-` 속성으로 다 담으면 아무 도구도 읽지 못한다 | — |
| 독자 event 형식 | 안 씀 | CloudEvents가 id, type, subject, time, data를 이미 정했다. 모자란 것(순번, 달력 날짜, actor, 이유)은 확장 attribute로 담는다 | — |
| JSCalendar(RFC 8984)로 내보내기 | 지금은 안 씀 | 모델은 더 가깝지만 읽는 도구가 적다 `[기억]` | 읽는 캘린더가 는다 |
| iCalendar 가져오기 | 지금은 안 씀 | 다른 캘린더의 일정을 옮겨 오는 요구가 없다. RRULE 전체를 읽어야 한다 | 요구가 생긴다 |
| 외부 캘린더와 실시간 연동(CalDAV) | 안 씀 | 비목표다 | — |
| Time Travel만 믿기 | 안 씀 | 7일이다. 한 주 뒤에 알아챈 손상을 못 되돌린다. DB 전체가 돌아가 다른 사람의 기록도 되돌린다 | — |
| 서버에서 zip 만들기 | 안 씀 | CPU 10 ms | 유료 요금제로 간다 |
| 복원이 덮어쓰기(프로토타입) | 안 씀 | 지금의 기록을 잃는다. atip의 파괴적 명령 규칙이 미리보기와 digest를 요구한다(`atip/spec/atip-1.md` 11장) | — |
| R2 밖의 곳에 2차 백업 | 지금은 안 씀 | 가능한 한 전부 Cloudflare. 또뚱이 기기의 내보내기가 밖의 사본이다 | Cloudflare 계정을 잃을 위험이 걱정된다 |

## 결과

- 좋아지는 것: 서비스가 없어져도 또뚱이의 기록은 읽을 수 있는 파일로 남는다. 일정은 표준 캘린더에서 열린다.
- 치르는 것: 번들의 형식(`nabom-log/export/1`)은 계약이다. 바꾸면 옛 번들을 읽는 코드가 필요하다. 그래서 형식에 버전이 있고 event는 표준을 쓴다.
- 치르는 것: 주간 백업이 R2를 쓴다. 한 사람 10년의 journal이 약 350 MB다 `[INFERENCE: event 0.5 KB × 70만]`. 8주치를 두면 나중에는 gzip과 증분이 필요하다.

## journey가 정할 것

- 프로토타입 기록 이관은 정해졌다(`docs/design/decisions.md`의 "프로토타입 기록 이관" 결정). 증분 8에 넣지 않는다. 또뚱이의 프로토타입에 옮길 기록이 있다고 확인되면 한 번 쓰는 가져오기를 별도 change로 만든다.

## 확인하지 못한 것

- RFC 5545, 7529, 9253의 조항은 비공개 자료 `03-models-and-interop`의 인용에 기댔다. 이 세션에서 원문(https://www.rfc-editor.org/rfc/rfc5545 , https://www.rfc-editor.org/rfc/rfc7529 , https://www.rfc-editor.org/rfc/rfc9253)을 다시 읽지 않았다.
- 캘린더 앱들(iOS의 캘린더와 미리 알림, Android의 Google 캘린더)이 `RELATED-TO`와 날짜 없는 `VTODO`를 어떻게 보이는지.
- 기기에서 사진을 zip으로 묶는 일이 두 플랫폼의 설치한 앱에서 메모리 안에 끝나는지. 사진 수에 한도가 없어 묶음이 커진다. 증분 8에서 확인하고, 안 되면 여러 파일로 나눠 받는다.
- 어떤 event가 "지금 기록과 충돌"인지의 목록. 결정 7은 aggregate의 불변식이 깨지는 경우로 정했고 이유의 code는 정하지 않았다. 건너뛴 event에 기대는 뒤의 event를 함께 건너뛰는지도 정하지 않았다. 증분 8에서 plugin마다 `restore`의 conformance test로 정한다.

## 구현 메모 (증분 8 서버)

- 작업은 `jobs` 표 한 줄이 상태를 쥔다(export/backup/import). Workflow(`JOBS`)가 한 번에 최대 900걸음, 이어서는 Cron이 새 인스턴스로 잇는다. 내보내기는 200건, 복원은 25건 단위로 끊는다.
- 번들·달력 파일은 R2 `exports/<owner>/<id>/`, 주간 사본은 `backups/<owner>/<id>/`(UTC 일요일, 56일 뒤 삭제), 내려받기 링크는 7일.
- 미리보기는 동기이며 파일 1.5 MB까지(`IMPORT_TOO_LARGE`). 더 큰 복원은 청크 업로드가 필요하며 아직 없다.
- 복원은 `data/BundleImported` 사실로 기록되고 `data` plugin은 scope를 내지 않는다. 사진 파일은 서버가 복원하지 않는다(기기가 다시 올린다).
- 주간 사본은 한 번의 Cron이 모든 사람을 시작하지 않는다. 한 Worker 호출의 subrequest 한도(약 1000, 사본 하나가 약 4)를 지키려고 한 번에 사본 100개, 만료 정리 50개, 이어받기 50개까지만 한다(`DAILY_LIMITS`). 한 주의 사본은 그 주 일요일 이름(`bkp_<일요일>`)으로 만들어지고, 일요일에 시작되면 다음 날들의 Cron이 사본이 없는 사람(`jobs` 표에 그 id가 없는 사람)을 이어서 시작한다. 진행 위치는 `jobs` 표 자체다. 일요일에 돌지 않은 주는 다른 날에 시작하지 않는다.
