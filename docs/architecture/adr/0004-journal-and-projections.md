# 0004. journal과 projection

상태: 제안(2026-11-25에 고침). 근거: 원칙은 지정("뭐든 기록으로 남겨", 비공개 자료 `00-synthesis` 5절의 답), 방법은 제안.

## 맥락

지켜야 하는 불변식은 "모든 변경은 기록으로 남는다. 상태 변경, 미룸, 미룸 취소, 수정, 삭제 모두 이전 기록을 덮어쓰지 않고 새 기록으로 쌓인다"이다(같은 문서 6절). 옮긴 일의 원래 자리 흔적도 항상 다시 그릴 수 있어야 한다.

같은 구조의 선례가 둘 있다.

- agent-memory: 모든 쓰기는 append-only journal의 항목이고 읽는 표는 그 projection이다. 쓰기의 트랜잭션에서 적용한 fold와 밤마다의 전체 재생이 같은 행을 내야 한다(`agent-memory/src/domain/projection.ts`의 머리 주석).
- oqa: 쓰기는 client의 event id로 idempotent한 event이고, 물질화한 상태와 한 트랜잭션에 들어간다(`oqa/docs/agents/architecture-backend.md`의 "State database").

비공개 자료 `03-models-and-interop`이 Fowler와 Azure의 event sourcing을 읽고 낸 결론: 의도를 담은 event, 되돌림은 보상 event, 전면이 아니라 선택 적용.

## 결정

1. **쓰기 경로는 하나다.** method의 `body`는 event를 돌려주고 port wrapper가 commit한다. module 코드는 저장소에 직접 쓰지 못한다.
2. **event는 kernel의 Event 모양이다.** `{ id, seq, type, subject, occurredAt?, recordedAt, actor, schemaVersion, cause?, data }`. `type`은 `<module>/<Name>`(`schedule/ItemMoved`).
3. **event는 의도를 담는다.** 값 덮어쓰기(`date = 내일`)가 아니라 한 일(`ItemMoved { from, to }`)이다. 삭제, 취소, 수정도 event다(`ItemDiscarded`, `MoveChainReverted`, `ItemRevised`).
4. **한 사람의 journal은 하나의 순서를 갖는다.** `seq`는 사람마다 1부터 빈틈없이 오른다. command 하나의 event는 연속한 `seq`를 받는다.
5. **원자성.** command 하나의 event, idempotency 기록, projection 변경은 D1 batch 하나다.
6. **append-only를 DB가 지킨다.** `journal` 표의 `UPDATE`와 `DELETE`를 trigger로 막는다. 통과하는 것은 둘뿐이고(11, 12), 둘 다 같은 batch에서 먼저 쓴 표식 행이 있어야 trigger를 지난다. 표식 표(`erasures`, `purges`)는 더하기만 한다. 아래 SQL은 로컬 workerd의 D1에서 돌았다(비공개 자료 `05-platform-and-sync` 1.1의 실험. 이 세션에서 다시 돌리지 않았다): 표식 없는 `UPDATE`와 `DELETE`는 거절됐고, 표식이 있어도 `payload` 밖의 열(`at`)을 바꾸는 `UPDATE`는 거절됐고, 같은 batch에서 표식 행을 먼저 넣은 `payload`의 `UPDATE`와 `DELETE`는 통과했다.

```sql
CREATE TRIGGER journal_no_update BEFORE UPDATE ON journal
WHEN NOT (NEW.owner = OLD.owner AND NEW.seq = OLD.seq AND NEW.at = OLD.at
          AND EXISTS (SELECT 1 FROM erasures e WHERE e.owner = OLD.owner AND e.seq = OLD.seq))
BEGIN SELECT RAISE(ABORT, 'journal is append-only'); END;

CREATE TRIGGER journal_no_delete BEFORE DELETE ON journal
WHEN NOT EXISTS (SELECT 1 FROM purges p WHERE p.owner = OLD.owner)
BEGIN SELECT RAISE(ABORT, 'journal is append-only'); END;
```

   실제 migration의 `WHEN`은 `payload` 밖의 모든 열을 `OLD`와 견준다. trigger는 경계가 아니라 안전망이다. 같은 실험에서 D1 binding을 가진 코드가 `DROP TRIGGER`를 실행할 수 있었다. 버그와 실수를 막고 악의는 막지 못한다. 경계는 유일한 쓰기 경로(1)와 conformance suite다.
7. **projection은 fold다.** 화면이 읽는 표는 journal을 접은 결과이고 버려도 된다. module마다 "쓰기 때 적용한 projection = 전체를 접은 projection" test를 두고, 주 1회 실제 data로 비교한다.
8. **모르는 `type`에서 실패한다.** projection은 켠 plugin의 event에서 모르는 `type`을 건너뛰지 않는다. 꺼진 plugin의 event(`type`의 첫 마디가 setup에 없는 것)는 접지 않고 그대로 둔다. 내보내기에는 담긴다([0002](0002-kernel-and-modules.md)).
9. **선택 적용.** journal을 쓰는 것은 `schedule`, `routine`, `record`와 `data`의 가져오기다. 초대, 제보, 작업 상태, session은 평범한 표다.
10. **바꾼 이유(제안).** 앞의 사실을 대신하는 event는 `cause`를 갖는다. `change`는 마음이나 계획이 바뀐 것, `correction`은 잘못 누른 것을 바로잡은 것이다. 둘 다 journal에 남는다. 화면의 흔적(화살표, "→ 11/26")은 `change`만 보인다. 방금 한 동작의 "되돌리기"가 `correction`을 만든다.
11. **완전히 지우기.** 또뚱이가 요청할 때만 하는 별도 command다. event 행은 남고 payload를 비운다. `erasures(owner, seq, requested_by, at)` 행이 있는 event의 `payload` 열만 바꾸는 `UPDATE`가 trigger를 지난다. agent-memory의 tombstone과 같은 생각이다(`agent-memory/src/domain/journal.ts`의 머리 주석: 지워도 chain은 검증된다).
12. **계정 삭제.** `PurgeAccount`는 그 사람의 journal 행을 실제로 지운다. payload만 비우면 event의 종류와 날짜가 남는데, 계정 삭제는 아무것도 남지 않아야 한다. `purges(owner, at)` 행이 있는 owner의 행에 대한 `DELETE`가 trigger를 지난다. 남는 것은 `purges`의 user id와 시각뿐이다([0012](0012-durable-execution.md), [0015](0015-observability-cost-privacy.md)).
13. **반응은 commit된 사실에서 시작한다(event-driven).** journey가 말한 EDA의 뜻이다. 쓰는 쪽은 누가 읽는지 모른다. journal 표가 순서 있는 log이고 읽는 쪽이 자기 위치(`seq`)를 든다. 읽는 쪽은 다섯이다: 같은 batch의 projection, 다른 기기의 pull(`QUERY /v1/events/summarize`. [0008](0008-sync-outbox-pwa.md)), 내보내기와 주간 백업, 재생 비교와 `RebuildProjections`, 기기의 낙관적 화면. broker와 Queues는 없다. 제보나 내보내기 요청 같은 운영 사실은 journal event가 아니라 평범한 표의 행이고, 그 행이 Workflow의 원천이다([0012](0012-durable-execution.md)). 전달과 실패의 표는 `architecture.md` 4.3에 있다.
14. **event 목록은 plugin의 계약이다.** `type`, payload Schema, `schemaVersion`은 plugin의 `events` 기여다. plugin이 다른 plugin의 event를 구독하는 일은 v1에 없다. 필요해지면 plugin 계약에 `consumes` 칸을 더하고 받는 쪽이 처리한 event id를 자기 변경과 같은 batch에 적는다(`effectrum/docs/design/kernel.md`의 Event 계약).

event 종류(초안).

| module | event |
|---|---|
| `schedule` | `ItemAdded`, `ItemRevised`, `ItemDone`, `ItemReopened`, `ItemMoved`, `MoveChainReverted`, `ItemDiscarded`, `SeriesStarted`, `SeriesRevised`, `SeriesEnded`, `OccurrenceDone`, `OccurrenceReopened`, `OccurrenceExcluded`, `OccurrenceMoved` |
| `routine` | `RoutineAdded`, `RoutineRevised`, `RoutineArchived`, `RoutinesReordered`, `StickerPlaced`, `StickerRemoved`, `RestStarted`, `RestEnded` |
| `record` | `MoodSet`, `MoodCleared`, `LineWritten`, `DiaryWritten`, `PhotoAttached`, `PhotoRemoved`, `MoodCatalogSeeded`, `MoodAdded`, `MoodRevised`, `MoodHidden`, `MoodsReordered` |
| `data` | `BundleImported` |

## 받치는 기능

schedule-status(흔적, 미룸 취소), cloud-sync(순번으로 "어디까지 받았나"), backup-export와 backup-restore(journal이 곧 백업), growth-stats(다시 챙긴 일은 chain에서 나온다), 전 기능의 소급 기록.

## 버린 옵션

| 옵션 | 지금 | 이유와 근거 | 다시 볼 조건 |
|---|---|---|---|
| 상태 표 + 변경 이력 표 | 안 씀 | 이력이 부산물이면 빠뜨려도 모른다 `[INFERENCE]`. 내보내기에 chain을 담으려면 결국 event가 필요하다(비공개 자료 `03-models-and-interop` 종합 18) | 불변식이 철회된다 |
| 전면 event sourcing(초대, 제보, session까지) | 안 씀 | Azure의 지침: 이득이 큰 부분에만(같은 문서 E절) | — |
| effectrum 초안의 module별 outbox 표 | 지금은 안 씀 | 내보내기와 동기화가 한 사람의 변경을 한 순서로 읽는다. DB가 하나다 | module이 자기 DB를 갖는다 |
| hash chain과 번호 체계(agent-memory) | 안 씀 | 변조 증명은 팀 지식에 필요한 것이다. 개인 기록에는 CPU만 든다 | 기록의 진위를 남에게 보여야 한다 |
| Effect `effect/eventlog` | 안 씀 | `@stability unstable`이다 `[확인: effect 4.0.1의 d.ts]`. 4.1.5에서도 모듈 전체가 unstable이다(비공개 자료 `04-effect-ecosystem` 3장의 표). 기록원본을 불안정 API에 올리지 않는다 | stable이 된다 |
| snapshot으로 재생 줄이기 | 지금은 안 씀 | 한 사람 연 7만 건이다. 재생은 주 1회 Workflow다 | 재생이 Workflow의 step 한도에 닿는다 |
| 글을 diff로 저장 | 안 씀 | 일기는 저장할 때마다 전문을 담은 event 하나다. 단순하고 어느 판이든 바로 읽힌다 | 일기가 수만 자가 된다 |

## 결과

- 좋아지는 것: 변경을 빠뜨릴 수 없다. projection schema를 마음대로 바꾼다. 언제의 상태든 다시 만든다.
- 치르는 것: event의 종류와 payload의 뜻은 영구다. 이름을 다른 뜻으로 다시 쓰지 못한다. 필드는 더하기만 한다.
- 치르는 것: 지운 글도 journal에 남는다. 그래서 "완전히 지우기"가 따로 있다.
- 일기의 지난 판이 쌓인다. 한 번 저장이 최대 수 KB다.

## journey가 정할 것

- `cause`를 둘로 나눌 것인가.
- 지운 글과 뗀 사진을 얼마나 남길 것인가(event는 영구, 사진 bytes는 30일을 제안한다).

## 확인하지 못한 것

- trigger와 표식 조건은 로컬 workerd의 D1에서만 확인됐다. 원격 D1에서는 확인되지 않았다. 증분 0의 conformance suite를 원격에도 돌린다.
- `wrangler d1 migrations apply`가 여러 줄 trigger(`BEGIN … END;`)를 그대로 적용하는지. 실험은 문장 하나씩 `prepare().run()`으로 넣었다. drizzle-kit의 `generate --custom`이 사용자 SQL용 빈 migration 파일을 만드는 것은 조사가 확인했다. 증분 0에서 `--local`과 `--remote`로 migration 하나를 적용한다. 안 되면 trigger를 버리고 유일한 쓰기 경로와 conformance suite로만 지킨다.
