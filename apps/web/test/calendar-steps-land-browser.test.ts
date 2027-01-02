/**
 * `‹ ›` go as many months as they were pressed, on a phone whose main thread is late too (`support/day-lab.ts`, a real
 * Chrome). On an Android emulator three presses of `‹` stood four or five months back: the browser's own smooth scroll
 * goes on off the main thread, and what the page wrote to `scrollTop` before it was told of that had it added. The
 * lateness is made here, not hoped for.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { formatMonthHead, monthOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { OFFSET_ENV } from "./support/test-clock.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const NOW = monthOf(todayOf());
const SCROLLER = `[...document.querySelectorAll("[class*='touch-pan-y'][class*='overflow-y-auto']")].find((each) => each.clientHeight > 0)`;
/** The name the head has now: that of another year stands over it for a moment as it leaves (D154). */
const HEAD = `document.querySelector("[data-slot=app-bar] h1 [data-fade-active]")?.textContent`;
const headIs = (month: string): string => `${HEAD} === ${JSON.stringify(formatMonthHead(month))}`;
const groupOf = (month: string): string =>
  `document.querySelector("[role=group][aria-label='${Number(month.slice(0, 4))}년 ${Number(month.slice(5))}월 캘린더']")`;
/** The address of a month: this one is the address without `?m=`. */
const addressOf = (month: string): string => (month === NOW ? "" : `?m=${month}`);

/**
 * From here on, once a press has moved the calendar by 100px, a long task keeps the main thread for 400ms, and the timers
 * that came due meanwhile run before the next frame tells the page how far the browser has scrolled: the order that the
 * phone had by chance. The browser scrolls off the main thread only from 1.5 device pixels, so the page is given a phone's.
 */
const lateOnTheWay = async (tab: Tab): Promise<void> => {
  await tab.viewport(384, 778, 2.625);
  await tab.evaluate(`(() => {
    const set = window.setTimeout.bind(window);
    const clear = window.clearTimeout.bind(window);
    const waiting = new Map();
    window.setTimeout = (run, ms = 0, ...args) => {
      const go = () => { waiting.delete(id); run(...args); };
      const id = set(go, ms);
      waiting.set(id, { at: performance.now() + ms, go });
      return id;
    };
    window.clearTimeout = (id) => { waiting.delete(id); clear(id); };
    const task = new MessageChannel();
    task.port1.onmessage = () => {
      const until = performance.now() + 400;
      while (performance.now() < until);
      for (const [id, timer] of [...waiting].sort((a, b) => a[1].at - b[1].at))
        if (timer.at <= until && waiting.has(id)) { clear(id); timer.go(); }
    };
    const scroller = ${SCROLLER};
    let from = scroller.scrollTop;
    let kept = false;
    document.addEventListener("click", () => { from = scroller.scrollTop; kept = false; }, true);
    scroller.addEventListener("scroll", () => {
      if (kept || Math.abs(scroller.scrollTop - from) < 100) return;
      kept = true;
      requestAnimationFrame(() => task.port2.postMessage(undefined));
    });
  })()`);
};

/** From here on every name the head has and every address the tab has is kept, in the order they came. */
const keepWhatIsSaid = (tab: Tab): Promise<void> =>
  tab.evaluate(`(() => {
    const said = { heads: [], addresses: [] };
    window.said = said;
    const look = () => {
      const head = ${HEAD};
      if (head !== undefined && head !== said.heads.at(-1)) said.heads.push(head);
      if (location.search !== said.addresses.at(-1)) said.addresses.push(location.search);
    };
    new MutationObserver(look).observe(document.body, { childList: true, subtree: true, characterData: true });
    // the router writes its addresses by a way of its own: they are looked for
    setInterval(look, 10);
    look();
  })()`);

interface Rest {
  readonly heads: ReadonlyArray<string>;
  readonly addresses: ReadonlyArray<string>;
  readonly head: string;
  readonly address: string;
}

/** What was said until the calendar has been still for a second and a half: longer than any move, and than the address waits for the head. */
const atRest = (tab: Tab): Promise<Rest> =>
  tab.evaluate(`new Promise((done) => {
    const scroller = ${SCROLLER};
    let last = scroller.scrollTop;
    let since = performance.now();
    const look = () => {
      if (scroller.scrollTop !== last) { last = scroller.scrollTop; since = performance.now(); }
      if (performance.now() - since > 1500) done({ ...window.said, head: ${HEAD}, address: location.search });
      else setTimeout(look, 20);
    };
    look();
  })`);

/** How far the month's first week is from its place, right under the weekday names. */
const offPlace = (tab: Tab, month: string): Promise<number> =>
  tab.evaluate(
    `Math.abs(${groupOf(month)}.getBoundingClientRect().top - ${SCROLLER}.getBoundingClientRect().top)`,
  );

/** A frame is told to be 16ms after the one before, however late it is: a move is seen on its way on any machine. */
const evenFrames = (tab: Tab): Promise<void> =>
  tab.evaluate(`(() => {
    const own = window.requestAnimationFrame.bind(window);
    let real = 0;
    let told = performance.now();
    // a move counts from its press
    document.addEventListener("click", () => { told = performance.now(); }, true);
    window.requestAnimationFrame = (run) => own((now) => { if (now !== real) { real = now; told += 16; } run(told); });
  })()`);

const prev = `document.querySelector("[data-slot=app-bar] button[aria-label='이전 달']")`;

/** `‹` is pressed, and at the first frame that finds the window on its way `then` runs (`scroller` is the calendar's). */
const onTheWay = (then: string): string => `new Promise((done, fail) => {
    const scroller = ${SCROLLER};
    const from = scroller.scrollTop;
    const until = performance.now() + 5000;
    const fire = (type, x, y) => scroller.dispatchEvent(new PointerEvent(type, { pointerType: "touch", clientX: x, clientY: y, bubbles: true }));
    ${prev}.click();
    const look = () => {
      if (performance.now() > until) return fail(new Error("the window never left its month"));
      if (scroller.scrollTop === from) return requestAnimationFrame(look);
      ${then}
    };
    requestAnimationFrame(look);
  })`;

describe("‹ goes back as many months as it is pressed", () => {
  for (const [how, apart] of [
    ["quickly", 120],
    ["slowly", 1500],
  ] as const)
    test(`pressed three times ${how} on a late main thread, the head and the address name the months asked for and no other, and the calendar stands at the third`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab = await lab.openCalendar(384, 778);
      await lateOnTheWay(tab);
      const spot = await tab.evaluate<{ readonly x: number; readonly y: number }>(
        `(() => { const box = ${prev}.getBoundingClientRect(); return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }; })()`,
      );
      await keepWhatIsSaid(tab);
      const at = Date.now() - Number(process.env[OFFSET_ENV] ?? 0);
      for (const press of [1, 2, 3]) {
        await tab.touch("touchStart", spot.x, spot.y, at + press * apart);
        await tab.touch("touchEnd", spot.x, spot.y, at + press * apart + 10);
        await untilTrue(tab, headIs(shiftMonth(NOW, -press)));
        if (apart > 1000) await new Promise((resolve) => setTimeout(resolve, apart));
      }
      const months = [0, -1, -2, -3].map((by) => shiftMonth(NOW, by));
      const rest = await atRest(tab);
      expect(rest.heads).toEqual(months.map((each) => formatMonthHead(each)));
      // two presses can be one address when the second comes before the first is written: the others come in their order
      expect(rest.addresses).toEqual(
        months.map(addressOf).filter((each) => rest.addresses.includes(each)),
      );
      expect(rest.address).toBe(addressOf(shiftMonth(NOW, -3)));
      expect(await offPlace(tab, shiftMonth(NOW, -3))).toBeLessThan(2);
      await tab.close();
    }, 120_000);

  test("‹ pressed the moment the calendar was scrolled to another month counts from that month", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const from = shiftMonth(NOW, 1);
    const to = shiftMonth(NOW, 2);
    const tab = await lab.openCalendar(384, 778, from);
    // pressed in the frame the head names the month, before the address has followed it
    await tab.evaluate(`new Promise((done) => {
      const scroller = ${SCROLLER};
      scroller.scrollTop += ${groupOf(to)}.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      const look = () => {
        if (!(${headIs(to)})) return requestAnimationFrame(look);
        ${prev}.click();
        done(true);
      };
      look();
    })`);
    const rest = await atRest(tab);
    expect(rest.head).toBe(formatMonthHead(from));
    expect(rest.address).toBe(addressOf(from));
    expect(await offPlace(tab, from)).toBeLessThan(2);
    await tab.close();
  }, 120_000);

  test("a back in the moment ‹ has written its month brings the calendar back, and leaves both entries as they were", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(384, 778);
    const before = await tab.entries();
    // the router writes the address in a microtask of the press: the back is asked for before anything is drawn
    await tab.evaluate(`new Promise((done) => {
      ${prev}.click();
      let tries = 0;
      const back = () => {
        if (location.search !== "") { history.back(); done(true); }
        else if ((tries += 1) < 1000) queueMicrotask(back);
        else setTimeout(back);
      };
      back();
    })`);
    const rest = await atRest(tab);
    expect(rest.head).toBe(formatMonthHead(NOW));
    expect(rest.address).toBe("");
    expect(await offPlace(tab, NOW)).toBeLessThan(2);
    const after = await tab.entries();
    expect(after.index).toBe(before.index);
    expect(after.urls.map((url) => new URL(url).search).slice(before.index)).toEqual([
      "",
      addressOf(shiftMonth(NOW, -1)),
    ]);
    await tab.close();
  }, 120_000);
});

describe("a finger put on the calendar while it is on its way", () => {
  test("stops it there: the head and the address name the month that is in the window, and it does not go on", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(384, 778);
    await evenFrames(tab);
    // a first frame of the way is a small part of it: this month still has most of the window
    const stood = await tab.evaluate<number>(
      onTheWay(`
      fire("pointerdown", 190, 400);
      const at = scroller.scrollTop;
      fire("pointerup", 190, 400);
      return done(at);`),
    );
    const rest = await atRest(tab);
    expect(await tab.evaluate<number>(`${SCROLLER}.scrollTop`)).toBe(stood);
    const seen = await tab.evaluate<string>(`(() => {
      const box = ${SCROLLER}.getBoundingClientRect();
      const shown = (group) => { const each = group.getBoundingClientRect(); return Math.min(each.bottom, box.bottom) - Math.max(each.top, box.top); };
      const [most] = [...${SCROLLER}.querySelectorAll("[role=group]")].sort((a, b) => shown(b) - shown(a));
      return most.getAttribute("aria-label");
    })()`);
    const month = [NOW, shiftMonth(NOW, -1)].find(
      (each) => seen === `${Number(each.slice(0, 4))}년 ${Number(each.slice(5))}월 캘린더`,
    );
    if (month === undefined) throw new Error(`the window is at ${seen}`);
    expect(rest.head).toBe(formatMonthHead(month));
    expect(rest.address).toBe(addressOf(month));
    await tab.close();
  }, 120_000);

  test("does not press the day it came down on, and the next press does, a key's or a reader's too though the one that stopped it ended with no click", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(384, 778);
    await evenFrames(tab);
    const aDay = `
      const box = scroller.getBoundingClientRect();
      const day = [...scroller.querySelectorAll("[data-date]")].find((each) => { const at = each.getBoundingClientRect(); return at.top >= box.top && at.bottom <= box.bottom; });`;
    const touch = `${aDay}
      for (const type of ["pointerdown", "pointerup"]) day.dispatchEvent(new PointerEvent(type, { pointerType: "touch", clientX: 190, clientY: 400, bubbles: true }));`;
    // a finger's click counts its press (`detail`)
    await tab.evaluate(
      onTheWay(
        `${touch} day.dispatchEvent(new MouseEvent("click", { detail: 1, bubbles: true })); return done(true);`,
      ),
    );
    await atRest(tab);
    expect(await tab.evaluate<string>("location.pathname")).toBe("/calendar");
    await tab.evaluate(onTheWay(`${touch} return done(true);`));
    await atRest(tab);
    // a click alone that counts none, as Enter and a reader send it
    await tab.evaluate(`(() => { const scroller = ${SCROLLER}; ${aDay} day.click(); })()`);
    await untilTrue(tab, `location.pathname.startsWith("/day/")`);
    await tab.close();
  }, 120_000);

  test("and swiped to the month before goes one more month back from the one it was on its way to", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(384, 778);
    await evenFrames(tab);
    await keepWhatIsSaid(tab);
    await tab.evaluate(
      onTheWay(`
      fire("pointerdown", 100, 400);
      return setTimeout(() => { fire("pointerup", 280, 405); done(true); }, 60);`),
    );
    const rest = await atRest(tab);
    const months = [0, -1, -2].map((by) => shiftMonth(NOW, by));
    expect(rest.heads).toEqual(months.map((each) => formatMonthHead(each)));
    expect(rest.address).toBe(addressOf(shiftMonth(NOW, -2)));
    expect(await offPlace(tab, shiftMonth(NOW, -2))).toBeLessThan(2);
    await tab.close();
  }, 120_000);
});
