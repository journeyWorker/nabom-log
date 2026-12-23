/**
 * The day in a window wider than a phone, in a real Chrome over the mock server: from 840px the week's days stand and the
 * rest is one scroll, from 600 to 839px the list alone scrolls as it always did, and a fold or an unfold between them keeps
 * what was open, what was written and what stood first.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import {
  dayWorld,
  hourLine,
  INSTALLABLE,
  openList,
  openTimetable,
  pressAt,
  SCROLL,
  scrollTo,
  seen,
  settled,
  TODAY,
  VIEW,
} from "./support/day-scroll.ts";
import { boxOf, centre, hold, keep, titles, wait } from "./support/list-order.ts";
import { holdPagesAt } from "./support/test-clock.ts";

let lab: DayLab | undefined;
let release: (() => void) | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
beforeEach(() => {
  release = holdPagesAt(`${TODAY}T14:20:00+09:00`);
});
afterEach(async () => {
  await lab?.fresh();
  release?.();
});
afterAll(async () => {
  await lab?.quit();
});

const GUIDE = `[...document.querySelectorAll("main [data-slot=alert]")].find((each) => each.textContent.includes("홈 화면에 추가"))`;
const SIDE = `document.querySelector("[data-slot=side-rows] [data-slot=side-row]")`;
const GRIP = `document.querySelector("[data-slot=side-rows] [data-slot=row-grip]")`;
const SIDE_ROWS = `document.querySelectorAll("[data-slot=side-rows] > [data-slot=reorder-row]").length`;

describe("schedule.day-scroll.17: from 840px the week's days stand and the day goes by under them", () => {
  for (const [width, height] of [
    [859, 898],
    [1280, 800],
  ] as const) {
    test(`schedule.day-scroll.17: at ${width}x${height} the date line, the photos and the rows go by, the head keeps the week's name, and the install guide is the last of the day`, async () => {
      const tab = await openList(lab!, width, height, dayWorld() + INSTALLABLE);
      const start = await seen(tab);
      expect(start.week).toBeCloseTo(start.bar, 0);
      expect(start.view.top).toBeGreaterThanOrEqual(start.week + 88);
      await scrollTo(tab, 100_000);
      await keep(tab, `day-${width}-end`);
      const end = await seen(tab);
      expect(end.week).toBe(start.week);
      expect(end.title).toBe(start.title);
      expect(end.dateEnd).toBeLessThan(end.view.top);
      const guide = await boxOf(tab, GUIDE);
      const last = await boxOf(tab, `document.querySelector("[data-slot=day-list]")`);
      if (guide === null || last === null) throw new Error("the guide and the list");
      expect(guide.top).toBeGreaterThanOrEqual(last.bottom - 1);
      expect(guide.bottom).toBeLessThanOrEqual(end.view.bottom + 0.5);
      await tab.close();
    }, 120_000);
  }

  test("schedule.day-scroll.17: a row of 언젠가 let go on the date line or the photos is put nowhere and goes back", async () => {
    const tab = await openList(lab!, 1280, 800, dayWorld());
    const rows = await titles(tab, "list-rows");
    const side = await tab.evaluate<number>(SIDE_ROWS);
    const from = await centre(tab, GRIP, false);
    for (const place of [
      `document.querySelector("main h2")`,
      `document.querySelector("[data-slot=day-photos]")`,
    ]) {
      const at = await boxOf(tab, place);
      if (at === null) throw new Error(place);
      const to = { x: at.left + 40, y: (at.top + at.bottom) / 2 };
      await hold(tab, from, to);
      expect(await tab.evaluate(`document.querySelector("[data-slot=drop-end]")`)).toBeNull();
      await tab.touch("touchEnd", to.x, to.y);
      await wait(900);
      expect(await titles(tab, "list-rows")).toEqual(rows);
      expect(await tab.evaluate<number>(SIDE_ROWS)).toBe(side);
    }
    await tab.close();
  }, 120_000);

  for (const how of ["in hand", "carried"] as const) {
    test(`schedule.day-scroll.17: with the band folded, a to-do ${how} opens it, and let go with no time it is put on the day`, async () => {
      const tab = await openList(lab!, 1280, 800, dayWorld());
      await pressAt(tab, VIEW("시간표"));
      await settled(tab);
      expect((await seen(tab)).line).not.toBeNull();
      const [name] = await titles(tab, "side-rows");
      if (how === "in hand") {
        await pressAt(tab, SIDE);
        await untilTrue(
          tab,
          `document.querySelector("[data-slot=drop-end]")?.tagName === "BUTTON"`,
        );
        await settled(tab);
        expect((await seen(tab)).line).toBeNull();
        const at = await centre(tab, `document.querySelector("[data-slot=drop-end]")`, false);
        await tab.click(at.x, at.y);
      } else {
        const from = await centre(tab, GRIP, false);
        await hold(tab, from, { x: from.x - 120, y: from.y + 10 });
        await untilTrue(tab, `document.querySelector("[data-slot=untimed-band]") !== null`);
        await settled(tab);
        const rows = await boxOf(tab, `document.querySelector("[data-slot=band-rows]")`);
        if (rows === null) throw new Error("the band's rows");
        const to = { x: (rows.left + rows.right) / 2, y: rows.top + 30 };
        for (let step = 1; step <= 10; step += 1) {
          await tab.touch(
            "touchMove",
            from.x - 120 + ((to.x - from.x + 120) * step) / 10,
            from.y + 10 + ((to.y - from.y - 10) * step) / 10,
          );
          await wait(24);
        }
        await untilTrue(tab, `document.querySelector("[data-slot=drop-end]") !== null`);
        await tab.touch("touchEnd", to.x, to.y);
      }
      await untilTrue(
        tab,
        `[...document.querySelectorAll("[data-slot=band-rows] > [data-slot=reorder-row]")].at(-1)?.dataset.name === ${JSON.stringify(name)}`,
      );
      await tab.close();
    }, 120_000);
  }
});

describe("schedule.day-scroll.28: with a to-do in hand the band is not folded", () => {
  test("schedule.day-scroll.28: `시간표` pressed with a to-do in hand leaves the head where it is with the band open under it and `끝에 놓기` in it", async () => {
    const tab = await openList(lab!, 1280, 800, dayWorld());
    await pressAt(tab, SIDE);
    await untilTrue(tab, `document.querySelector("[data-slot=drop-end]")?.tagName === "BUTTON"`);
    await settled(tab);
    const before = await seen(tab);
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    const at = await seen(tab);
    expect(at.choice).toBe(before.choice);
    expect(at.line).toBeNull();
    expect(at.band ?? 0).toBeGreaterThan(at.choice);
    expect(
      await tab.evaluate(
        `document.querySelector("[data-fade-active] [data-slot=untimed-band] [data-slot=drop-end]")?.tagName`,
      ),
    ).toBe("BUTTON");
    await tab.close();
  }, 120_000);
});

describe("schedule.day-scroll.18: from 600 to 839px the day is as it was", () => {
  test("schedule.day-scroll.18: at 617x960 the install guide, the week and the date line stand over a list that scrolls alone, with nothing of the one scroll in it", async () => {
    const tab = await openList(lab!, 617, 960, dayWorld() + INSTALLABLE);
    const start = await seen(tab);
    const guide = await boxOf(tab, GUIDE);
    expect(guide?.bottom ?? 0).toBeLessThanOrEqual(start.week);
    expect(start.view.top).toBeGreaterThan(start.dateEnd);
    for (const slot of ["plan-now", "day-photos", "day-more"])
      expect(await boxOf(tab, `document.querySelector("[data-slot=${slot}]")`), slot).toBeNull();
    await scrollTo(tab, 300);
    const on = await seen(tab);
    expect({ ...on, top: 0, max: 0 }).toEqual({ ...start, top: 0, max: 0 });
    /* the hours open past the band, whichever way they are asked for */
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    const hours = await seen(tab);
    expect(hours.line).toBeNull();
    expect(hours.week).toBe(start.week);
    expect(hours.passed?.top ?? 0).toBeCloseTo(hours.view.top, 0);
    expect((await hourLine(tab, 13)) - (hours.passed?.bottom ?? 0)).toBeCloseTo(18, 0);
    await tab.close();
  }, 120_000);
});

describe("schedule.day-scroll.18: late in the evening the hours open at now, whatever is under the last one", () => {
  for (const [width, height, under] of [
    [617, 960, false],
    [859, 898, true],
  ] as const) {
    test(`schedule.day-scroll.18: at ten in the evening at ${width}x${height} the hour before now is under the line, and the day ${under ? "goes on until its last hour is there" : "ends at `다음 날 보기`, as it did"}`, async () => {
      const back = holdPagesAt(`${TODAY}T22:00:00+09:00`);
      const tab = await openTimetable(lab!, width, height, dayWorld()).finally(back);
      const at = await seen(tab);
      expect((await hourLine(tab, 21)) - (at.passed?.bottom ?? 0)).toBeCloseTo(18, 0);
      await scrollTo(tab, 100_000);
      const end = await seen(tab);
      const next = await boxOf(tab, `document.querySelector("[data-slot=next-day]")`);
      if (next === null) throw new Error("the way to the next day");
      if (under) expect(next.top - (end.passed?.bottom ?? 0)).toBeLessThan(120);
      else expect(next.bottom).toBeCloseTo(end.view.bottom, 0);
      await tab.close();
    }, 120_000);
  }
});

/** The name of the first row that is seen whole or in part, and how far its top is from the top of what scrolls. */
const firstRow = (tab: Tab) =>
  tab.evaluate<{ name: string; from: number }>(
    `(() => { const top = ${SCROLL}.getBoundingClientRect().top; const row = [...document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]")].find((each) => each.getBoundingClientRect().bottom > top + 1); return { name: row.dataset.name, from: row.getBoundingClientRect().top - top }; })()`,
  );

const WIDTHS = [
  [859, 898],
  [617, 960],
  [384, 778],
] as const;

describe("schedule.day-scroll.19: a fold and an unfold keep what is open, what is written and what stood first", () => {
  test("schedule.day-scroll.19: the first row of the list stays the first through 384, 859, 617 and 384px", async () => {
    const tab = await openList(lab!, 384, 778, dayWorld(16));
    await scrollTo(tab, 520);
    const first = await firstRow(tab);
    for (const [width, height] of WIDTHS) {
      await tab.viewport(width, height);
      await settled(tab);
      const now = await firstRow(tab);
      expect(now.name, `at ${width}px`).toBe(first.name);
      expect(now.from, `at ${width}px`).toBeCloseTo(first.from, 0);
    }
    await tab.close();
  }, 120_000);

  test("schedule.day-scroll.19: at the day's top it stays at the top, and the hour under the line stays under it", async () => {
    const list = await openList(lab!, 384, 778, dayWorld());
    for (const [width, height] of WIDTHS) {
      await list.viewport(width, height);
      await settled(list);
      expect((await seen(list)).top, `at ${width}px`).toBe(0);
    }
    await lab!.fresh();
    const hours = await openTimetable(lab!, 384, 778, dayWorld());
    for (const [width, height] of WIDTHS) {
      await hours.viewport(width, height);
      await settled(hours);
      const { passed } = await seen(hours);
      expect((await hourLine(hours, 13)) - (passed?.bottom ?? 0), `at ${width}px`).toBeCloseTo(
        18,
        0,
      );
    }
    await hours.close();
  }, 120_000);

  test("schedule.day-scroll.19: the band folded under the head: from a phone to 859px and back the head, the line and the hour under it stand; at 617px the hours are open at that hour", async () => {
    const tab = await openList(lab!, 384, 778, dayWorld());
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    for (const [width, height] of WIDTHS) {
      await tab.viewport(width, height);
      await settled(tab);
      const at = await seen(tab);
      const line = width === 859 ? at.line : at.passed;
      expect(line, `at ${width}px`).not.toBeNull();
      expect((await hourLine(tab, 13)) - (line?.bottom ?? 0), `at ${width}px`).toBeCloseTo(18, 0);
    }
    await tab.close();
  }, 120_000);

  test("schedule.day-scroll.19: a plan that is open with words typed in it, and words on the day's line, are there at every width", async () => {
    const tab = await openList(lab!, 859, 898, dayWorld());
    const write = `document.querySelector("[data-slot=day-list] input")`;
    await tab.evaluate(`${write}.focus()`);
    await tab.type("적던 줄");
    await tab.evaluate(
      `[...document.querySelectorAll("[data-slot=list-rows] button")].find((each) => each.textContent.startsWith("방 정리")).click()`,
    );
    const field = `[...document.querySelectorAll("[data-slot=column-side] input")].find((each) => each.value.startsWith("방 정리"))`;
    await untilTrue(tab, `${field} !== undefined`);
    await tab.evaluate(
      `(() => { const field = ${field}; window.__field = field; field.focus(); field.setSelectionRange(field.value.length, field.value.length); })()`,
    );
    await tab.type(" 그리고 창문");
    const path = await tab.evaluate("location.pathname");
    for (const [width, height] of [...WIDTHS.slice(1), WIDTHS[0]]) {
      await tab.viewport(width, height);
      await settled(tab);
      expect(await tab.evaluate("location.pathname"), `at ${width}px`).toBe(path);
      expect(await tab.evaluate("window.__field.isConnected"), `at ${width}px`).toBe(true);
      expect(await tab.evaluate("window.__field.value"), `at ${width}px`).toBe(
        "방 정리 그리고 창문",
      );
      expect(await tab.evaluate(`${write}.value`), `at ${width}px`).toBe("적던 줄");
    }
    await tab.close();
  }, 120_000);
});
