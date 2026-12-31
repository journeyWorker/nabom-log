# 에셋

Source: `docs/design/direction.md` §7.2, `docs/design/characters/README.md`. 원본은 저장소 밖 비공개 자료의 `assets/`(원본 시트 4장, 처리 스크립트 `process_assets.py`(저장소에는 `tools/process_assets.py`)·`make_icons.py`, 결과 `cutouts/`, 글꼴 원본 `fonts/Gaegu-Bold.ttf`)에 있고, 앱이 쓰는 것은 `apps/web/` 안에 복사돼 있다.

## 4.1 직접 그린 SVG

파일은 `apps/web/src/shared/ui/art/`에 둔다.

모두 React 컴포넌트다. 색은 `var(--color-*)`로 읽어 token이 바뀌면 같이 바뀐다. 장식이 기본이라 `aria-hidden`이고, 뜻이 있으면 `title`을 준다. 상태, 모션, 한글 문구가 없다.

| 컴포넌트 | 모양 | 크기 |
|---|---|---|
| `StickerDisc({category})` | 흰 테두리 다이컷 원, 카테고리 색 면, 아주 옅은 광택 호, 가운데 작은 새싹 음각 | 기본 28 |
| `StickerSlot` | 점선 원 12칸. 바깥 지름이 `StickerDisc`와 같다 | 기본 28 |
| `AcornSticker` | 흰 테두리 도토리. 보너스(일찍 해냄) 스티커 | 기본 32 |
| `PenArrow`, `PEN_ARROW_VARIANTS` | 손글씨 화살표 3종. 열린 단일 획(화살대 1, 화살촉 2)이라 `pathLength`로 그릴 수 있다 | 폭 40 |
| `CheckMark` | 손으로 그은 체크 한 획 | |
| `Icon*` 16종 | 24 격자, stroke 2, 끝 둥글게, `currentColor`: ChevronLeft/Right, Plus, Close, ArrowRight, Calendar(탭), Cloud(탭 `언젠가`), Sprout(탭 `성장 & 사진첩`), More, Repeat, Trash, WifiOff, Share, PlusSquare, Info, Photo | 기본 24 |

탭 `언젠가`의 아이콘은 구름이다. 정해진 때가 없기 때문이다.

## 4.2 캐릭터 컷아웃

파일은 `apps/web/src/shared/brand/characters/`에 둔다.

기준 시트(`2026-11-24-design-concepts/assets/*.png`)에서 배경을 걷어 낸 투명 배경 WebP다. `generate_image`로 투명 배경 재생성을 한 번 시도했으나 흰 배경으로 나와 쓰지 않았다. 처리는 `process_assets.py`(PIL, numpy, scipy. 저장소의 `tools/process_assets.py`가 같은 처리를 `face`·`cell`·`cutout`으로 다시 쓸 수 있게 둔 것이다): 가장자리에서 flood fill로 흰 바닥과 바닥 그림자를 걷고, 알파를 3px 부풀려 흰 테두리(종이 위 다이컷)를 두르고, 높이를 256px(@2x 표시용)로 맞췄다. 파일마다 6~14KB다.

| 파일 | 내용 |
|---|---|
| `squirrel-{sit,wave,acorn,sticker,sleep,jump}.webp` | 다람쥐 6포즈(앉기, 손 흔들기, 도토리 안기, 스티커 붙이기, 잠자기, 기뻐 뛰기) |
| `red-panda-{…}.webp` | 레서판다 같은 6포즈 |
| `emotion-1`~`18.webp` | 다람쥐 표정 18종, 256×256 원. 순서: 뿌듯함, 행복해, 평온함, 여유로움, 열정가득, 설렘, 피곤함, 속상함, 즐거움, 화남, 우울함, 생각많음, 무념무상, 불안함(9~14는 D109), 기분좋음, 그럭저럭괜찮음(15~16은 D129), 무기력, 답답함(17~18은 D140) |
| `emotion-cell-1`~`18.webp` | 달력 칸(20px)과 28px에 쓰는 표정. 머리만 파스텔 원 위에 96px로 다시 만들었다(소품이 원 밖으로 나가지 않는다) |
| `acorn-1`~`5.webp` | 도토리 스티커 5종 |
| `bonus-early.webp`, `bonus-more.webp`, `bonus-red-panda.webp` | 보너스 스티커 3종(글자를 지운 판) |

쓰는 곳: 로그인 화면(다람쥐), 언젠가 빈 화면(레서판다), PWA 아이콘. 화면당 온몸 캐릭터는 하나다. 감정 이름은 사용자가 바꿀 수 있어서 그림에 새기지 않는다.

## 4.3 PWA 아이콘

파일은 `apps/web/public/icons/`에 둔다.

`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`(캐릭터를 80% 원 안에), `apple-touch-icon-180.png`(꽉 찬 배경). 모두 크림 `#FAF8F5` 위에 다람쥐가 앉은 모습이다. 규격은 ADR 0008 결정 16을 따른다.

## 4.4 글꼴

`src/shared/brand/fonts/nabom-hand.woff2`: Gaegu Bold(OFL)에서 `0-9 / . , : + -`, `월 일 년`, 요일, `언젠가 더 해냄 일찍 이 달의 한 장 초록해 오늘`만 남긴 부분집합(14KB). `pyftsubset`으로 만들었다. 이 글자들 밖의 손글씨를 쓰려면 다시 부분집합을 만든다.

## 4.5 후속

- **SVG 재작업.** 캐릭터 컷아웃은 AI가 만든 래스터를 잘라낸 것이라 제작용이 아니다. 최종은 SVG로 다시 그린다. 같은 선, 평면 색, 둥근 끝으로 6포즈와 표정을 그리면 작은 크기와 dark에서 흰 테두리 문제가 풀린다.
- **표정 소품.** 28px 이하는 `emotion-cell-N`(소품 없는 한 벌)을 쓰고 44px 이상은 전체 얼굴을 쓴다. 큰 얼굴에서 하트, 불꽃, 찻잔이 원 밖으로 나가고 `행복해`·`설렘`은 눈 하이라이트가 여럿이다(규칙은 하나). `여유로움`의 김이 원 가장자리에 남아 있다.
- **도토리 얼굴 규칙.** 점 눈 두 개와 ω 입은 몸통에만 둔다. 모자의 `‿` 무늬는 눈을 감은 얼굴로 읽힌다.
- **보너스의 글자.** 스티커 안에 글자를 넣지 않고 옆에 UI가 쓴다(`일찍 해냄`, `더 해냄`).
- **새 감정의 표정.** 앱이 주는 감정의 표정은 `generate_image`에 기존 큰 얼굴(`emotion-1`~`8`)을 참조 이미지로 넣어 그리고, 칸용 머리는 그 얼굴과 기존 `emotion-cell-N`을 참조로 소품 없이 다시 그린다. 두 장 모두 `tools/process_assets.py`(`face`, `cell`)로 처리한다. 프롬프트에 투명 배경(PNG with alpha)을 요청하면 지금 모델(gpt-image-2.6)은 바깥이 투명한 그림을 주고, 이때 스크립트는 흰 바닥 flood fill 없이 알파로 그림을 가른 뒤 원으로 자르고 테두리·크기만 맞춘다. 흰 바탕으로 나온 그림은 flood fill로 바닥을 걷는다. 그다음 기존 얼굴 옆에 둔 비교 시트로 캐릭터·화풍·크기와 20·28px 가독을 본다(D109의 여섯이 이렇게 만들어졌다). 사용자가 직접 더한 감정은 이모지 동그라미다.
- **바탕 색과 가장자리.** 새 표정의 바탕 색이 이웃 감정과 겹치면 `--ground "L C H"`(OKLCH)로 원의 바탕만 그 색으로 옮긴다. 바탕의 음영과 윤곽선에 닿은 가장자리는 그대로 남는다. 그 감정의 타일 색(`--emotion-N`)은 이 바탕을 흰색과 52:48로 섞은 값으로 함께 바꾼다(D111). 원의 바깥 가장자리는 색과 알파를 따로 쓴다(straight alpha). 투명한 검정 위에 마스크로 붙이면 가장자리에 검정이 섞여 회색 고리가 생긴다(D109의 새 여섯이 처음에 그랬다). 원본과 고른 그림, 바탕 값은 forca-storage `projects/nabom-log/2026-12-02-emotion-more/chosen.json`에 있다.
- **스티커 대비.** 카테고리 스티커의 종이 위 대비가 3:1에 못 미친다. 상태는 모양이 말하고 있어 지금은 두지만, 흰 테두리 바깥에 같은 색상의 얇은 짙은 테두리를 두는 안을 사용해 보고 정한다.
