/**
 * A month the screens can be judged on: every category, done, open, postponed, early, someday, a monthly rule.
 * Relative to `today`. The rows are the ones the journal folds (`PlanItemState`): a plan carries the root of its chain,
 * and a plan on a day carries the day its chain began on. Ids are UUIDv7 like the server's, made in the order written.
 */
import { monthlyRrule, type PlanItemState } from "@nabom/domain";
import { addDays, type LocalDate } from "../src/shared/lib/dates.ts";
import { seededUuid } from "./seeded-uuid.ts";
import { emptyData } from "./data/state.ts";
import { seedFeedback } from "./feedback/index.ts";
import { emptyWeather } from "./weather/index.ts";
import { seedAccount } from "./account/index.ts";
import { seedRecord } from "./record/seed.ts";
import { seedRoutine } from "./routine/index.ts";
import type { MockState } from "./types.ts";

const SEEDED_AT = Date.UTC(2025, 0, 1);
let counter = 0;
const seedId = (prefix: string): string => `${prefix}_${seededUuid(SEEDED_AT + counter++)}`;

const dated = (
  title: string,
  category: PlanItemState["category"],
  on: LocalDate,
  rest: Partial<PlanItemState> = {},
): PlanItemState => {
  const id = seedId("itm");
  return {
    id,
    title,
    category,
    placement: { kind: "date", on },
    outcome: "open",
    chainRoot: id,
    chainRootOn: on,
    ...rest,
  };
};

const done = (title: string, category: PlanItemState["category"], on: LocalDate): PlanItemState =>
  dated(title, category, on, { outcome: "done", doneOn: on });

/** A plan written on the someday list: no day, and its own chain. */
const someday = (title: string, category: PlanItemState["category"]): PlanItemState => {
  const id = seedId("itm");
  return { id, title, category, placement: { kind: "someday" }, outcome: "open", chainRoot: id };
};

/** The plan a postponement made: it came from `origin`, on the day `origin` was on. */
const movedTo = (
  origin: PlanItemState,
  placement: PlanItemState["placement"],
  from: LocalDate,
): PlanItemState => ({
  id: seedId("itm"),
  title: origin.title,
  category: origin.category,
  placement,
  outcome: "open",
  movedFrom: { id: origin.id, on: from },
  chainRoot: origin.chainRoot,
  chainRootOn: from,
});

export const seedState = (today: LocalDate): MockState => {
  counter = 0;
  const d = (offset: number): LocalDate => addDays(today, offset);
  const tomorrow = d(1);
  const bankOrigin = dated("은행 다녀오기", "important", today, {
    movedTo: { kind: "date", on: tomorrow },
  });
  const closetOrigin = dated("옷장 정리", "todo", d(-20), { movedTo: { kind: "someday" } });
  const items: PlanItemState[] = [
    done("아침 스트레칭", "appointment", d(-9)),
    done("필라테스 가기", "todo", d(-9)),
    done("엄마랑 통화", "anniversary", d(-8)),
    dated("치과 예약 확인", "important", d(-6)),
    done("친구 생일 선물 사기", "anniversary", d(-6)),
    /* a full day of plans the cells draw (a to-do has no place in a cell, D108): more than a tile holds, with an acorn of one done early */
    done("동창 모임", "appointment", d(-5)),
    done("관리비 납부", "fixed", d(-5)),
    done("건강검진 예약", "important", d(-5)),
    done("결혼식 축하 카드", "anniversary", d(-5)),
    dated("독서 모임 발제", "important", d(-3), { outcome: "done", doneOn: d(-5) }),
    done("장 보기", "todo", d(-4)),
    done("도서관 책 반납", "appointment", d(-4)),
    done("영양제 챙기기", "fixed", d(-3)),
    done("아침 스트레칭", "appointment", d(-2)),
    done("방 청소", "todo", d(-2)),
    done("엄마랑 통화", "anniversary", d(-1)),
    done("아침 스트레칭", "appointment", today),
    done("필라테스 가기", "todo", today),
    bankOrigin,
    dated("방 정리", "todo", today),
    dated("엄마랑 통화", "anniversary", today),
    dated("책 30쪽 읽기", "todo", d(5), { outcome: "done", doneOn: today }),
    movedTo(bankOrigin, { kind: "date", on: tomorrow }, today),
    dated("세탁소 맡긴 옷 찾기", "appointment", tomorrow),
    dated("월간 회의 준비", "important", d(2)),
    dated("필라테스 가기", "todo", d(3)),
    dated("영양제 챙기기", "fixed", d(3)),
    dated("병원 진료", "appointment", d(7)),
    dated("친구랑 저녁", "appointment", d(7)),
    dated("엄마 생신 선물", "anniversary", d(10)),
    dated("자동차 보험 갱신", "important", d(14)),
    dated("분리수거", "fixed", d(4)),
    dated("분리수거", "fixed", d(11)),
    closetOrigin,
    movedTo(closetOrigin, { kind: "someday" }, d(-20)),
    someday("사진 앨범 만들기", "todo"),
    someday("새 운동화 알아보기", "todo"),
    someday("제주도 여행 계획", "appointment"),
  ];
  return {
    session: "user",
    items,
    series: [
      {
        id: seedId("ser"),
        title: "월세 이체",
        category: "fixed",
        rrule: monthlyRrule(31),
        start: addDays(today, -90),
      },
      {
        id: seedId("ser"),
        title: "구독 정리",
        category: "important",
        rrule: monthlyRrule(Number(today.slice(8)) <= 27 ? Number(today.slice(8)) + 1 : 1),
        start: addDays(today, -90),
      },
    ],
    overrides: [],
    orders: [],
    invites: [{ id: seedId("inv"), email: "ttottungi@example.com" }],
    routine: seedRoutine(today),
    record: seedRecord(today),
    data: emptyData(),
    account: seedAccount(today),
    feedback: [...seedFeedback(today)],
    weather: emptyWeather(),
    head: 0,
    applied: {},
  };
};
