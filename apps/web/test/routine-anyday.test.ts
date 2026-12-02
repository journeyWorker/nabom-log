import type { RoutineState, RoutineWorld, StickerState } from "@nabom/domain";
import { describe, expect, test } from "vite-plus/test";
import { stickersByDay } from "~/entities/routine/model/derive.ts";
import { applyPending } from "~/entities/routine/model/overlay.ts";
import type { RoutineData } from "~/entities/routine/model/use-routine-data.ts";
import { dotsOf, slotsOf } from "~/widgets/day-calendar/model/slots.ts";

const routine = (
  id: string,
  name: string,
  color: RoutineState["color"],
  order: number,
  days: ReadonlyArray<number>,
): RoutineState => ({
  id,
  name,
  color,
  order,
  createdOn: "2026-10-01",
  dayRules: [{ from: "2026-10-01", days }],
});

const MONDAY = "2026-11-23";
const WEDNESDAY = "2026-11-25";
const TUESDAY = "2026-11-24";

const workout = routine("rtn_a", "운동", "blue", 1, []);
const stretch = routine("rtn_b", "스트레칭", "green", 2, [1, 3]);
/** A day done of a routine with weekdays, on a day it is not planned: what "더 해냄" left. */
const legacy = routine("rtn_c", "독서", "coral", 3, [1]);

const dataOf = (world: RoutineWorld): RoutineData => ({
  routines: [...world.routines.values()],
  rests: [...world.rests.values()],
  stickers: [...world.stickers.values()],
  world,
});

const sticker = (id: string, routineId: string, on: string): StickerState => ({
  id,
  routineId,
  on,
});

describe("the calendar reads the days done as the routine's color", () => {
  const data = dataOf(
    applyPending(
      [workout, stretch, legacy],
      [],
      [
        sticker("stk_1", "rtn_a", MONDAY),
        sticker("stk_2", "rtn_b", MONDAY),
        sticker("stk_3", "rtn_b", WEDNESDAY),
        sticker("stk_4", "rtn_c", TUESDAY),
      ],
      [],
    ),
  );

  test("routine.anyday.18: a day has a color for each routine done on it, in the order of the routines, and a day with none is not there", () => {
    const month = stickersByDay(data, "2026-11");
    expect(month.get(MONDAY)?.map((each) => each.color)).toEqual(["blue", "green"]);
    expect(month.get(WEDNESDAY)?.map((each) => each.color)).toEqual(["green"]);
    expect(month.has("2026-11-26")).toBe(false);
    expect(dotsOf(month.get(MONDAY) ?? []).map((dot) => dot.color)).toEqual(["blue", "green"]);
  });

  test("routine.anyday.19: a sticker left by 더 해냄 is a dot of its routine's color and takes no place of the cell", () => {
    const month = stickersByDay(data, "2026-11");
    expect(dotsOf(month.get(TUESDAY) ?? []).map((dot) => dot.color)).toEqual(["coral"]);
    // the places of a day with no plan are none, whatever routine stickers it has: they are the line of dots
    expect(slotsOf([], [], new Set())).toEqual([]);
  });
});
