import { beforeEach, describe, expect, test } from "vite-plus/test";
import { setDayStart } from "~/shared/lib/day/index.ts";
import { blockOf, toMinutes } from "~/entities/plan-item/model/day-axis.ts";
import type { Entry } from "~/entities/plan-item/model/entry.ts";
import { dragged, shifted } from "~/entities/plan-item/model/time-steps.ts";

/* these read the axis and the day from midnight, the way a day that begins at 오전 12시 has them (the hour a day begins at is `daystart-axis.test.ts`) */
beforeEach(() => setDayStart(0));

const entry = (extra: Partial<Entry>): Entry =>
  ({
    key: "itm_1",
    ref: { kind: "item", id: "itm_1" },
    title: "독서 모임",
    category: "appointment",
    on: "2026-11-27",
    lastOn: "2026-11-27",
    childKey: "itm_1",
    cameFrom: false,
    state: "open",
    early: false,
    recovered: false,
    recurring: false,
    ...extra,
  }) as Entry;

const title =
  "끌기는 15분 단위로 붙고 15분보다 짧아지지 않으며 함인 블록은 실제 시간 자리에 계획 자리를 점선으로 남긴다";

describe(`app.plan.06: ${title}`, () => {
  const span = { start: toMinutes("19:30"), end: toMinutes("21:30") };

  test(`app.plan.06: ${title}`, () => {
    // the end sticks to a quarter of an hour: 40 minutes is 45, and 6 minutes is none
    expect(dragged(span, "end", 40)).toEqual({ start: span.start, end: toMinutes("22:15") });
    expect(dragged(span, "end", 6).end).toBe(span.end);
    // it is never shorter than a quarter of an hour, from either end
    expect(dragged(span, "end", -600)).toEqual({ start: span.start, end: span.start + 15 });
    expect(dragged(span, "start", 600)).toEqual({ start: span.end - 15, end: span.end });
    // the body keeps its length and stays on the day
    const body = dragged(span, "body", 200);
    expect(body.end - body.start).toBe(120);
    expect(body.end).toBeLessThan(24 * 60);
    expect(dragged(span, "body", -2000).start).toBe(0);
    // the buttons of the sheet go five minutes and stay on the day
    expect(shifted("21:30", 5)).toBe("21:35");
    expect(shifted("00:00", -5)).toBe("00:00");
    expect(shifted("23:55", 5)).toBe("23:55");

    // a plan that is done stands where it really was, and where it was planned is its dotted place
    const when = { kind: "timed", start: "19:30", end: "21:30" } as const;
    const done = blockOf(entry({ state: "done", when, actual: { start: "19:30", end: "22:10" } }));
    expect(done?.end).toBe(toMinutes("22:10"));
    expect(done?.planned).toEqual({ start: toMinutes("19:30"), end: toMinutes("21:30") });
    // done on time, or not done: no dotted place
    expect(
      blockOf(entry({ state: "done", when, actual: { start: "19:30", end: "21:30" } }))?.planned,
    ).toBeUndefined();
    expect(blockOf(entry({ when }))?.planned).toBeUndefined();
  });
});
