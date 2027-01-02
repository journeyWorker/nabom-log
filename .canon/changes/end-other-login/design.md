# 설계: 다른 기기 로그아웃

brief: `.canon/changes/end-other-login/brief.md`. 이슈 145, 결정 D152. 만드는 것은 다른 제품에서 정한 것을 따른 가정이다. 확인 창을 두는 것은 정했다(7절). 코드는 `545ec0ed`에서 읽고 `eb45ba0e`에서 다시 맞췄다. 여기 적은 것은 코드를 읽어 정한 계획이며, 6절의 migration 검사 말고는 실행해 확인한 것이 없다.

## brief를 읽는 법

| brief의 자리 | 이렇게 읽는다 |
| --- | --- |
| `brief.md:37` `목록과 확인 창에 글을 더하지 않는다` | 접근 키를 말하는 글을 더하지 않는다는 뜻이다. 확인 창의 설명과 목록 위의 한 줄은 그대로 있다 |
| `brief.md:98` 30일 넘게 쓰지 않은 잃어버린 폰 | 새 앱을 연 적이 있는 폰의 이야기다. 연 적이 없는 폰의 구독은 `login`이 비어 있어 다른 기기를 로그아웃할 때 지워진다 |
| `brief.md:56` 옛 알림 설정의 한 줄 | 로그아웃은 됐는데 답을 받지 못하면(연결 끊김, 다시 누르면 404) 지웠는지 알 수 없어 이 줄이 뜨지 않을 수 있다 |
| `brief.md:52` 연결이 없음의 `목록 위에` | 목록 아래에 둔다. 위에 두면 보는 중에 끊길 때 목록이 밀린다(D40) |
| `brief.md:33` `나머지는 마지막으로 쓴 때가 가까운 순서다` | 화면에 들어올 때의 순서다. 머무는 동안은 줄의 자리를 바꾸지 않고 늦게 읽힌 새 로그인은 끝에 붙인다(D40) |

## 1. 그림

설정의 줄과 로그인한 기기 목록의 그림은 비공개 자료의 logins-384.png다.

왼쪽은 설정, 오른쪽은 `로그인한 기기`다. 폭 384px이고 앱의 `Item`, `Card`, `MotionRow`, `Button`, `AppBar`로 그렸다. 데이터는 지어낸 것이다. 데스크톱의 Chromium으로 찍어 실기기와 글꼴이 다를 수 있다. 확인 창은 그림에 없다.

## 2. 요소마다 까닭

| 요소 | 목적 | 심미 | 당위 |
| --- | --- | --- | --- |
| 설정의 `로그인한 기기` 줄 | 잃어버린 폰을 끊으러 가는 길이다 | 옆의 줄과 같은 `SettingsRow`라 설정의 모양이 바뀌지 않는다 | 내 기록에 들어올 수 있는 것을 다루는 `접근 키`의 바로 아래다. 맨 아래의 `로그아웃`은 이 기기만 끝낸다 |
| 기기 이름 | 어느 기기인지 고른다 | 날짜 두 줄보다 크고 굵다 | 사람은 기기를 먼저 떠올린다. 브라우저는 같은 기기의 두 로그인을 가른다 |
| `지금 이 기기` | 손에 든 폰을 잃어버린 폰으로 잘못 고르지 않게 한다 | 이름 옆의 작은 굵은 글자다. 접근 키의 `곧 만료`와 같은 자리와 모양이다 | 이름이 같은 폰이 둘일 때 이것이 가장 빨리 가른다 |
| `마지막으로 쓴 날` | 잃어버린 뒤에 누가 썼는지 본다 | 옅은 작은 글자 한 줄이다 | 접근 키 화면이 이미 쓰는 말이다 |
| `로그인한 날` | 새 폰과 옛 폰을 가른다 | 위와 같은 글자라 한 덩어리로 읽힌다 | 브라우저가 폰의 모델 이름을 주지 않아 날짜가 대신한다 |
| `로그아웃` 단추 | 그 로그인을 끝낸다 | 접근 키의 `폐기`와 같은 `ghost`, 높이 44px이다 | 앱이 이미 쓰는 말이다(`docs/design/system/spec/03-copy.md` 3.1의 3). 낭독 이름은 `Android 폰 · Chrome 로그아웃`이다 |
| 확인 창 `ConfirmDialog` | 잘못 고른 줄을 끊기 전에 그만둔다 | 접근 키 `폐기`와 같은 창이다 | 누른 쪽에서 되돌릴 수 없고, 같은 모양의 목록은 같게 움직여야 한다 |
| 연결 없음과 오류 `Alert` | 왜 안 되는지와 다음에 할 일을 말한다 | 접근 키와 같은 자리에서 `Fade`로 열린다 | 토스트로 띄우면 잃어버린 폰이 끊겼는지 모른 채 지나간다(같은 문서 3.1의 7) |
| 옛 알림 설정을 지웠을 때의 `Alert` 한 줄 | 알림이 끊긴 다른 기기에서 앱을 열게 한다 | 위의 `Alert`와 같은 자리에서 `Fade`로 열린다 | 누른 일의 결과라 밀려도 되고(D40), 할 일이 있어 화면을 떠날 때까지 남는다 |

두지 않은 것: 화면 위의 설명 문장, 기기 그림, 위치, 로그아웃한 뒤의 토스트. 줄이 사라지는 것으로 끝난 것을 안다.

줄이 접히면 다음 줄이 손가락 밑으로 올라온다. 그때 다시 눌러도 확인 창이 열릴 뿐이라 다음 기기는 끊기지 않는다. 확인 창의 `로그아웃`을 0.35초 안에 두 번 누른 둘째 누름은 D149가 거른다.

## 3. 견준 화면

`forca design-ref search`에서 Muse의 기기 화면을 찾았다. 외부 화면 캡처는 0건이라 Discord와 Telegram은 공개된 화면 사진을 내려받아 보았다.

| 앱 | 화면 | 따른 것 | 따르지 않은 것 |
| --- | --- | --- | --- |
| Discord 폰 앱 (2024년 글의 사진) | `Current Device`와 `Other Devices` 두 묶음. 줄에 `Android · Discord Android`, 지역, `2 hours ago`, 오른쪽 `×`. 아래에 `Log Out All Known Devices` | 이름의 `기기 · 앱` 꼴, 지금 기기에는 끊는 단추가 없음, 줄 끝의 단추 | 화면 위의 설명 두 문단, 지역, 모두 로그아웃. `×`는 목록에서 치우는 것으로 읽혀 글자 단추로 한다 |
| Telegram (공식 블로그의 Android와 iPhone 사진, 오래된 판) | `Current session`이 맨 위, 줄마다 앱, 기기, IP와 나라, 마지막에 쓴 때 | 지금 기기를 맨 위에, 줄마다 마지막에 쓴 때 | IP와 나라, 줄을 밀어야 나오는 `Close`. 급할 때 찾지 못한다 |
| Muse 폰 앱 (직접 찍은 화면) | `현재 기기` 묶음에 사람이 붙인 기기 이름과 `활성 · Android` | 지금 기기를 말로 표시 | 기기에 붙인 이름. 웹 앱은 그 이름을 읽지 못한다 |

한 사람의 목록은 두세 줄로 보고, 묶음 제목 둘을 두지 않고 `지금 이 기기` 표시 하나로 가른다.

출처: [Discord 사진](https://www.guidingtech.com/how-to-log-out-of-discord-on-desktop-and-mobile), [Telegram 블로그](https://telegram.org/blog/sessions-and-2-step-verification).

## 4. 지금 구조에서 읽은 것

| 사실 | 있는 곳 | 뜻 |
| --- | --- | --- |
| 로그인은 `auth_session` 한 행이고 요청마다 읽는다. cookie 캐시가 없다 | `account-better-auth/index.ts` | 행을 지우면 다음 요청이 바로 401이다 |
| 그 행에 `user_agent`, `created_at`, `updated_at`이 이미 있다 | `account-better-auth/schema.ts` | 목록에 새로 저장할 것이 없고 전에 한 로그인도 나온다 |
| `updated_at`은 마지막 연장에서 한 시간이 지난 요청에만 바뀐다 | better-auth 1.7.28 `session.mjs` | 마지막으로 쓴 때는 한 시간까지 늦다. 날짜로만 보인다 |
| better-auth의 `list-sessions`는 로그인한 지 하루가 지나면 403이고, 답에 세션 token이 들어 있다 | 같은 파일의 `freshSessionMiddleware`, 기본 `freshAge` 86400 | 앱에서 쓸 수 없다. 우리 계약에 목록을 둔다 |
| `revoke-session`은 token을 받는다 | 같은 파일 | token을 화면에 내보내야 해서 쓰지 않는다 |
| 401을 들은 앱은 읽은 것을 치우고 로그인 화면을 연다. 올리지 못한 것은 그 사람의 저장소에 남긴다 | `app/session.ts`, `shared/auth/forget.ts`의 `lapseSession` | 끊긴 기기의 화면은 새로 만들 것이 없다 |
| 알림 구독 `push_subscriptions`에는 사람만 있고 어느 로그인인지 없다 | `schema/weather.ts`, `weather/send.ts` | 로그인만 지우면 잃어버린 폰에 일정 제목이 든 알림이 계속 간다. 이 변경에서 함께 막는다 |

이슈의 댓글이 말한 `revoke-other-sessions`는 다른 기기를 모두 끊는다. 고른 하나를 끊는 이 일에는 맞지 않는다.

## 5. 서버 계약

`AccountSpec`에 `tokens` 옆 컬렉션 `logins`를 더한다. 표면은 `http`뿐이다. CLI와 MCP에는 나오지 않는다.

| 일 | 입력 | 답 | 거절 |
| --- | --- | --- | --- |
| `logins.list` (`read`) | 없음 | `id`, `device`, `browser`(모르면 없음), `current`, `createdAt`, `lastUsedAt`(둘 다 ms) | 로그인 없음 401, 접근 키 403 |
| `logins.delete` (`destructive`) | `id` | `id`, `unboundDropped`(`login`이 빈 구독을 함께 지웠는가) | 401, 접근 키 403, `LOGIN_NOT_FOUND` 404, 지금 로그인이면 `LOGIN_CONFLICT` 409 |

- `id`는 `auth_session.id`다. cookie에 든 token이 아니어서 알아도 로그인할 수 없다. better-auth가 만든 글자라 `idSchema`의 꼴이 아니다. 영문자와 숫자 1~64자로 받는다.
- `device`는 `android-phone`, `android-tablet`, `iphone`, `ipad`, `mac`, `windows`, `other`다. `browser`는 `chrome`, `safari`, `samsung`, `edge`, `firefox`다. user agent에서 고르는 순수 함수를 `packages/domain`에 두고, 원문과 IP는 답에 넣지 않는다. 화면의 말은 웹의 문구 파일에 둔다.
- 목록은 `expires_at`이 지나지 않은 행만이고, 지금 로그인, 그다음 `lastUsedAt`이 가까운 순서다.
- 지우기는 `id`와 `user_id`를 한 조건으로 건다. 다른 사람의 번호는 없는 번호와 같은 404라 있는지도 알 수 없다.
- 지금 로그인을 알려면 `Principal`에 `login`(세션 id)을 더한다. `Sessions.resolve`가 이미 읽은 행에서 가져오므로 조회가 늘지 않는다. 지금 `SessionUser`에는 세션 id가 없다. `Authenticated`(`ports/authenticator.ts`)에 싣고 `admit`(`account/access.ts`)이 `Principal`로 옮긴다. 접근 키로 온 요청에는 없다. 기록(journal)에는 적지 않는다.
- 접근 키의 폐기처럼 outbox에 담지 않고 바로 보낸다.

### 알림 끊기

| 무엇 | 어떻게 |
| --- | --- |
| 구독에 로그인 적기 | `push_subscriptions`에 비어도 되는 `login` 열을 더하고, 등록할 때 요청의 `login`을 적는다 |
| 등록할 때 거르기 | 지금 `push-store.ts`의 `upsert`는 읽고 나서 삽입하거나 갱신한다. 이것을 `INSERT ... SELECT ... WHERE <그 login의 세션 행이 그 사람 것으로 있다> ON CONFLICT ... DO UPDATE ... RETURNING id` 한 문장으로 바꾼다. conflict target은 `endpoint`와 `(owner, id)` 둘이다. 쓴 행이 없으면 끝난 로그인이라 `AUTH_EXPIRED`다. 접근 키로 온 요청은 `login`이 없어 403이다 |
| 로그아웃할 때 | 그 사람(`owner`)의 구독 중 `login`이 비었거나 끊는 로그인의 id인 것을 지운다. 다른 로그인의 것은 남긴다 |
| 한 번에 | `sql-d1`이 위 삭제를 D1 문장으로 만들고, `app-layer`가 `mayJoin`처럼 그 함수를 `account-better-auth`에 넘긴다. 그 adapter는 세션의 주인을 확인한 뒤 `db.batch([받은 문장, 세션 삭제])`로 돌린다. 둘 다 되거나 둘 다 안 된다. 그 사람의 로그인이 아니면 batch 없이 404라 알림이 끊기지 않는다 |
| 옛 구독을 지웠는가 | 삭제 문장에 `RETURNING login`을 달아, 지운 행에 `login`이 빈 것이 있으면 답의 `unboundDropped`가 참이다. 화면은 그때만 목록 위에 한 줄을 띄운다 |
| 끝난 로그인의 알림 | 지금처럼 둔다. 쓰지 않아 끝난 로그인의 구독은 지우지 않고 보내기도 멈추지 않는다. `weather/send.ts`는 바꾸지 않는다 |
| 남은 기기의 알림 지키기 | 앱을 열었을 때 알림 허락과 브라우저의 구독이 있는데 서버의 목록에 이 로그인의 것으로 없으면 한 번 다시 등록한다. 목록의 항목에 `current`를 더한다. 알림을 켠 사람을 기기에 적고, 적힌 사람이 지금 사람과 다르면 다시 등록하지 않는다. 지금 구독은 `features/weather/model/use-notifications.ts`에서 사람이 누를 때만 만들고 앱을 열 때 도는 자리는 없어 새로 둔다 |

두 가지가 다 있어야 한다. 구독과 로그인을 따로 지우면 그 사이에 앱을 연 폰이 구독을 다시 등록한다. 한 번에 지워도, 지우기 전에 로그인 확인을 통과한 등록 요청이 지운 뒤에 행을 쓸 수 있다. 그래서 등록 문장이 세션 행을 같이 본다. 등록이 먼저면 batch가 함께 지우고, batch가 먼저면 등록은 아무것도 쓰지 않는다.

| 이 순서를 지키는 것 | 근거 |
| --- | --- |
| batch의 문장은 SQLite transaction 하나에서 차례로 돌고 함께 반영된다. 하나가 안 되면 아무것도 반영되지 않는다 | [D1 `batch()`](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch) |
| D1 database 하나는 한 번에 query 하나를 처리한다 | [D1 한도](https://developers.cloudflare.com/d1/platform/limits/) |
| 문장 하나도 transaction 안에서 돌고, 쓰기는 하나씩 차례로 된다 | [SQLite transaction](https://www.sqlite.org/lang_transaction.html), [isolation](https://www.sqlite.org/isolation.html) |
| 읽기 복제본은 Sessions API를 써야 거친다. 지금 코드는 `withSession`을 쓰지 않는다 | [D1 read replication](https://developers.cloudflare.com/d1/best-practices/read-replication/) |
| `SELECT`를 받는 upsert에는 `WHERE`가 있어야 하고, `ON CONFLICT`는 여럿 쓸 수 있다 | [SQLite UPSERT](https://www.sqlite.org/lang_upsert.html) |

문서로 확인했고 D1에서 실행하지는 않았다. 등록과 로그아웃 사이에는 틈이 없다. 남는 틈은 앱 밖의 길이다. `/api/auth/*`의 `revoke-sessions`, `revoke-other-sessions`로 세션을 끊으면 구독은 남아 알림이 계속 간다.

세션 행을 보는 조건은 `auth_session`의 표 정의가 필요하다. `sql-d1`이 그것을 import하면 BE-5에 걸리고, 표 이름을 SQL 글자로 적으면 검사는 지나도 `auth_*`를 한 adapter만 읽는 것이 깨진다. 그래서 `account-better-auth`가 조건(drizzle `SQL`)을 만드는 함수를 내고 `app-layer`가 `PushStoreD1`에 넘긴다. 구조 규칙은 바꾸지 않는다.

`auth_*` 표와 구독을 한 `batch`에 담는 것은 ADR 0009의 결정 3(그 표는 `account-better-auth`의 instance만 안다)에 닿는다. 그 adapter는 구독 표를 모른 채 받은 문장만 batch에 담아, adapter끼리 import하지 않는다(BE-5). 짓는 때 ADR에 이것을 함께 적는다.

알림을 끄면 브라우저의 구독도 없어지므로, 다시 등록하는 규칙이 사람이 끈 알림을 켜지 않는다. 로그인이 만료돼 같은 사람이 새로 로그인한 때도 이 규칙이 구독을 새 로그인에 묶는다.

알림을 켠 사람의 기록은 켤 때 적고, 기록이 없는 기기는 서버의 목록에 이 브라우저의 구독이 지금 사람의 것으로 있을 때 적는다. 로그인이 끝나도 지우지 않는다. 그래서 A의 로그인이 끝난 브라우저에 B가 로그인해도 A가 켠 알림이 B의 것으로 등록되지 않는다. 기록이 없고 서버의 목록에도 없으면 옛 구독이 끊긴 남은 기기로 보고 다시 등록한다. A가 새 앱을 한 번도 열지 않은 브라우저에 B가 처음 로그인하는 때는 이 규칙으로 가리지 못한다.

### 끝난 로그인의 사진

cookie 로그인의 `AUTH_EXPIRED` 응답에 `Clear-Site-Data: "cache"`를 싣는다. 사진은 `private, immutable`로 1년까지 HTTP 캐시에 남고(`photo-files.ts`), 401에서 앱이 치우는 것은 Cache Storage와 읽기 사본뿐이다. `"storage"`는 싣지 않는다.

| 확인한 것 | 근거 |
| --- | --- |
| `"cache"`는 network cache와 브라우저의 다른 캐시를 지운다. IndexedDB, `localStorage`, service worker 등록을 지우는 것은 `"storage"`다. 그래서 올리지 못한 기록과 사진의 저장소는 남는다 | [W3C 초안](https://w3c.github.io/webappsec-clear-site-data/) 4.2.3, 4.2.5, [MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Clear-Site-Data) |
| iPhone Safari는 17부터 `"cache"`를 지원한다. 홈 화면 앱에서 도는지는 자료에 없다 | [MDN 호환 자료](https://github.com/mdn/browser-compat-data/blob/main/http/headers/Clear-Site-Data.json) |
| Android Chrome은 부분 지원이다. 127부터도 탭을 새로 읽거나 새 탭에서 열기 전에는 캐시에서 읽을 수 있고, 몇 초 멈출 수 있다(crbug 364634040, 40233601) | 같은 호환 자료 |
| credentials를 실은 요청의 network 응답에서만 처리하고 service worker가 만든 응답에서는 처리하지 않는다. 지금 `sw.ts`는 `/v1`을 가로채지 않는다 | 같은 초안 3.2, 5.2 |

로그인 cookie는 남으므로 그 기기의 다음 401에도 같은 header가 실린다. Chrome의 멈춤이 로그인 화면을 늦추는지는 실행해 보지 않았다.

## 6. 버전, 이전 데이터, 되돌리기

| 항목 | 정한 것 |
| --- | --- |
| `CONTRACT_VERSION` | 하나 올린다(지금 15. 15는 하루의 메모가 썼다). 다른 변경이 먼저 올리면 그다음 번호다 |
| `MIN_CLIENT_CONTRACT` | 13 그대로. 더하기만 해서 옛 앱이 잘못 쓰거나 그릴 것이 없다. `BREAKING_CONTRACTS`에 넣지 않는다 |
| 올릴 때 치르는 것 | 버전이 바뀌면 기기에 저장한 읽기를 한 번 버린다. 연결된 채 열면 다시 읽는다. 올리지 못한 기록은 그대로다 |
| migration | `push_subscriptions.login` 열 하나(`ALTER TABLE ... ADD login text`). 옛 행은 비어 있다. `auth_session`은 바꾸지 않는다. `tools/lib/migration-safety.ts`의 `unsafeStatements`에 이 문장을 넣으면 걸리는 것이 없다. 파일은 지금 main에서 `drizzle-kit generate`로 새로 만든다 |
| 앞 버전의 Worker | 새 열을 읽지도 쓰지도 않아 그대로 돈다(`push-store.ts`를 읽어 정했고 실행하지 않았다). 삽입하면 `login`이 비고, 같은 endpoint를 갱신하면 옛 `login`이 남는다. 앞 버전은 등록할 때 세션을 보지 않는다. 다시 새 서버가 서면 앱을 열 때 지금 로그인으로 다시 등록되고, `login`이 빈 구독은 다음 로그아웃 때 지워진다 |
| 옛 앱 | 목록 화면이 없을 뿐이다. 옛 앱의 기기도 새 앱에서 로그아웃할 수 있다 |
| 되돌리기 | 설정의 줄을 뺀 웹을 내고 서버와 열은 둔다. 서버를 옛 계약으로 되돌리면 새 앱의 요청이 모두 `잠시 뒤 다시`로 기다리므로 쓰지 않는다. `deploy:prod`는 배포 전에 D1 Time Travel 북마크와 앞 Worker 버전으로 돌리는 명령을 `.deploy-bookmarks.log`에 남긴다(둘 다 `tools/deploy-prod.ts` 머리에 아직 해 보지 않았다고 적혀 있다). Worker 버전에는 웹 파일도 실려 있고, 북마크 복원은 그 뒤에 적은 기록까지 되돌린다 |
| 되돌릴 수 없는 것 | 끝낸 로그인은 돌아오지 않는다. 그 기기에서 다시 로그인한다 |

## 7. 정한 것과 버린 길

| 물음 | 정한 것 | 버린 길과 까닭 |
| --- | --- | --- |
| 연결이 없을 때 누르면 | 눌리지 않고 이유를 말한다 | 담아 두었다 보내기: 아직 안 끊겼는데 끊긴 줄 안다 |
| 확인 창 | 접근 키의 `폐기`처럼 한 번 묻는다. 제목에 동작과 대상, 설명에 잃는 것, 단추에 동작 동사를 쓴다(`03-copy.md` 3.1의 6) | 묻지 않기: 같은 모양의 목록이 다르게 움직이고, 누른 쪽에서 되돌릴 수 없고, 빠른 두 번 누름에 다음 기기가 끊긴다 |
| 로그아웃과 등록이 겹칠 때 | 등록할 때 세션 행을 본다 | 보낼 때 거르기: 쓰지 않아 끝난 로그인의 알림까지 멈춘다 |
| 쓰지 않아 끝난 로그인의 알림 | 지금처럼 온다 | 지우거나 멈추기: 로그아웃을 누르지 않았는데 알림이 끊긴다 |
| 옛 구독이 함께 지워질 때 | 목록 위에 한 줄 | 확인 창에 적기: 설명은 한 문장이고, 지울 것이 있는지는 끊은 뒤에 안다 |
| 지금 이 기기 | 단추가 없고 서버도 거절한다 | 여기서도 로그아웃: 설정의 `로그아웃`은 올리지 못한 기록을 묻고 지운다. 같은 말이 두 가지로 움직인다 |
| 끊긴 기기의 올리지 못한 기록 | 남긴다 | 지우기: 잘못 누르거나 폰을 찾으면 기록을 잃는다 |
| 끊긴 기기의 말 | 없음 | 이유 말하기: 주운 사람에게 하는 말이 된다 |
| 끊기는 때 | 다음 요청부터 | 알림으로 바로 치우기: 브라우저는 보이지 않는 알림을 허락하지 않고 연결 없는 폰에는 가지 않는다 `[기억]` |
| 모델 이름 | 묻지 않는다 | `Sec-CH-UA-Model`: Chrome만 주고 저장할 열과 응답 헤더가 는다. 같은 이름의 폰이 셋이 되면 다시 본다 |
| 목록을 읽고 지우는 길 | adapter가 `auth_session`을 직접 읽고 지운다 | better-auth의 API: 4절의 이유 |

Chrome은 Android 폰의 모델을 `K`로 가리고 폰과 태블릿은 `Mobile`로 구별하게 한다([Chromium](https://www.chromium.org/updates/ua-reduction/)). iPad의 Safari는 Mac으로 알리는 때가 있어 `Mac · Safari`로 보일 수 있다 `[기억]`.

## 8. 문구

새 파일 `messages/ko/logins.json`에 둔다. 설정의 줄 이름만 `settings.json`이다.

| 자리 | 문구 |
| --- | --- |
| 설정의 줄, 화면 제목 | 로그인한 기기 |
| 지금 기기 | 지금 이 기기 |
| 날짜 | 마지막으로 쓴 날 12/21 / 로그인한 날 11/28 |
| 단추, 낭독 | 로그아웃 / {이름} 로그아웃 |
| 확인 창 | ‘{이름}’ 로그아웃 / 마지막으로 쓴 날 {날짜}, 로그인한 날 {날짜}인 기기는 다시 로그인해야 쓸 수 있어요. / 로그아웃, 취소 |
| 기기 | Android 폰, Android 태블릿, iPhone, iPad, Mac, Windows PC, 알 수 없는 기기 |
| 브라우저 | Chrome, Safari, 삼성 인터넷, Edge, Firefox |
| 목록을 읽지 못함 | `ReadError`에 제목 `로그인한 기기를 불러오지 못했어요`만 준다. 둘째 줄과 단추는 그 컴포넌트의 것이다 |
| 옛 구독을 지웠을 때 | 비 소식을 받던 다른 기기가 있으면 앱을 한 번 열어 주세요. 그래야 다시 알려 드릴 수 있어요. |
| 연결 없음과 오류 | brief의 F2 표 |

## 9. 구현 나누기

| 몫 | 파일 |
| --- | --- |
| 계약과 kernel | `packages/contract/src/{account,errors,failures,failure-codes,failure-parts,client,weather}.ts`, `packages/kernel/src/call.ts`, `apps/api/src/edge-http/status.ts`, `bun run gen` |
| 서버 | `packages/domain`의 기기 이름 함수, `application/src/ports/{sessions,authenticator,push-store}.ts`, `application/src/account/{plugin,access}.ts`, `application/src/weather/plugin.ts`, `adapters/src/account-better-auth/index.ts`, `adapters/src/sql-d1/{push-store.ts,index.ts,schema/weather.ts}`, `apps/api/src/app-layer.ts`, `apps/api/src/edge-http/respond.ts`의 `Clear-Site-Data`, migration, `PushStoreD1`을 만드는 시험 |
| 웹 | `pages/logins/`(`pages/tokens`의 목록을 본뜬다), 경로 `/settings/logins`(`routes/_app.settings.logins.tsx`), `settings-page.tsx`, `settings-row.tsx`, 화면 이름(`routes/-app-pending.tsx`, `features/feedback-form/model/screen-names.ts`), 600px부터의 대화상자(`widgets/app-shell/model/tabs.ts`의 `opensAsDialog`), `shared/api/operations-account.ts`, 확인 창, 목록 위의 한 줄, 앱을 열 때 알림 다시 등록과 알림을 켠 사람의 기록, 문구와 `project.inlang/settings.json`, `apps/web/mocks`(`account/`, `envelope.ts`) |
| 문서 | `docs/design/decisions/decisions.json`의 D152(`decisions.gen.md`를 다시 만든다), `docs/design/system/spec/03-copy.md` 3.1의 6번에 `다른 기기 로그아웃`을 더하고 3.2의 표, `docs/architecture/adr/0009-auth-better-auth.md`의 결정 3과 8, `docs/architecture/architecture-tables.json`의 module-r11(필요한 것에 구독 삭제 문장 함수를, 내는 것에 세션 조건 함수를 더하고 생성 문서를 다시 만든다) |

시험은 넷이다.

- API: 다른 사람의 번호, 접근 키(목록 읽기와 지우기 둘 다), 지금 로그인의 거절. 지운 로그인의 다음 요청은 401이고 `Clear-Site-Data: "cache"`가 실린다.
- API: 로그아웃한 로그인의 구독과 `login`이 빈 구독만 없어지고, 빈 것을 지웠을 때만 `unboundDropped`가 참이다. 다른 사람의 번호로는 아무 구독도 없어지지 않는다. 지우기가 실패하면 로그인과 구독이 둘 다 남는다.
- API: 로그인 확인을 통과한 등록을 로그아웃 뒤에 쓰게 하면 새 endpoint도 같은 endpoint도 아무 행을 쓰지 않는다. 남은 기기에는 알림이 간다. 쓰지 않아 끝난 로그인의 구독은 남고 알림이 간다.
- 웹: 연결 없을 때 단추, 확인 창의 `취소`, 이미 끝난 로그인, 같은 자리의 빠른 두 번 누름, 다른 사람이 켠 알림을 다시 등록하지 않음, `unboundDropped`일 때만 뜨는 한 줄.

운영 전 확인 절차:

1. 이 변경 전 커밋의 Worker를 `login` 열을 더한 시험 DB에 붙여 한 번 돌린다. 알림 구독의 등록(새 endpoint와 같은 endpoint 다시), 목록, 해제, 비 소식 보내기가 도는지 본다. 이것을 하기 전에는 운영 DB에 열을 더하지 않는다.
2. Android Chrome에서 끊긴 기기의 앱을 열어 로그인 화면이 뜨기까지의 시간을 보고, 전에 본 사진의 주소를 새 탭에서 열어 본다. iPhone에서 보지 못하면 `iPhone 미확인`으로 적는다.

## 10. D152에 적을 것

- 제목: 다른 기기의 로그인은 확인 창에서 한 번 묻고 끝낸다
- 결정: 설정의 `접근 키` 아래 `로그인한 기기`에서 기기마다 이름, 마지막으로 쓴 날, 로그인한 날을 보인다. `로그아웃`을 누르면 접근 키 `폐기`와 같은 확인 창이 뜬다. 거기서 `로그아웃`을 누르면 그 로그인과 알림이 끝나고 다음 요청부터 거절된다. 지금 이 기기에는 단추가 없다. 끊긴 기기의 올리지 못한 기록은 남는다. `login`이 빈 옛 구독을 함께 지웠으면 목록 위에 한 줄로 알린다. 쓰지 않아 끝난 로그인의 알림은 지금처럼 온다.
- 까닭: 같은 모양의 목록은 같게 동작해야 하고, 누른 쪽에서 되돌릴 수 없고, 빠르게 두 번 눌러 다음 기기가 끊기는 것을 막는다.
- 버린 것: 확인 없이 끊기, 모두 로그아웃, 연결 없을 때 담아 두기.
