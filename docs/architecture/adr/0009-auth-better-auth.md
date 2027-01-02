# 0009. better-auth, Google, 초대

상태: 제안(2026-11-26에 고침). 근거: 지정. 사용자가 better-auth, Google 로그인, 초대한 사람만 쓰는 것을 정했다. 기기가 iOS와 Android 둘이라는 것도 지정이다(2026-11-25). 2026-11-26에 결정 9의 `OPERATOR_EMAILS`를 배포 설정에 맞춰 secret으로 고쳤다.

## 맥락

Android(Chrome)와 iOS(Safari)에서 쓰기 시작한다. 구조는 여러 사람이고 몇 명이 쓰는지는 초대 목록이 정한다. 로그인은 사용자가 가장 먼저 만나는 일이다.

팀 저장소의 선례는 bard다: `betterAuth` + `drizzleAdapter` + `bearer` plugin(`bard/apps/gateway/src/auth.ts`). 거기는 Postgres이고 Node다. Workers와 D1 위의 선례는 내부에 없다.

better-auth 1.7의 사실 `[확인: 2026-11-24, 공식 문서와 npm]`.

- Cloudflare 지침이 있다. `nodejs_compat`가 필요하다(compatibility date 2026-08-04부터 기본). https://www.better-auth.com/docs/guides/cloudflare
- drizzle adapter는 따로 설치하는 package `@better-auth/drizzle-adapter`다. Promise를 돌려주는 drizzle instance를 받는다. `better-auth@1.7.27`의 peerDependencies는 `drizzle-orm ^0.45.2 || >=1.0.0-rc.1 <2.0.0`이다. 고정하는 버전은 1.7.28이고 peer가 같다(비공개 자료 `05-platform-and-sync` 7.1). Relations v2용 entry `@better-auth/drizzle-adapter/relations-v2`가 따로 있다. https://www.better-auth.com/docs/adapters/drizzle
- user를 만들기 전의 hook이 `false`나 `APIError`로 가입을 막는다. https://www.better-auth.com/docs/concepts/database
- Google provider는 `baseURL`이 맞아야 callback이 맞는다. ID token을 직접 받는 로그인도 있다. https://www.better-auth.com/docs/authentication/google

## 결정

1. **better-auth는 adapter module `account-better-auth` 안에만 있다.** application이 아는 것은 kernel의 `Authenticator`·`Authorizer`와 `account/Sessions` port다. better-auth의 type은 밖으로 나오지 않는다.
2. **`/api/auth/*`는 better-auth의 handler다.** edge가 그대로 붙인다. port의 spec 밖이고 `/v1`의 URL 규칙을 따르지 않는다.
3. **DB.** `account-better-auth`는 composition root(`app-layer.ts`)가 넘긴 D1 binding을 `drizzle-orm/d1`로 열어 `@better-auth/drizzle-adapter`의 `drizzleAdapter(db, { provider: "sqlite" })`에 넘긴다. `sql-d1`의 Effect client(`drizzle-orm/effect-d1`)는 Effect를 돌려주므로 넘길 수 없다. 그래서 이 adapter는 `sql-d1`을 import하지 않고 자기 instance를 갖는다. 그 instance는 `auth_*` 표만 알고 adapter 밖으로 나오지 않는다. 표는 better-auth CLI가 생성하고 `auth_` prefix를 붙인다. migration은 `drizzle-kit generate`다. 로그인 하나를 끝낼 때는 그 로그인의 알림 구독도 함께 없어져야 해서, 한 `batch`에 `auth_session`과 `push_subscriptions`의 문장이 같이 담긴다(#145). adapter끼리는 서로의 표를 모른다. `sql-d1`이 구독을 지우는 문장을 만들어 주면 이 adapter는 받은 문장을 세션 삭제와 같은 `batch`에 담기만 한다. 반대로 구독 등록은 "세션 행이 아직 있다"는 조건이 필요해, 이 adapter가 그 조건(drizzle `SQL`)을 만드는 함수를 내고 `sql-d1`의 upsert가 받는다. 둘을 잇는 것은 composition root다.
4. **provider는 Google 하나다.** scope는 `openid email profile`. 이메일과 비밀번호 로그인은 켜지 않는다.
5. **사람의 식별자는 Google의 `sub`다.** 이메일이 아니다 `[확인: https://developers.google.com/identity/openid-connect/openid-connect]`. 도메인 표의 `owner`는 better-auth의 user id다.
6. **초대.** `invites` 표(이메일, 초대한 사람, 상태)는 `account` module의 것이다. user 생성 전 hook에서 초대에 없거나 `email_verified`가 아니면 거절한다. hook은 composition root가 넘긴 초대 확인 함수(Promise)를 부른다. 그 함수는 entry의 runtime으로 `account` module의 query를 돈다. adapter가 `invites` 표를 직접 읽지 않는다. 초대는 가입하는 순간의 이메일로만 본다. 예외가 하나 있다(승인된 brief `.canon/changes/google-login/brief.md`의 "운영자 첫 가입"): `OPERATOR_EMAILS`에 든 이메일은 초대 없이 가입한다. `email_verified`일 때만이고, 아니면 다른 사람처럼 거절한다. 첫 운영자를 초대 표에 미리 넣는 일이 없다.
7. **초대 취소와 member의 자격.** 매 요청 `Authenticator`가 그 사람의 상태를 본다. 들어올 수 있는 사람은 둘이다: 취소되지 않은 초대로 가입한 사람, `OPERATOR_EMAILS`에 든 인증된 이메일의 사람. 어느 쪽도 아니면 다음 요청부터 `MEMBER_DENIED`(403)다. 초대를 취소한 사람이 그렇고, 초대 없이 가입한 운영자가 목록에서 빠졌을 때도 그렇다. session의 cookie cache는 5분 이하로 둔다.
8. **session.** cookie(httpOnly, secure, `SameSite=Lax`), 같은 출처. 30일이고 쓸 때마다 연장한다. 상한은 두지 않는다: 30일 안에 한 번이라도 쓰면 끝나지 않는다. 자기 로그인의 목록을 읽고 다른 로그인 하나를 끊는 것은 우리 계약의 `logins.list`와 `logins.delete`다(#145). 브라우저 로그인만 부를 수 있고, 끊긴 로그인은 다음 요청부터 401이며 그 알림 구독도 같은 `batch`에서 없어진다. 끝난 쿠키 로그인의 `AUTH_EXPIRED` 응답에는 `Clear-Site-Data: "cache"`를 싣는다. better-auth의 `list-sessions`와 `revoke-session`은 세션 token을 주고받아 쓰지 않는다. 결정 2의 handler에는 `POST /api/auth/revoke-sessions`와 `revoke-other-sessions`가 남아 있고, 그 길로 끊으면 알림 구독은 남는다. 마지막 연장에서 한 시간이 지난 첫 요청이 서버의 세션을 늘리고, 그 요청의 응답(문서, 파일, 실패 모두)이 better-auth의 `Set-Cookie`를 그대로 실어 기기의 cookie도 30일을 새로 얻는다. 끝난 로그인에 better-auth가 내는 cookie 지우기는 싣지 않는다(늦게 온 응답이 새 로그인을 지운다).
9. **운영자.** `OPERATOR_EMAILS`에 든 사람만 초대와 제보 관리 method를 부른다. 다른 사람의 기록을 읽는 method는 없다. 목록에서 빠지면 운영자 권한만 잃는다. 초대가 있으면 member로 남고, 없으면 결정 7대로 거절된다. `OPERATOR_EMAILS`는 Worker의 secret이다(`apps/api/wrangler.jsonc`의 머리 주석 `[확인: 2026-11-26]`. 이 ADR의 앞 판은 Var라고 적었다). 목록을 바꾸면 그 뒤의 요청부터 적용된다.
10. **`Authorizer`의 규칙은 하나다.** member는 자기 route의 resource만 다룬다.
11. **Google Cloud.** 동의 화면은 External, 게시 상태는 Testing(test user 100명) `[확인: https://support.google.com/cloud/answer/15549945]`. 초대한 사람을 test user로도 넣는다.
12. **CLI와 MCP.** 웹 설정에서 발급한 개인 token으로 부른다(제안). 같은 `Authenticator`가 cookie와 token을 둘 다 principal로 바꾼다. `/mcp`에서는 `HttpRouter`의 middleware가 `Authenticator`를 부른다([0003](0003-one-declaration-three-surfaces.md)).
13. **설치한 앱에서의 로그인은 두 기기로 확인한다.** iOS의 홈 화면 앱은 Safari와 저장소가 분리돼 있고 홈 화면에 추가하는 순간 cookie만 복사된다. Google로 나갔다 돌아올 때 session cookie가 어느 컨테이너에 남는지는 1차 출처에서 찾지 못했다. Android의 설치한 앱(WebAPK)은 Chrome을 껍데기로 쓴다. Chrome과 같은 profile을 쓰는지는 문서에 없다(모두 비공개 자료 `05-platform-and-sync` 4.1–4.2). 그래서 문서가 아니라 기기로 확인한다. 증분 1의 절차다.
    1. iPhone을 쓰는 사용자의 기기에서 dev Worker를 홈 화면에 추가하고 앱 안에서 로그인한다.
    2. 앱을 완전히 닫았다가 다시 열어 session이 남는지 본다. 이틀 뒤에도 본다.
    3. Android를 쓰는 사용자의 기기(Chrome이 설치한 앱)에서 같은 절차를 한다.
    4. 한쪽이라도 실패하면 Google의 ID token을 받아 better-auth의 `idToken` 로그인으로 바꾼다(redirect가 없다). redirect 방식과 함께 두지 않고 두 플랫폼 모두 교체한다.
14. **로그아웃(증분 1).** 웹이 better-auth의 sign-out endpoint(`POST /api/auth/sign-out` `[기억]`)를 불러 session을 끝내고 로그인 화면으로 간다. 다른 계정으로 로그인할 수 있다. 기기의 대기 쓰기는 지우지 않는다. `outbox`의 행에는 쓴 사람이 적혀 있고 outbox는 로그인한 사람의 행만 보낸다. 다른 계정이 로그인하면 앞 사람의 행은 보내지 않고 남으며, 같은 계정으로 다시 로그인하면 이어서 올라간다([0008](0008-sync-outbox-pwa.md). 승인된 brief `.canon/changes/cloud-sync/brief.md`의 "대기와 재시도"). 보내지 않은 기록이 있으면 로그아웃 전에 수와 함께 알리고 `로그아웃`과 `취소`를 보인다. 조회 캐시(`queryCache`)는 로그아웃할 때 지운다(제안. brief에 없는 것이다). 다음에 로그인한 사람에게 앞 사람의 기록이 보이지 않게 한다.

## 받치는 기능

google-login, cloud-sync(사람마다의 기록), 전 기능의 "다른 사람의 기록은 읽히지 않는다".

## 버린 옵션

| 옵션 | 지금 | 이유와 근거 | 다시 볼 조건 |
|---|---|---|---|
| Cloudflare Access | 안 씀 | 사용자가 better-auth를 지정했다. 로그인 화면이 Cloudflare의 것이고 초대 관리가 dashboard에 있다 | — |
| OAuth 직접 구현 | 안 씀 | session, cookie, callback, CSRF를 다시 만든다 | better-auth가 Workers의 CPU 한도를 넘는다 |
| 이메일을 식별자로 | 안 씀 | Google 문서가 금한다. 이메일은 바뀔 수 있다 | — |
| 초대를 Google Cloud의 test user 목록으로만 | 안 씀 | 앱 안에서 관리하지 못하고 취소가 바로 듣지 않는다 | — |
| API를 다른 도메인에 | 안 씀 | 3rd-party cookie가 되어 Safari ITP에 걸린다(https://www.better-auth.com/docs/concepts/cookies) | — |
| KV를 session의 secondary storage로 | 안 씀 | better-auth의 Cloudflare 지침이 쓸 수 없다고 한다 | — |
| magic link, passkey | 지금은 안 씀 | 메일 발송이 필요하다. Google 하나로 시작한다 | 사용자가 Google 로그인을 불편해한다 |
| 운영자 역할을 DB에 | 지금은 안 씀 | 운영자가 한 명이다. Var 하나면 된다 | 운영자가 여럿이 된다 |

## 결과

- 좋아지는 것: 로그인의 보안 코드를 직접 쓰지 않는다. 인증을 바꿔도 application은 그대로다.
- 치르는 것: better-auth의 표와 버전 올리기를 따라가야 한다. 요청마다 session 조회가 한 번 든다(cookie cache로 줄인다).
- 치르는 것: Testing 상태의 Google 앱은 refresh token이 7일에 끝난다 `[기억]`. 나봄로그는 Google API를 부르지 않고 로그인만 하므로 better-auth의 session에는 영향이 없다 `[INFERENCE]`. 증분 1에서 확인한다.

## 사용자가 정할 것

- CLI와 MCP의 자격 증명을 better-auth의 무엇으로 낼 것인가. MCP의 최신 revision은 서버를 OAuth 2.1 resource server로 본다. 개인 token으로 시작하는 것을 제안한다.

## 확인하지 못한 것

- 설치한 앱(iOS의 홈 화면 앱, Android의 Chrome이 설치한 앱)에서 Google로 나갔다 돌아올 때 session cookie가 유지되는지. 결정 13의 절차로 증분 1에서 확인한다.
- `idToken` 로그인으로 바꿀 때 Google의 ID token을 브라우저에서 받는 방법(Google Identity Services)이 두 플랫폼의 설치한 앱에서 도는지. 바꾸기로 할 때 확인한다.
- better-auth가 Workers 무료의 CPU 10 ms 안에 도는지([0015](0015-observability-cost-privacy.md)).
- `@better-auth/drizzle-adapter`가 drizzle 1.0.0-rc.6과 D1에서 실제로 도는지, 기본 entry와 `relations-v2` entry 중 무엇을 써야 하는지. peer 범위와 문서만 확인했다. 증분 1에서 정한다.

## 개정 (증분 9): CLI·MCP의 개인 token

CLI와 MCP의 열쇠는 better-auth의 `bearer` plugin이 아니다. 그 plugin은 로그인 세션의 token을 `Authorization` 헤더로 옮기는 것이어서 읽기 전용 권한, 사람당 5개 제한, 쓸 때 늘지 않는 90일 만료, 목록의 앞 글자 표시를 담지 못한다. 그래서 개인 token은 우리 표 `access_tokens`(값의 SHA-256, 앞 12자, 이름, 권한, 만든 날, 만료, 마지막으로 쓴 날)로 두고 `account` plugin의 `Authenticator`가 쿠키와 같은 자리에서 요청마다 판단한다. 웹 로그인은 계속 better-auth다. 로그아웃 응답에는 `Clear-Site-Data: "cache", "storage"`가 붙는다(쿠키는 better-auth).
