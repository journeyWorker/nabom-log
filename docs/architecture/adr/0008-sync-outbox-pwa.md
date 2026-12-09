# 0008. 서버 권위, outbox, PWA(iOS와 Android)

상태: 제안(2026-11-25에 고침). 근거: PWA가 iOS와 Android 둘 다라는 것, Linear sync engine 분석을 참고하라는 것, Dexie를 써도 된다는 것은 지정(2026-11-25의 말, 아래 맥락). "신뢰가 필요한 쓰기는 서버 use case"는 oqa의 후회에서 온 지정이다. 구조와 세부는 제안이다.

## 맥락

journey의 말(2026-11-25): "일단 PWA 는 ios, android 둘 다야. 그 나는 ios 지만 또뚱이는 android 를 쓰거든." "client server sync 는 linear-sync-engine 분석자료가 있을꺼야. 참고하면 되고." "그.. indexedDB. 써도 되는데, dexie 같은거 끼어서 써도 돼. 왠만하면 관리되면 좋으니까."

이 ADR의 앞 판은 또뚱이가 아이폰을 쓴다고 전제했다. 틀렸다. 또뚱이는 Android(Chrome)에 설치한 PWA로, journey는 iOS(Safari)에 설치한 PWA로 쓴다. 지하철에서도 적는다. 프로토타입은 기록을 localStorage에만 두어 기기를 바꾸면 잃고, 저장 실패를 알리지 않았다(`docs/reverse-spec/prototype-analysis.md` §6).

필요한 것은 여러 사람의 변경을 합치는 일이 아니다. 한 사람의 쓰기를 끊기는 네트워크 너머로 한 번씩만 전하는 일이다.

선례.

- Replicache는 client의 변경을 이름 있는 mutation으로 쌓아 순서대로 push하고, 서버가 다시 실행해 권위 상태를 만들고, 알림은 내용 없는 힌트다 `[확인: https://doc.replicache.dev/concepts/how-it-works]`. oqa의 CLI outbox가 같은 계약을 파일로 쓴다(`oqa/packages/application/src/ports/state-client.ts`).
- Linear sync engine. 팀의 분석은 비공개 study `33-sync-engine-crdt-ot`이고, 비공개 자료 `05-platform-and-sync` 5.1이 이 ADR과 항목마다 맞춰 봤다(이 세션에서 study를 직접 읽지는 않았다).

| Linear의 요소 | 이 ADR | 판정 |
|---|---|---|
| 서버가 주는 하나의 순서 | 사람별 빈틈없는 `seq`([0004](0004-journal-and-projections.md)) | 있다 |
| mutation 응답에 마지막 순번 | 성공 envelope의 `meta`에 journal head와 scope | 있다 |
| 서버가 변경된 행을 내려보낸다 | scope만 알리고 웹이 query를 다시 읽는다 | 다르다. 기기가 읽기 모델을 갖지 않는다 |
| 낙관적 적용, 서버 답으로 교체 | 결정 8 | 있다 |
| 재시작에도 남는 로컬 queue | outbox | 있다 |
| client가 만든 id, 재전송은 한 번만 | command마다 idempotency key | 있다 |
| 충돌은 서버 순서의 마지막이 이긴다 | 한 사람이 쓴다. 두 기기가 같은 일기를 고치면 마지막 저장이 이긴다 | 같은 규칙 |
| 28일 넘은 로컬 data는 초기화 | 없었다 | 가져온다(결정 10) |
| IndexedDB 쓰기 오류에 DB를 지우고 다시 시작 | 없었다 | 가져오지 않는다. 보내지 않은 기록이 거기 있다(결정 11) |

그 분석의 결론은 이 문제의 "충돌"이 갈라진 복사본이 아니라 오래된 화면이나 잃은 의도이고, 한 사람의 journal이 서버에서 직렬이면 CRDT가 답할 질문이 없다는 것이다.

- effect-local은 같은 계약을 Effect library로 냈다. 쓰지 않는다(버린 옵션). 참고할 것은 셋이다: 거절된 command는 순서를 쓰지 않는다, 실패를 한 곳에서 한 번 분류한다, 보존이 끝난 receipt의 재시도는 다시 실행하지 않는다(비공개 자료 `04-effect-ecosystem` 3.8).

두 플랫폼의 차이(비공개 자료 `05-platform-and-sync` 4.1이 WebKit의 글, MDN browser-compat-data, Chromium 문서에서 확인).

| 항목 | iOS(Safari, 홈 화면 앱). journey | Android(Chrome, WebAPK). 또뚱이 | 나봄로그에서 |
|---|---|---|---|
| 설치 | 공유 → "홈 화면에 추가". 설치 event가 없다. iOS 26부터 홈 화면에 추가한 사이트는 web app으로 열린다 | `beforeinstallprompt`로 자체 설치 버튼을 둘 수 있다 | 설치 안내만 다르다 |
| Background Sync | 없다 | 있다 | 어느 쪽에도 쓰지 않는다 |
| 저장소 영속(`persist()`) | 홈 화면 web app인지 같은 heuristic으로 허락 | 사용 이력으로 자동 허락 | 시작할 때 요청한다 |
| 저장 한도 | origin당 디스크의 60%까지 | 같다 | 올리지 못한 사진이 가장 크다 |
| 7일 삭제 | Safari 탭에만. 홈 화면 web app은 자기 사용 일수를 센다 | 해당 없음 | 설치해서 쓰도록 안내한다 |
| 브라우저와의 저장소 | 홈 화면 앱은 Safari와 분리된 컨테이너. 추가하는 순간 cookie만 복사된다 | WebAPK은 Chrome을 껍데기로 쓴다 | 로그인은 설치한 앱 안에서 확인한다([0009](0009-auth-better-auth.md)) |
| 백그라운드 | 페이지가 예고 없이 죽을 수 있다 | — | 초안을 멈출 때마다 기기에 적는다 |

## 결정

1. **서버가 권위다.** 저장되는 판정은 서버 use case가 한다. 기기는 낙관적으로 그릴 뿐이다.
2. **코드는 하나다.** 같은 service worker, outbox, manifest가 iOS와 Android에 올라간다. 플랫폼마다 다른 것은 설치 안내와 시험 절차뿐이다.
3. **쓰기는 outbox를 지난다.** command를 기기 DB에 쓴 뒤에만 화면이 받았다고 한다. 각 command는 만들 때 정한 idempotency key를 끝까지 쓴다. key는 UUIDv7이고 outbox가 command를 넣는 순간에 만든다([0003](0003-one-declaration-three-surfaces.md) 결정 10). 읽기(`GET`, `QUERY`)는 outbox에 넣지 않는다. safe라 그냥 다시 보낸다. 글을 적는 동안은 글자마다 쓰지 않는다: 적는 글은 기기의 초안 한 행(`drafts`, 그 기록 키당 하나)만 갱신하고, 입력이 1.5초 쉬거나 칸을 떠나거나 앱이 뒤로 가면 쓰기 하나로 넣는다(한 줄과 일기는 `useAutosavedText`, 쪽 양식은 저장 단추). 같은 날의 같은 한 줄이나 일기를 쓰는 보내지 않은 행은 넣을 때 마지막 하나로 합쳐지고(`enqueue`), 보내는 중인 행은 건드리지 않는다. 옛 앱이 줄줄이 남긴 행은 앱이 열릴 때 합친다(`compact`). 머리의 '보내지 않은 기록 N개'는 이 합친 기록 수다(`recordsOf`).
4. **기기의 저장소는 Dexie로 여는 IndexedDB DB이고, 사람마다 하나(`nabom:<쓴 사람의 id>`)다.** Dexie 4.4.7. 앱은 마지막으로 로그인한 사람의 DB만 연다(표시가 없으면 열 DB가 없다).

| 표 | 담는 것 | 규칙 |
|---|---|---|
| `outbox` | 보낼 command(쓴 사람, operation 이름, 입력, idempotency key) | 넣은 순서로 나간다. `put`은 transaction이 끝난 뒤에만 돌아온다. 로그인한 사람의 DB에 있는 행만 보낸다. 다른 사람은 그 DB를 열지 않으므로 보내지도 보지도 못한다([0009](0009-auth-better-auth.md) 결정 14) |
| `rejected` | 거절된 command와 그 failure | 앱이 오래됐다는 이유로 지우지 않는다. "반영하지 못한 기록"으로 보고 본인이 지운다. 로그아웃과 초대 취소에서만 지운다(결정 18) |
| `photoIntake` | 줄이기 전의 원본 바이트와 고른 날짜 | 원본을 읽으면 바로 담는다. 줄인 파일과 붙이기 command를 담는 트랜잭션에서 원본을 지운다. 화면을 떠나도 계속 줄이고, 재실행하면 해당 계정에서 이어 간다. |
| `photos` | 아직 반영하지 못한 사진 bytes | 첨부(`photos.attach`)가 서버에 반영될 때 그 행과 한 단계로 지운다. 올라간 것만으로는 지우지 않는다: 서버의 정리가 첨부 전의 업로드를 치워도 파일이 남아 있어 다시 올린다. 거절된 첨부는 파일을 남기고, 그 기록을 다시 보내면 쓰고 치우면 함께 지운다([0010](0010-photo-pipeline.md)) |
| `queryCache` | TanStack Query의 영속 캐시 | 정본이 아니다. 버려도 된다 |

   Dexie가 주는 것은 transaction, schema 버전과 upgrade, 구독(`liveQuery`)이다. 순서와 "거절된 것을 지우지 않는다"는 우리 계약이고 우리가 쓴다. Dexie Cloud는 쓰지 않는다. `dexie`는 `shared/outbox`만 import한다. 사람의 id는 서버가 정한 글(better-auth는 영문자와 숫자 32자)이라 DB 이름에는 `encodeURIComponent`한 id를 쓴다. 옛 단일 DB `nabom`은 앱이 처음 열릴 때 행마다 쓴 사람의 DB로 옮기고 지운다(`shared/outbox/legacy-store.ts`). 사람의 저장소를 여는 일은 이 이동에 매이지 않는다: 이동은 1.5초까지만 기다리고(`app/open-device.ts`), 그 뒤에는 이동을 그만두고(어느 단계에 있든 옮기지도 지우지도 않는다) 마지막 사람의 저장소를 연다. 옛 DB가 있는지는 `indexedDB.databases()`로 묻는다(DB에 직접 묻는 요청은 다른 연결이 놓지 않는 동안 뒤따르는 연결을 모두 줄 세운다). 옮긴 행은 사람의 저장소에 이미 있는 행을 덮지 않고 그 행들보다 앞서 간다.
5. **push는 순서대로 하나씩이다.** 앞 command가 답(성공이나 거절)을 받기 전에 다음을 보내지 않는다. 여러 command를 한 요청에 싣지 않는다. 하루 수백 개라 필요가 없다. 같은 사람의 command를 동시에 보내지도 않는다: 증분 0의 측정에서 한 사람의 서로 다른 key command 5개를 동시에 보내면 D1의 재시도 예산(3회) 안에서 3개만 commit되고 2개는 `STORE_UNAVAILABLE`이었다(`docs/architecture/measurements/increment-0.md`). 하나씩 보내면 경쟁이 없다. 한 기기의 여러 창(설치한 앱과 브라우저 탭들)에서도 보내는 창은 하나다: 사람마다 Web Locks의 잠금(`nabom-send:<id>`)을 잡은 창이 보내고, 못 잡은 창은 2초마다 다시 본다. 잡은 창이 30초 넘게 끝내지 못하면(브라우저가 얼린 탭) 다른 창이 `steal`로 가져간다. 모든 try가 같은 key를 쓰므로 서버는 한 번만 적용한다. 보내는 창은 서버가 적용한 행을 `BroadcastChannel`로 다른 창에 알려(`shared/outbox/elsewhere.ts`) 그 창들이 그 쓰기를 읽기가 따라올 때까지 그려 둔다. 거절은 트랜잭션 안에서 그 행이 아직 있을 때만 `rejected`로 옮겨 두 창이 보내도 한 번만 남긴다. Web Locks가 없는 브라우저에서는 창마다 보낸다.
   사진 파일 업로드는 저널 head를 갱신하지 않아 최대 세 장씩 병렬로 보낸다. 붙이기 command는 이 항목의 순서를 따른다([0010](0010-photo-pipeline.md)).
6. **outbox를 비우는 길은 하나다.** 앱이 열릴 때, 보일 때, online이 될 때, command 성공 직후. 서버에 닿지 않으면 1초, 2초, 4초로 늘려 30초를 넘기지 않는 간격으로 다시 보내고, online이 되거나 앱이 다시 보이면 간격을 처음으로 되돌려 곧바로 보낸다. 모든 요청은 끝난다: 읽기와 쓰기는 15초, 사진 파일은 60초 안에 답이 없으면 닿지 않음으로 끝나(`shared/api/call.ts`) 죽은 연결 하나가 뒤따르는 시도를 붙잡지 않는다. 연결이 돌아온 뒤에도 닿지 않아 실패했던 화면의 읽기는 곧바로 다시 읽고, 그래도 닿지 않으면 연결이 있는 동안 2초, 4초로 늘려 30초를 넘기지 않는 간격으로 다시 읽는다(`shared/sync/reread.ts`). Background Sync는 Android에만 있어서 쓰면 둘째 길이 된다. 어느 쪽에도 쓰지 않는다. 주기 polling과 WebSocket도 없다.
7. **실패는 한 곳에서 한 번 분류한다.** 이 빌드가 모르는 operation의 행은 지우지도 보내지도 않고 보내기를 `unsupported`로 멈춘다(다른 창이나 되돌린 빌드가 쓴 것이다. 새 빌드가 이어서 보낸다: D82). 이 기기에서 만들 수 없는 행(읽지 못하는 파일, 쓸 수 없는 값)은 `DEVICE_UNREADABLE`로 `rejected`에 떼어 두고 뒤의 행이 계속 간다. 기기 저장소 자체가 실패하면 보내기는 던지지 않고 `unreadable`로 끝나 백오프로 다시 시도하며 PostHog가 한 번 듣는다. 닿지 않음과 다시 보낼 수 있는 실패는 그대로 둔다. 로그인이 필요하면 멈춘다(버리지 않는다). 거절(입력, 충돌, 없음, 만료)은 `rejected`로 옮긴다. 조용히 버리지 않는다. 만료는 `OPERATION_EXPIRED`다. outbox에 89일 넘게 머문 command나 시계가 크게 뒤진 기기의 command가 받는다. outbox는 같은 key로 다시 보내지 않는다. 다시 할지는 본인이 "반영하지 못한 기록"에서 정하고, 그때는 새 key의 새 command다.
8. **낙관적 갱신.** 잦은 동작(함, 스티커, 감정)은 같은 domain 함수로 캐시를 먼저 바꾼다. 서버의 답이 오면 서버 것으로 바꾼다. 거절되면 낙관적 변경을 되돌리고 남은 대기 command를 다시 얹는다.
9. **pull은 힌트다.** `QUERY /v1/events/summarize`에 `{ "where": { "seq": { "$gt": <마지막으로 본 seq> } }, "groupBy": ["scope"] }`를 보내면 `{ items: [{ scope, count }] }`와 `meta.head`가 온다. `data` plugin의 operation이고 `JournalReader`로 읽는다. event의 내용을 내려보내지 않는다. 웹은 scope에 해당하는 query를 다시 읽는다. `events`의 query registry는 v1에 이 모양 하나만 허락한다([0003](0003-one-declaration-three-surfaces.md)). canon의 cloud-sync는 subject `account`에 있다. 기록을 계정에 묶는 것이 `account`의 일이고, pull은 `data`가, push는 웹의 outbox가 한다.
10. **오래된 캐시는 버린다.** 캐시의 계약 버전이 앱과 다르거나 30일 넘게 열지 않았고 `outbox`가 비어 있으면 `queryCache`를 지우고 서버에서 다시 읽는다. `outbox`, `rejected`, `photos`는 오래됐다는 이유로 지우지 않는다. 로그아웃과 초대 취소에서는 결정 18을 따른다.
11. **쓰기 오류를 숨기지 않는다.** `outbox`의 `put`이 실패하면(저장 공간 부족 포함) 그 자리에서 알린다. 저장소가 답하지 않아도 같다: 쓰기는 5초까지만 저장소를 기다리고, 그 뒤에는 접고(저장소가 늦게 답해도 행을 만들지 않는다) 이유와 할 일을 한 줄로 알린다. 화면과 쓰던 글은 그대로 남는다. 앱이 열 저장소가 열려 있지 않은 채 쓰는 것도 말없이 접지 않는다. 사람이 이미 떠난 때(로그아웃, 초대 취소)만 조용하다. DB를 지우고 다시 시작하지 않는다.
12. **읽기 캐시.** TanStack Query 캐시를 `queryCache`에 영속한다. key는 `[operation 이름, { where, sort, include }, { limit, cursor }]`다. QUERY 응답은 service worker가 캐시하지 않는다(Cache API는 GET만 저장한다).
13. **보이게 한다.** "아직 올리지 못한 기록 N개"(`outbox`와 `photos`의 수)와 "반영하지 못한 기록"을 화면에 둔다.
14. **service worker는 앱 shell과 사진 bytes의 `GET`만 캐시한다.** `/v1/*`의 다른 응답은 route로 잡지 않는다.
15. **앱 갱신.** 새 service worker는 outbox가 빈 뒤에 켜진다. 옛 형식의 command가 새 서버로 가지 않는다.
16. **PWA 자산.** icon은 PNG 192·512·maskable과 `apple-touch-icon` 180이다. `user-scalable=no`를 쓰지 않는다. `navigator.storage.persist()`를 요청하고 `persisted()`의 결과를 제보의 자동 첨부에 넣는다. manifest를 정적 파일로 둘지 PWA plugin이 만들지는 증분 0에서 정한다.
17. **확인은 두 기기에서 한다.** Android(Chrome)에 설치한 또뚱이의 상태, iOS(Safari)에 설치한 journey의 상태.
18. **로그아웃은 기기에서 그 사람의 것을 모두 지운다.** 누르면 먼저 대기 쓰기를 올린다(시간을 정해 기다린다). 모두 올라가면 묻지 않고 지운다. 올리지 못한 쓰기나 거절된 기록이 남으면 그 수를 알리고 한 번 묻는다. 확인하면 그 사람의 DB를 통째로, 읽기 캐시, 사진 파일, 메모리, 쓴 사람이 적힌 브라우저 저장소의 키를 지우고, 취소하면 아무것도 지우지 않는다. 지운 뒤에는 로그인 화면에도 다음 사람의 화면에도 그 기록을 알리지 않는다. 초대 취소(403)는 영영 올릴 수 없으므로 묻지 않고 같이 지운다. 로그인 만료(401)는 읽기와 사진 캐시만 지우고, 쓴 것은 그 사람의 DB에만 남아 그 사람이 다시 로그인하면 올라간다.
19. **한 기기에 창이 몇 개든 모든 창이 쓰고 보낼 수 있다.** 설치한 앱과 브라우저 탭은 한 출처의 같은 IndexedDB와 같은 Web Locks를 쓴다. 답하는 창은 서로를 막지 않는다(Dexie는 다른 창이 새 버전이나 삭제를 요청하면 연결을 닫고 다음 질의에서 다시 연다). 막는 것은 답하지 못하는 창이다(브라우저가 얼린 탭, 읽기 한가운데서 멈춘 창). 실제 Chrome 세 창으로 확인했다(`apps/web/test/windows-three-browser.test.ts`).
    - **런타임에 DB 버전을 올리지 않는다.** 모양을 바꿀 때만 `connectStore`에 새 `version(…)`을 명시한다. 버전 2에서 `photoIntake`를 추가했다. 같은 번호에 표나 색인을 더하면 Dexie가 창마다 버전을 스스로 올린다. 새 버전·삭제 요청은 기존 연결이 닫힐 때까지 기다린다. `store-version-dom.test.ts`에서 기존 데이터의 이동과 같은 버전으로 다시 열기를 확인한다.
    - **얼리는 창은 연결을 놓는다.** 브라우저가 창을 얼리면(`freeze` event) 그 창은 연결을 닫고, 깨어나 첫 질의가 오면 Dexie가 다시 연다(`openDeviceStore`). 얼린 창이 연결을 쥐고 있으면 다른 창의 새 버전·삭제가 그 창을 기다린다. 한 번 연 연결이 다음 열기에서 DB가 없음을 만나면(얼어 있는 동안 다른 창이 로그아웃으로 지웠다) 새로 만들지 않고 열기를 접는다(`populate`).
    - **다른 탭 뒤의 창은 저장소를 읽지 않는다.** 다른 창이 쓸 때마다 모든 창에서 `outbox` 읽기가 하나씩 일어나고, 쓰기는 먼저 시작된 읽기가 끝나기를 기다린다. 느리거나 멈춘 창 하나가 앞 창의 쓰기를 5초 넘게 붙잡는다(개발 서버의 앱, 뒤의 탭 둘을 CPU 100배 늦추고 앞 창이 15번 쓰기: 읽기를 멈추기 전 9·9·4번이 접혔고 뒤 가장 느린 쓰기가 38ms였다). 뒤로 간 창은 구독을 끝내고 가진 행을 그대로 두며 앞으로 나오면 읽어 다시 듣는다(`shared/outbox/watched.ts`, `visibility.ts`).
    - **보내는 창은 저장소 읽기를 기다리다 잠금을 쥐고 있지 않는다.** 한 번의 저장소 접근은 5초까지만 기다리고(`STORE_READ_MS`) 넘으면 `unreadable`로 끝내 잠금을 놓는다. `steal`은 읽지 못하는 창에는 소용이 없다(가져간 창도 읽지 못한다). 간격은 닿지 않음과 같이 1초, 2초, 4초로 늘어 30초를 넘지 않는다.
    - **로그아웃은 다른 창을 기다리지 않는다.** DB 삭제는 모든 창이 연결을 놓아야 끝난다. 그래서 이 창의 연결로 모든 표를 한 트랜잭션에서 비운 뒤 삭제를 요청하고 4초까지만 기다린다(`eraseDeviceStore`): 그 뒤에도 쥔 창이 있으면 읽을 수 있는 것은 남지 않고 삭제는 그 창이 놓거나 닫힐 때 끝난다.
    - **다른 창이 사람을 지우면 이 창도 그 사람을 놓는다.** 답하는 창은 DB 삭제 요청에 연결을 영구히 닫고 저장소가 없다는 상태가 된다(`StoreClosed`: 쓰기는 가득 찼다는 말 없이 접고 서버에 누가 로그인했는지 다시 묻는다). 누가 로그인했는지의 표시가 다른 창에서 사라지면(`storage` event, 얼었다 깬 창은 `resume`이나 앞으로 나올 때 본다) 그 사람을 그리던 창은 읽은 것을 놓고 로그인 화면을 연다(`app/session.ts`).
    - **다른 창이 사람을 로그인시키면 로그인 화면에 있던 창도 따라간다.** 표시가 새로 생기면(같은 `storage` event, `resume`, 앞으로 나올 때) `/login`의 창은 로그인 라우트의 규칙을 다시 돈다(`router.invalidate()`): 알려진 사람은 가려던 곳이나 달력으로 가고, 달력이 서버에 누가 로그인했는지 묻는다. 거절·초대 취소 화면은 그대로 둔다(`app/session.ts`, `shared/auth/device.ts`).
    - **읽기 복사본은 창이 아니라 읽은 때로 합친다.** 창마다 메모리에 캐시가 있고 모두 `queryCache`의 한 행에 저장하므로, 마지막에 쓴 창이 이기면 뒤처진 창(다른 탭 뒤에 있던 탭, 다른 창이 보낸 쓰기를 읽지 않은 창)이 다른 창이 쓰기 뒤에 읽은 값을 옛 값으로 덮는다(QA 4회차 P2-2: 서버 값이 `open`인 줄을 연결 없이 열었더니 `done`). 저장은 쓰는 트랜잭션 안에서 읽기마다 `dataUpdatedAt`이 늦은 쪽을 남긴다(`mergeReads`, `shared/auth/persist.ts`). 앱이 뒤로 가거나 떠나는 순간(`visibilitychange`가 hidden, `pagehide`)에는 저장 간격(1초)을 기다리지 않고 바로 저장한다. 서버가 받은 쓰기를 다시 읽기 전에 앱이 닫히면 복사본은 쓰기 전 값으로 남는 틈은 그대로다: 연결이 있으면 다시 열 때 읽어 고쳐지고, 없으면 '마지막으로 본 모습' 띠가 그것을 말한다.
    - 확인하지 않은 것: Android 기기에서 직접 본 것은 없다. 거기서 막힘이 나던 정확한 계기(앱 창 하나와 탭 둘)는 실제 Chrome에서 같은 모양으로 재현하되 같은 기기에서 확인하지는 못했다.

## 받치는 기능

cloud-sync, pwa-install, 전 기능의 offline 쓰기.

## 버린 옵션

| 옵션 | 지금 | 이유와 근거 | 다시 볼 조건 |
|---|---|---|---|
| effect-local | 참고만 | 서버가 SQL 트랜잭션에 기대는데 `@effect/sql-d1`은 트랜잭션을 지원하지 않는다. npm에 없다. peer가 `effect ~4.0.0`이다. 한 사람의 pre-v1이다. 기기 쪽(OPFS의 SQLite)이 두 플랫폼의 설치한 PWA에서 도는지 문서가 말하지 않는다(비공개 자료 `04-effect-ecosystem` 3.7) | npm에 1.0이 나오고 effect 4.1 이상을 받는다. 서버를 Durable Object나 Postgres 위에 두게 된다 |
| IndexedDB를 직접 쓰기 | 안 씀 | journey가 관리되는 library를 허용했다. transaction과 schema upgrade를 직접 쓰지 않는다 | — |
| Effect의 `@effect/platform-browser` `IndexedDb*` | 안 씀 | unstable 표시가 붙어 있다(비공개 자료 `04-effect-ecosystem` 10장) | stable이 된다 |
| Background Sync(Android에서만) | 안 씀 | iOS에 없다. outbox를 비우는 길이 둘이 된다 | 두 플랫폼이 모두 지원한다 |
| Zero | 안 씀 | zero-cache container와 Postgres가 필요하다(https://zero.rocicorp.dev/docs/deployment) | — |
| Replicache | 안 씀 | 유지보수 모드다(https://replicache.dev/). 구조만 가져온다 | — |
| LiveStore | 안 씀 | 0.x다. 정본이 기기의 event log라 서버 use case가 판정하는 구도와 반대다(https://docs.livestore.dev/llms.txt) | 정본을 기기로 옮기기로 한다 |
| CRDT(Yjs, Automerge) | 안 씀 | 한 사람이 쓴다. 합칠 것이 없다. 지운 글이 복구 가능하게 남아 "완전히 지우기"와 부딪친다 | 두 사람이 같은 글을 함께 쓴다 |
| TanStack DB | 지금은 안 씀 | 1.0.0-rc다. 조회가 달 단위라 Query로 충분하다 | 화면 사이의 정규화가 필요해진다 |
| TanStack Query의 paused mutation 저장을 쓰기 대기열로 | 안 씀 | 저장이 persister의 주기에 달려 "쓰고 나서 받았다"를 지키기 어렵다 `[기억]` | — |
| WebSocket이나 SSE로 실시간 반영 | 지금은 안 씀 | 두 기기를 동시에 보는 일이 드물다 | 실시간 반영이 요구된다. 그때 Durable Object를 상태 없는 hint 채널로 얹는다([0016](0016-runtime-and-alternatives.md)) |
| event를 내려받아 기기에서 접기 | 안 씀 | 기기가 projection을 가지면 정본이 둘로 보인다 | 한 달 조회가 느리다 |
| 여러 command를 한 요청에 싣기 | 지금은 안 씀 | 하루 수백 개다 | 쌓인 command를 비우는 것이 느리다는 측정이 나온다 |
| service worker가 API 응답을 캐시 | 안 씀 | 캐시가 둘이면 어느 것이 최신인지 모른다. QUERY는 Cache API에 들어가지 않는다 | — |

## 결과

- 좋아지는 것: 서버가 받았다고 답한 것은 있다. 기기가 받았다고 한 것은 기기 저장소에 있다. 그 사이는 숫자로 보인다.
- 좋아지는 것: 두 플랫폼에 한 코드다. 플랫폼별 가지가 설치 안내 하나다.
- 치르는 것: outbox의 규칙(순서, 재시도, 거절 보관, 화면)은 직접 쓴다. Dexie는 저장만 맡는다.
- 치르는 것: Android에서 앱을 닫은 뒤의 전송을 포기한다. 다음에 열 때 나간다.
- 남는 위험: OS가 저장소를 비우면 보내지 않은 command를 잃는다. 막을 수 없다. online이면 바로 보내서 창을 줄이고, 올리지 못한 수를 늘 보인다.

## 확인하지 못한 것

- 설치한 앱에서 Google로 나갔다 돌아올 때 session이 유지되는지([0009](0009-auth-better-auth.md)의 절차로 두 기기에서).
- 두 기기의 앱 안에서 QUERY가 나가는지(증분 0).
- Dexie가 iOS의 홈 화면 앱에서 저장 공간 부족을 어떤 오류로 내는지. 증분 7에서 확인한다.
- vite-plus 1.8.0, `@cloudflare/vite-plugin` 1.70.1, `vite-plugin-pwa` 2.0.0의 `vp build`는 조사의 실험에서 통과했다(비공개 자료 `05-platform-and-sync` 4.4). 이 세션에서 다시 돌리지 않았다.
