/**
 * A month the routine screens can be judged on, relative to `today`: routines of different weekdays and colors, one
 * archived, a rest that has come and gone, a rest asking to be looked at again today, a rest that has not begun, past
 * stickers (planned, and "more" on days a routine was not planned), and none today so the dotted places show.
 */
import {
  isPlannedDay,
  normalizeDays,
  type RestRow,
  type RoutineState,
  type StickerState,
} from "@nabom/domain";
import { addDays, type LocalDate } from "../../src/shared/lib/dates.ts";
import { uuidv7 } from "../../src/shared/lib/ids.ts";
import type { RoutineMock } from "./state.ts";

const SEEDED_AT = Date.UTC(2025, 0, 2);
let counter = 0;
const seedId = (prefix: string): string => `${prefix}_${uuidv7(SEEDED_AT + counter++)}`;

const routine = (
  name: string,
  color: RoutineState["color"],
  days: ReadonlyArray<number>,
  order: number,
  createdOn: LocalDate,
  archivedFrom?: LocalDate,
): RoutineState => ({
  id: seedId("rtn"),
  name,
  color,
  order,
  createdOn,
  dayRules: [{ from: createdOn, days: normalizeDays(days) }],
  ...(archivedFrom === undefined ? {} : { archivedFrom }),
});

/** Which past days of a routine got a sticker: a fixed pattern, so every load of the seed looks the same. */
const stuck = (index: number, offset: number): boolean => (index * 7 + offset * 3) % 10 < 7;

export const seedRoutine = (today: LocalDate): RoutineMock => {
  counter = 0;
  const d = (offset: number): LocalDate => addDays(today, offset);
  const workout = routine("운동", "green", [1, 3, 5], 1, d(-60));
  const reading = routine("책 읽기", "blue", [0, 1, 2, 3, 4, 5, 6], 2, d(-40));
  const stretch = routine("스트레칭", "coral", [2, 4], 3, d(-50));
  const water = routine("물 마시기", "purple", [1, 2, 3, 4, 5], 4, d(-30));
  const swim = routine("수영", "yellow", [6], 5, d(-55), d(-12));
  const routines = [workout, reading, stretch, water, swim];

  const rest = (row: Omit<RestRow, "restId">): RestRow => ({ restId: seedId("rst"), ...row });
  const rests: RestRow[] = [
    rest({ routineId: stretch.id, from: d(-9), to: d(-7) }),
    rest({ routineId: water.id, from: d(-4), reviewOn: today }),
    rest({ routineId: workout.id, from: d(3), to: d(4) }),
  ];
  const stickers: StickerState[] = [];
  routines.forEach((each, index) => {
    for (let offset = -45; offset < 0; offset += 1) {
      const day = d(offset);
      if (day < each.createdOn || (each.archivedFrom !== undefined && day >= each.archivedFrom))
        continue;
      const planned = isPlannedDay(each, rests, day);
      if (planned ? stuck(index, offset) : offset % 11 === 0 && offset !== 0)
        stickers.push({
          id: seedId("stk"),
          routineId: each.id,
          on: day,
          kind: planned ? "planned" : "more",
        });
    }
  });
  return { routines, rests, stickers };
};
