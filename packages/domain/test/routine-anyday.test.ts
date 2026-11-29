import { Result } from "effect";
import { describe, expect, test } from "vite-plus/test";
import {
  bonusCount,
  decideRoutine,
  doneDays,
  isAnydayOn,
  type JournalFact,
  replayRoutines,
  routineAchievement,
  routineNumbers,
  type RoutineState,
} from "../src/index.ts";

const ROUTINE = "rtn_0193a1b2-0000-7000-8000-000000000001";
const NOVEMBER = { from: "2026-11-01", to: "2026-11-30" };

const routine = (days: ReadonlyArray<number>, from = "2026-11-16"): RoutineState => ({
  id: ROUTINE,
  name: "운동",
  color: "blue",
  order: 1,
  createdOn: from,
  dayRules: [{ from, days }],
});

const fact = (
  type: string,
  subjectKind: string,
  subjectId: string,
  payload: object,
): JournalFact => ({
  type,
  subjectKind,
  subjectId,
  occurredAt: "2026-11-24",
  cause: undefined,
  payload: JSON.stringify(payload),
});

describe("a routine with no weekday, read by the rules", () => {
  test("routine.anyday.07: the rule in force at a day says whether it has no weekday, and a day before the first rule is read by the first", () => {
    const none = routine([]);
    expect(isAnydayOn(none, "2026-11-20")).toBe(true);
    expect(isAnydayOn(none, "2026-11-01")).toBe(true);
    const weekly = routine([1, 3, 5]);
    expect(isAnydayOn(weekly, "2026-11-20")).toBe(false);
    expect(isAnydayOn(weekly, "2026-11-01")).toBe(false);
    // none from the 20th on: the days before it are the weekly rule's
    const switched: RoutineState = {
      ...weekly,
      dayRules: [...weekly.dayRules, { from: "2026-11-20", days: [] }],
    };
    expect(isAnydayOn(switched, "2026-11-19")).toBe(false);
    expect(isAnydayOn(switched, "2026-11-20")).toBe(true);
    // archived from the 22nd: no day of it from then on
    expect(isAnydayOn({ ...switched, archivedFrom: "2026-11-22" }, "2026-11-22")).toBe(false);
    expect(isAnydayOn({ ...switched, archivedFrom: "2026-11-22" }, "2026-11-21")).toBe(true);
  });

  test("routine.anyday.08: a routine with no weekday has no occurrence, so the days done are in no denominator and are counted on their own", () => {
    const stickers = ["2026-11-02", "2026-11-18", "2026-11-24"].map((on) => ({
      id: `stk_${on}`,
      routineId: ROUTINE,
      on,
    }));
    const none = routine([]);
    expect(routineAchievement([none], [], stickers, NOVEMBER, "2026-11-25")).toEqual({
      occurrences: 0,
      stuck: 0,
    });
    // as of the 20th the day done on the 24th is not counted: a day that has not come has nothing to count
    expect(doneDays(stickers, ROUTINE, NOVEMBER, "2026-11-20")).toBe(2);
    expect(routineNumbers([none], [], stickers, "2026-11", "2026-11-25")).toEqual([
      { routineId: ROUTINE, occurrences: 0, stuck: 0, done: 3 },
    ]);
    // no occurrence and no day done: not in the answer
    expect(routineNumbers([none], [], [], "2026-11", "2026-11-25")).toEqual([]);
  });

  test("routine.anyday.09: a routine stuck on a day it was not planned on before this change is read as a day done, and is no acorn", () => {
    const world = replayRoutines([
      fact("routine/RoutineAdded", "routine", ROUTINE, {
        name: "운동",
        color: "blue",
        days: [2, 4],
        order: 1,
        createdOn: "2026-11-16",
      }),
      // the payload of the time a sticker had a kind: read, and the kind is not kept
      fact("routine/StickerPlaced", "sticker", "stk_0193a1b2-0000-7000-8000-0000000000aa", {
        routineId: ROUTINE,
        on: "2026-11-25",
        kind: "more",
      }),
    ]);
    if (Result.isFailure(world)) throw new Error(world.failure);
    const stickers = [...world.success.stickers.values()];
    expect(stickers).toEqual([
      { id: "stk_0193a1b2-0000-7000-8000-0000000000aa", routineId: ROUTINE, on: "2026-11-25" },
    ]);
    const routines = [...world.success.routines.values()];
    // the 25th is a Wednesday of a Tuesday-Thursday routine: a day done, not an occurrence
    expect(routineAchievement(routines, [], stickers, NOVEMBER, "2026-11-25")).toEqual({
      occurrences: 3,
      stuck: 0,
    });
    expect(doneDays(stickers, ROUTINE, NOVEMBER, "2026-11-25")).toBe(1);
    expect(bonusCount([], [], "2026-11")).toBe(0);
  });

  test("routine.anyday.10: the rule refuses a sticker on a day that is not an occurrence of a routine with weekdays, and takes any day that has come of one without", () => {
    const world = (days: ReadonlyArray<number>) => {
      const replayed = replayRoutines([
        fact("routine/RoutineAdded", "routine", ROUTINE, {
          name: "운동",
          color: "blue",
          days,
          order: 1,
          createdOn: "2026-11-16",
        }),
      ]);
      if (Result.isFailure(replayed)) throw new Error(replayed.failure);
      return replayed.success;
    };
    const place = (days: ReadonlyArray<number>, on: string) =>
      decideRoutine(world(days), {
        kind: "place-sticker",
        id: "stk_0193a1b2-0000-7000-8000-0000000000bb",
        routineId: ROUTINE,
        on,
        today: "2026-11-25",
      });
    expect(place([2, 4], "2026-11-25")).toEqual({ refused: true, refusal: "not-planned" });
    expect(place([2, 4], "2026-11-12")).toEqual({ refused: true, refusal: "before-created" });
    expect(place([], "2026-11-26")).toEqual({ refused: true, refusal: "future-day" });
    expect(place([], "2026-11-25").refused).toBe(false);
    expect(place([], "2026-11-01").refused).toBe(false);
  });

  test("routine.anyday.26: a routine with no occurrence and no day done is not in the month, and a day that has not come is not counted", () => {
    const none = routine([]);
    const ahead = [{ id: "stk_ahead", routineId: ROUTINE, on: "2026-11-28" }];
    expect(routineNumbers([none], [], ahead, "2026-11", "2026-11-25")).toEqual([]);
    expect(doneDays(ahead, ROUTINE, NOVEMBER, "2026-11-25")).toBe(0);
    // a routine with weekdays made after the month has neither
    expect(routineNumbers([routine([1], "2026-12-07")], [], [], "2026-11", "2026-11-25")).toEqual(
      [],
    );
  });

  test("routine.anyday.27: a plan done before its day is still an acorn, whatever the routines did", () => {
    const early = {
      id: "itm_0193a1b2-0000-7000-8000-0000000000e1",
      title: "일",
      category: "todo" as const,
      placement: { kind: "date" as const, on: "2026-11-27" },
      outcome: "done" as const,
      doneOn: "2026-11-25",
      chainRoot: "itm_0193a1b2-0000-7000-8000-0000000000e1",
      chainRootOn: "2026-11-27",
    };
    expect(bonusCount([early], [], "2026-11")).toBe(1);
  });
});
