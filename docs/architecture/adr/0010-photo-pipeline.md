# 0010. 사진

상태: 제안(2026-11-25에 고침). 근거: 장수를 제한하지 않는다는 것과 압축을 한다는 것은 지정(2026-11-25의 말, 아래 맥락). 압축을 기기에서 하는 것은 제안. "사진의 위치 정보를 저장하지 않는다"는 개인 자료 원칙에서 온다.

## 맥락

journey의 말(2026-11-25): "첨부할 수 있는 이미지 수는 당장은 제한하지말고. 대신 클라이언트에서 미리 압축해서 주거나 서버에서 압축하는 cloudflare 의 image 관련 기능을 쓰든 해야겠지."

프로토타입은 사진을 원본 크기의 base64로 localStorage에 넣었다. 몇 장이면 5 MB를 넘고 저장이 조용히 실패했다(`docs/reverse-spec/prototype-analysis.md` §6의 결함 목록).

이 ADR의 앞 판은 하루 1장과 아이폰만을 전제했다. 둘 다 바뀌었다. 사진은 몇 장이든 붙고, 기기는 Android(또뚱이)와 iOS(journey)다.

압축할 곳은 둘이다.

- 기기. 브라우저가 줄이고 다시 인코딩한 뒤 메타데이터 세그먼트를 잘라 낸다.
- 서버. Cloudflare Images가 변환한다. Workers 무료 요금제는 호출당 CPU가 10 ms라 Worker 자신은 다시 인코딩하지 못한다 `[확인: https://developers.cloudflare.com/workers/platform/limits/]`.

두 플랫폼의 사실(비공개 자료 `05-platform-and-sync` 3.1–3.2가 MDN browser-compat-data와 WebKit의 bug에서 확인).

- `createImageBitmap`의 크기 지정과 `imageOrientation: "from-image"`는 Android Chrome과 iOS Safari 15 이상에 있다.
- Safari의 canvas는 WebP를 인코딩하지 못한다.
- iOS의 파일 입력은 2024-03부터 `accept`가 이미지 형식을 제한하고 HEIC를 포함하지 않을 때만 HEIC를 JPEG로 바꿔 넘긴다(https://bugs.webkit.org/show_bug.cgi?id=267277). `image/*`로 두면 HEIC 원본이 넘어올 수 있다.

## 결정

1. **장수의 한도가 없다.** 하루에 몇 장이든 붙인다. setup에 장수 option이 없다.
2. **한 장의 크기에는 상한이 있다(제안).** 올라오는 사진은 장당 3 MB까지다. 넘으면 `PHOTO_TOO_LARGE`다. 기기가 줄인 결과는 그보다 작다. 장수가 아니라 잘못 올라온 큰 파일을 막는다.
3. **기기에서 줄인다.** 웹 워커에서 ExifReader로 JPEG·PNG·WebP의 헤더를 읽는다. 브라우저 디코더에 크기와 회전을 지정한다. 파일의 브랜드로 HEIF와 AVIF를 구분해 HEIF는 libheif로, AVIF는 브라우저 디코더로 보낸다. 긴 변 2048 px 본과 512 px 썸네일을 만들며, 전체 크기의 canvas는 만들지 않는다.
4. **형식은 JPEG 하나다.** 두 플랫폼이 모두 인코딩하는 형식이다.
5. **파일 입력은 `accept="image/*"`다.** 여러 장을 한 번에 고른다. 파일 공급자가 선택한 파일을 놓기 전에 모든 바이트 읽기를 시작한다. MIME 타입이 비어 있어도 파일 헤더로 판별한다.
6. **EXIF는 기기에서 지우고 서버가 확인한다.** 다시 인코딩했다고 EXIF가 없어지지는 않는다. WebKit의 canvas JPEG에는 Exif와 IPTC가 실린다. 그래서 웹이 다시 인코딩한 JPEG에서 APP 세그먼트(Exif·IPTC 등)를 잘라 내고 `checkJpeg`로 다시 검사한 뒤 올린다. 서버는 올라온 bytes의 앞부분에서 EXIF segment를 찾고, 있으면 `PHOTO_INVALID`로 거절한다. 서버가 지워 주지 않는다.
7. **파일은 최대 세 장씩 동시에 올린다.** 웹에서 Uppy Core와 XHR Upload를 사용한다. 한 장마다 `POST /v1/photos` 한 번으로 multipart의 `id`, `image`, `thumbnail`, 각 SHA-256을 보낸다. 서버는 R2에 파일 두 개(`u/<owner>/p/<photoId>/<variant>.jpg`)를 쓰고 D1의 업로드 표에 한 행을 삽입한다. 이 경로에서는 저널 head를 읽거나 갱신하지 않으므로 [증분 0에서 측정한 command 쓰기 경합](../measurements/increment-0.md)이 발생하는 경로와 다르다.
8. **붙이기와 떼기는 다른 command다.** `POST /v1/photos/{id}/attach`에 `{ day }`, `POST /v1/photos/{id}/detach`. 이때 `record/PhotoAttached`, `record/PhotoRemoved` event가 생긴다. 이 command들은 outbox를 지난다([0008](0008-sync-outbox-pwa.md)). 한 사진은 한 날에만 붙는다.
9. **읽기는 Worker가 내보낸다.** `GET /v1/photos/{id}/image`와 `GET /v1/photos/{id}/thumbnail`이 session과 주인을 확인한다. R2 bucket은 공개하지 않는다. 응답은 `Cache-Control: private, immutable`이고 service worker가 캐시한다. 그날의 사진과 순간 모음은 `QUERY /v1/photos`에 `{ "where": { "day": … } }`다([0003](0003-one-declaration-three-surfaces.md)).
10. **메타를 저장하지 않는다.** 위치, 기기, 찍은 시각, 날씨를 저장하지 않는다. 저장하는 것은 id, 날짜, 순서, 크기, SHA-256이다.
11. **원본 바이트를 줄이기 전에 계정별 기기 DB에 담는다.** 고른 날짜도 함께 저장한다. 다른 날짜나 화면으로 가도 줄이기를 계속하고, 앱을 다시 열면 같은 계정의 남은 파일을 이어서 처리한다. 사진을 다 줄이면 원본을 지우면서 두 JPEG와 붙이기 command를 한 트랜잭션으로 담는다. 연속된 사진은 최대 세 장씩 파일을 전송하고, 묶음의 응답이 끝나면 성공한 사진의 붙이기 command를 순서대로 보낸다. 붙이기가 반영되기 전까지 줄인 파일을 기기에 남긴다.
12. **정리.** 올렸지만 24시간 안에 붙이지 않은 업로드는 Cron이 지운다.
13. **제보의 스크린샷도 같은 길을 지난다.** 기기에서 다시 인코딩해 세그먼트를 잘라 내고 서버가 EXIF를 거절한다([0013](0013-feedback-to-github.md)).

용량(추정. 장당 본과 thumbnail을 합쳐 1.2 MB, 두 사람).

| 한 사람이 하루에 | 연 증가 | R2 무료 10 GB까지 |
|---|---|---|
| 1장 | 0.9 GB | 약 11년 |
| 3장 | 2.6 GB | 약 4년 |
| 10장 | 8.8 GB | 약 1년 |

무료를 넘으면 GB-월 $0.015다 `[확인: https://developers.cloudflare.com/r2/pricing/]`. 100 GB를 두면 월 $1.35다. 올리기는 사진마다 쓰기 둘이라 class A의 무료 100만 건에 닿지 않는다.

B안: Cloudflare Images(비공개 자료 `05-platform-and-sync` 3.3이 Cloudflare 문서에서 확인).

| | 기기에서 줄이기(지금) | Cloudflare Images(B안) |
|---|---|---|
| 원본 | 서버에 닿지 않는다 | Worker가 원본을 받아 Images binding에 넘긴다. 위치 정보가 든 bytes가 서버를 지난다 |
| 한도 | 없다 | 월 5,000 unique 변환이 무료다. 사진마다 변환 둘이면 월 2,500장이다. 넘으면 과금 없이 새 변환이 오류가 된다. 유료는 1,000건당 $0.50다 |
| EXIF | 웹이 다시 인코딩한 JPEG에서 세그먼트를 잘라 내고 `checkJpeg`로 다시 검사하며, 서버가 한 번 더 검사한다 | binding은 `metadata` parameter를 노출하지 않는다. 기본은 copyright 태그만 남긴다 |
| HEIC | 원본이 넘어오면 libheif로 디코딩한다 | 입력으로 받는다 |
| 경로 | 하나 | 하나. 기기 경로를 지우고 바꾼다 |

전환 조건: 한 플랫폼에서 사진을 디코딩하지 못하거나 큰 사진을 줄일 때 앱이 종료된다. 원본이 서버를 거치므로 전환 여부는 journey가 정한다. 두 경로를 함께 두지 않는다.

## 받치는 기능

day-photo, moments-gallery, calendar-month(사진 표시), backup-export(사진 묶음), feedback-report(스크린샷).

## 버린 옵션

| 옵션 | 지금 | 이유와 근거 | 다시 볼 조건 |
|---|---|---|---|
| 하루 장수의 한도(앞 판의 하루 1장) | 안 씀 | journey: 당장은 제한하지 않는다. 비용이 한도를 요구하지도 않는다(위 표) | — |
| Cloudflare Images를 쓰기 경로에 | 지금은 안 씀(B안) | 위 표. 원본이 서버를 지난다 | 위 전환 조건 |
| 기기와 서버 둘 다에서 압축 | 안 씀 | 같은 일의 길이 둘이다 | — |
| Worker에서 직접 다시 인코딩 | 안 씀 | CPU 10 ms로는 못 한다 | — |
| R2 presigned URL로 바로 올리기 | 안 씀 | R2 binding은 presigned URL을 만들지 못한다. S3 자격 증명이 따로 필요하다 `[확인: https://developers.cloudflare.com/r2/api/s3/presigned-urls/]`. 사진은 장당 3 MB 이하다 | 수십 MB 파일을 올린다 |
| R2 공개 bucket + 추측하기 어려운 key | 안 씀 | link가 새면 누구나 본다 | — |
| D1에 사진을 넣기 | 안 씀 | 행 크기가 2 MB까지이고 DB가 500 MB다 | — |
| 원본을 그대로 보관 | 안 씀 | 위치 정보가 들어 있다 | 본인이 원본 보관을 원한다 |
| WebP나 AVIF로 인코딩 | 안 씀 | Safari의 canvas가 WebP를 인코딩하지 못한다. 형식이 플랫폼마다 갈린다 | 여러 형식이 필요해진다. 그때는 읽는 쪽에서 변환한다 |

## 결과

- 좋아지는 것: 저장이 실패하지 않는다. 위치 정보가 서버에 닿지 않는다. 서버 CPU를 쓰지 않는다. 두 플랫폼에 한 경로다.
- 치르는 것: 원본 화질을 잃는다. 2048 px면 화면에서는 차이가 없다 `[INFERENCE]`.
- 치르는 것: 여러 장을 고르면 기기에서 한 장씩 줄이는 시간이 필요하다. 전송하는 묶음에서는 가장 늦은 업로드가 끝날 때까지 붙이기를 기다린다.
- 치르는 것: 한 사진이 여러 날에 붙지 않는다.

## journey가 정할 것

- 뗀 사진의 bytes를 언제 지우는가. 30일 뒤를 제안한다. event는 남는다([0004](0004-journal-and-projections.md)).
- 기기 압축이 한 플랫폼에서 서지 않으면 Cloudflare Images로 갈 것인가.

## 확인하지 못한 것

- iPhone에서 48 MP 사진을 줄이는 동안 앱이 종료되지 않는지. 증분 5에서 journey의 기기로 확인한다.
- Android Chrome에서 같은 경로가 도는지. 증분 5에서 또뚱이의 기기로 확인한다.
- (정정됨) 다시 인코딩한 JPEG에 EXIF가 실리지 않는다는 기억은 WebKit canvas JPEG에서 틀렸다(Exif·IPTC가 실린다). 웹이 세그먼트를 잘라 내고 `checkJpeg`로 다시 검사하며, 서버의 검사가 마지막으로 잡는다.
- 달력과 "이 달의 한 장"이 여러 장 가운데 어느 사진을 보이는지. 디자인이 정한다.
