import { beforeEach, describe, expect, test } from "vite-plus/test";
import { setDayStart } from "~/shared/lib/day/index.ts";
import type { Entry } from "~/entities/plan-item/model/entry.ts";
import {
  blockOf,
  firstSight,
  layoutDay,
  newSlot,
  toMinutes,
  toPx,
  type TimeBlock,
} from "~/entities/plan-item/model/day-axis.ts";
import {
  formatWeekTitle,
  stepWeek,
  turnOfDrag,
  weekOf,
  weekNumberOf,
} from "~/pages/calendar/model/week.ts";

/* these read the axis and the day from midnight, the way a day that begins at 오전 12시 has them (the hour a day begins at is `daystart-axis.test.ts`) */
beforeEach(() => setDayStart(0));

const timed = (key: string, start: string, end?: string): Entry =>
  ({
    key,
    title: key,
    category: "appointment",
    on: "2026-11-27",
    lastOn: "2026-11-27",
    when: end === undefined ? { kind: "timed", start } : { kind: "timed", start, end },
    state: "open",
  }) as unknown as Entry;

const block = (key: string, start: string, end?: string): TimeBlock => {
  const made = blockOf(timed(key, start, end));
  if (made === undefined) throw new Error("not a block");
  return made;
};

const hm = (time: string): number => toMinutes(time);

describe("app.day.14: a press on a free place puts a new block at the half hour before it, an hour long", () => {
  test("app.day.14: 2:10 pm begins at 2:00 and ends at 3:00, 2:40 pm at 2:30", () => {
    expect(newSlot(hm("14:10"), [])).toEqual({ start: hm("14:00"), end: hm("15:00") });
    expect(newSlot(hm("14:40"), [])).toEqual({ start: hm("14:30"), end: hm("15:30") });
    // the step is the half hour: 2:20 pm is 2:00, not 2:15
    expect(newSlot(hm("14:20"), [])).toEqual({ start: hm("14:00"), end: hm("15:00") });
  });

  test("app.day.14: the block ends where the next plan begins, when that is sooner than an hour", () => {
    const next = [block("a", "14:45", "16:00")];
    expect(newSlot(hm("14:10"), next)).toEqual({ start: hm("14:00"), end: hm("14:45") });
  });

  test("app.day.14: a plan that is on the half hour moves the block to the plan's end", () => {
    const over = [block("a", "13:00", "14:10")];
    expect(newSlot(hm("14:20"), over)).toEqual({ start: hm("14:10"), end: hm("15:10") });
  });

  test("app.day.14: a block is a quarter of an hour at least, and does not pass the day", () => {
    const close = [block("a", "14:05", "15:00")];
    const slot = newSlot(hm("14:02"), close);
    expect(slot.end - slot.start).toBe(15);
    const late = newSlot(hm("23:50"), []);
    expect(late.start).toBe(hm("23:30"));
    expect(late.end).toBe(hm("23:55"));
  });
});

describe("app.day.15: a plan at a time is a block from its start to its end, one hour when it has no end", () => {
  test("app.day.15: no end, or an end that is not after the start, is an hour; a plan that is all day or over days is no block", () => {
    expect(block("a", "09:00")).toMatchObject({ start: hm("09:00"), end: hm("10:00") });
    expect(block("a", "09:00", "08:00")).toMatchObject({ start: hm("09:00"), end: hm("10:00") });
    expect(block("a", "23:30")).toMatchObject({ start: hm("23:30"), end: 24 * 60 });
    const { when: _when, ...allDay } = timed("a", "09:00");
    expect(blockOf(allDay)).toBeUndefined();
    expect(
      blockOf({ ...timed("a", "09:00"), when: { kind: "span", to: "2026-11-29" } } as Entry),
    ).toBeUndefined();
    expect(toPx(60)).toBe(56);
  });
});

describe("app.day.16: plans that overlap stand side by side, and three or more are two and +N", () => {
  test("app.day.16: two at the same time are two columns, and plans that do not meet stand alone", () => {
    const clusters = layoutDay([
      block("a", "09:00", "10:00"),
      block("b", "09:30", "10:30"),
      block("c", "13:00", "14:00"),
    ]);
    expect(clusters).toHaveLength(2);
    expect(clusters[0]?.placed.map((each) => [each.block.entry.key, each.col, each.cols])).toEqual([
      ["a", 0, 2],
      ["b", 1, 2],
    ]);
    expect(clusters[1]?.placed.map((each) => [each.col, each.cols])).toEqual([[0, 1]]);
  });

  test("app.day.16: a third is +1 until the group is opened out, then all three stand side by side", () => {
    const three = [
      block("a", "09:00", "10:00"),
      block("b", "09:00", "10:00"),
      block("c", "09:00", "10:00"),
    ];
    const closed = layoutDay(three)[0];
    expect(closed?.placed).toHaveLength(2);
    expect(closed?.hidden.map((each) => each.entry.key)).toEqual(["c"]);
    const opened = layoutDay(three, new Set(["a"]))[0];
    expect(opened?.placed.map((each) => [each.col, each.cols])).toEqual([
      [0, 3],
      [1, 3],
      [2, 3],
    ]);
    expect(opened?.hidden).toEqual([]);
  });

  test("app.day.16: a plan of a quarter of an hour is drawn 44px tall, so the plan right after it stands beside it and does not lie over it", () => {
    const clusters = layoutDay([block("a", "09:00", "09:15"), block("b", "09:30", "10:30")]);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.placed.map((each) => each.cols)).toEqual([2, 2]);
  });
});

describe("app.day.17: the axis begins an hour before now today, before the first plan another day, and at 8 in the morning when there is none", () => {
  test("app.day.17: first sight", () => {
    expect(firstSight(true, hm("14:30"), [])).toBe(hm("13:30"));
    expect(firstSight(false, hm("14:30"), [block("a", "09:00"), block("b", "07:30")])).toBe(
      hm("06:30"),
    );
    expect(firstSight(false, hm("14:30"), [])).toBe(hm("08:00"));
    expect(firstSight(true, hm("00:20"), [])).toBe(0);
  });
});

describe("app.day.18: the week of a day is seven days from Sunday, named by its month and its number", () => {
  test("app.day.18: the 27th of November 2026 is in the fourth week, the 29th in the fifth and it reaches into December", () => {
    expect(weekOf("2026-11-27")).toEqual([
      "2026-11-22",
      "2026-11-23",
      "2026-11-24",
      "2026-11-25",
      "2026-11-26",
      "2026-11-27",
      "2026-11-28",
    ]);
    expect(weekNumberOf("2026-11-27")).toBe(4);
    expect(formatWeekTitle("2026-11-27")).toBe("11월 넷째 주");
    expect(formatWeekTitle("2026-11-29")).toBe("11월 다섯째 주");
    expect(weekOf("2026-11-29").at(-1)).toBe("2026-12-05");
    expect(stepWeek("2026-11-27", 1)).toBe("2026-12-04");
    expect(stepWeek("2026-11-27", -1)).toBe("2026-11-20");
  });
});

describe("app.day.19: a drag of the strip turns the week only when it is long and sideways", () => {
  test("app.day.19: 30px springs back, 60px turns, and a drag that is more up and down than sideways springs back", () => {
    expect(turnOfDrag({ x: -30, y: 0 })).toBe(0);
    expect(turnOfDrag({ x: 30, y: 0 })).toBe(0);
    expect(turnOfDrag({ x: -60, y: 10 })).toBe(1);
    expect(turnOfDrag({ x: 60, y: -10 })).toBe(-1);
    expect(turnOfDrag({ x: 60, y: 100 })).toBe(0);
  });
});
