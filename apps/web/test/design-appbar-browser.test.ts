/**
 * The head of a screen in a real browser (`support/appbar-lab.ts`): the app's own `AppBar`, `AppFrame` and `PageShell` on
 * the app's own style sheet, at the size of a phone, over a body taller than the window. jsdom has no layout and cannot
 * scroll; here the page is scrolled to its end and the head is asked where it is. What is not asked here is each
 * screen's own wrapper (`design-screens-dom.test.tsx` reads those); this is what the head does wherever a screen puts it.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openAppBarLab, untilTrue, type AppBarLab } from "./support/appbar-lab.ts";
import type { Tab } from "./support/browser.ts";

let lab: AppBarLab | undefined;
beforeAll(async () => {
  lab = await openAppBarLab();
}, 60_000);
afterAll(async () => {
  await lab?.quit();
});

interface Head {
  readonly position: string;
  readonly top: number;
  readonly radius: string;
  readonly transform: string;
  readonly scrolled: boolean;
  readonly moved: number;
  readonly tall: boolean;
  readonly tabsBottom: number | null;
  readonly window: number;
}

/** What the head is: its place in the window now, its box, and how far the screen under it was scrolled. */
const READ_HEAD = `(() => {
  const bar = document.querySelector("[data-slot=app-bar]");
  const layer = document.querySelector("[data-scroll-restoration-id=page]");
  const scroller = layer ?? document.scrollingElement;
  const style = getComputedStyle(bar);
  const tabs = document.querySelector("nav");
  return {
    position: style.position,
    top: bar.getBoundingClientRect().top,
    radius: style.borderTopLeftRadius,
    transform: style.transform,
    scrolled: bar.hasAttribute("data-scrolled"),
    moved: scroller.scrollTop,
    tall: scroller.scrollHeight > scroller.clientHeight,
    tabsBottom: tabs === null || layer !== null ? null : tabs.getBoundingClientRect().bottom,
    window: innerHeight,
  };
})()`;

/** The screen under the head is scrolled to its very end. */
const SCROLL_TO_END = `(() => {
  const layer = document.querySelector("[data-scroll-restoration-id=page]");
  const scroller = layer ?? document.scrollingElement;
  scroller.scrollTop = scroller.scrollHeight;
})()`;

describe("app.design.02: the head stays where it is while the screen under it scrolls", () => {
  for (const [screen, what] of [
    ["tab", "a screen of a tab (the month and the tab bar)"],
    ["page", "an entered screen (the way back and the name)"],
  ] as const) {
    test(`app.design.02: ${what}: scrolled to its end, the head is at the top of the window, square and flat, and the tab bar is at the foot`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab = await lab.open(screen);
      const before = await tab.evaluate<Head>(READ_HEAD);
      // not vacuous: there is something to scroll, and it has not been scrolled yet
      expect(before.tall).toBe(true);
      expect(before.moved).toBe(0);
      expect(before.scrolled).toBe(false);
      expect(before.top).toBe(0);

      await tab.evaluate(SCROLL_TO_END);
      // the head draws its rule when the scroll event has come: it is the page's answer, not a time
      await untilTrue(
        tab,
        "document.querySelector('[data-slot=app-bar]').hasAttribute('data-scrolled')",
      );
      const after = await tab.evaluate<Head>(READ_HEAD);
      expect(after.moved).toBeGreaterThan(100);
      expect(after.position).toBe("sticky");
      expect(after.top).toBe(0);
      expect(after.radius).toBe("0px");
      expect(after.transform).toBe("none");
      if (screen === "tab") expect(after.tabsBottom).toBe(after.window);
    }, 30_000);
  }
});

/** Where each thing around the status slot is, to the pixel: what the status must not move. */
interface Places {
  readonly title: ReadonlyArray<number>;
  readonly titleClipped: boolean;
  readonly titleNeeds: number;
  readonly firstLine: ReadonlyArray<number>;
  readonly actions: ReadonlyArray<ReadonlyArray<number>>;
  readonly tabs: ReadonlyArray<number> | null;
  readonly slot: ReadonlyArray<number>;
  readonly head: ReadonlyArray<number>;
  readonly scrollWidth: number;
}

const READ_PLACES = `(() => {
  const box = (element) => {
    const r = element.getBoundingClientRect();
    return [r.top, r.left, r.width, r.height];
  };
  const bar = document.querySelector("[data-slot=app-bar]");
  const title = bar.querySelector("h1");
  const slot = bar.querySelector("[data-slot=status-slot]");
  const first = document.querySelector("[data-first-line]")
    ?? document.querySelector("[role=group]")
    ?? document.querySelector("ol li");
  const tabs = document.querySelector("nav");
  const actions = [...bar.querySelectorAll("a, button")].filter((each) => !slot.contains(each));
  return {
    title: box(title),
    titleClipped: title.scrollWidth > title.clientWidth,
    titleNeeds: title.scrollWidth,
    firstLine: box(first),
    actions: actions.map(box),
    tabs: tabs === null ? null : box(tabs),
    slot: box(slot),
    head: box(bar),
    scrollWidth: document.documentElement.scrollWidth,
  };
})()`;

/** The screen has come to rest: the first line has been in one place for ten frames (an entered screen's body comes in from the right in 200ms). */
const atRest = (tab: Tab): Promise<unknown> =>
  tab.evaluate(`new Promise((done) => {
    const line = () => (document.querySelector("[data-first-line]") ?? document.querySelector("[role=group]") ?? document.querySelector("ol li")).getBoundingClientRect().left;
    let last = NaN;
    let still = 0;
    const look = () => {
      const now = line();
      still = now === last ? still + 1 : 0;
      last = now;
      if (still >= 10) done(true);
      else requestAnimationFrame(look);
    };
    look();
  })`);

const setStatus = (tab: Tab, name: string): Promise<unknown> =>
  tab.evaluate(
    `(async () => { setStatus(${JSON.stringify(name)}); await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))); })()`,
  );

describe("app.design.29: a status moves nothing: the title, the first line, the actions and the tab bar stay where they are", () => {
  for (const [screen, what] of [
    ["tab", "the month's head over its first frame, with the tab bar"],
    ["tight", "the calendar's head in another month: the large name, 오늘, the step and the menu"],
    ["page", "an entered screen"],
  ] as const) {
    test(`app.design.29: ${what}: none, no connection, waiting records, a refused record and none again are the same places to the pixel`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab = await lab.open(screen);
      await atRest(tab);
      await setStatus(tab, "none");
      const empty = await tab.evaluate<Places>(READ_PLACES);
      // the slot is there when it says nothing, at the size it has when it does: 44px by 44px
      expect(empty.slot.slice(2)).toEqual([44, 44]);
      // the head is 56px and the 1px rule under it (the phone's top safe area is 0 here) and the name is not cut at 390px
      expect(empty.head[3]).toBe(57);
      expect(empty.titleClipped, "the title is cut with the slot in place").toBe(false);
      expect(empty.scrollWidth).toBeLessThanOrEqual(390);
      for (const name of ["offline", "pending", "rejected", "none"]) {
        await setStatus(tab, name);
        const now = await tab.evaluate<Places>(READ_PLACES);
        expect(now, `after "${name}"`).toEqual(empty);
        if (name !== "none") {
          // the slot says it: a button of 44px at least, that has the sentence for its name
          const button = await tab.evaluate<ReadonlyArray<number>>(
            `(() => { const r = document.querySelector("[data-slot=status-slot] button").getBoundingClientRect(); return [r.width, r.height]; })()`,
          );
          expect(button[0]).toBeGreaterThanOrEqual(44);
          expect(button[1]).toBeGreaterThanOrEqual(44);
        }
      }
    }, 30_000);
  }

  for (const width of [360, 390]) {
    test(`app.design.29: the month's head of another year is whole at ${width}px in a face wider than the one it was drawn with: two lines at the space, never cut`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab = await lab.open("tight", width);
      await atRest(tab);
      // the CI's Linux Chrome and an Android phone draw Hangul wider (Noto Sans CJK); a spacing on the name stands for it
      await tab.evaluate(
        `(() => { const style = document.createElement("style"); style.textContent = "[data-slot=app-bar] h1 { letter-spacing: 0.2em }"; document.head.append(style); })()`,
      );
      await atRest(tab);
      const now = await tab.evaluate<Places>(READ_PLACES);
      expect(now.titleClipped, "the title is cut with the slot in place").toBe(false);
      expect(now.head[3]).toBe(57);
      expect(now.scrollWidth).toBeLessThanOrEqual(width);
      // it did not need to be cut because it is on two lines: taller than one line, inside the head
      expect(now.title[3]).toBeLessThanOrEqual(56);
    }, 30_000);
  }

  test("app.design.29: the check can fail: a band in the flow under the head moves the first line", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.open("tight");
    const before = await tab.evaluate<Places>(READ_PLACES);
    await tab.evaluate(
      `(() => { const band = document.createElement("div"); band.style.height = "44px"; document.querySelector("[data-slot=app-bar]").after(band); })()`,
    );
    const after = await tab.evaluate<Places>(READ_PLACES);
    expect(after.firstLine[0]).toBeGreaterThanOrEqual((before.firstLine[0] ?? 0) + 44);
    expect(after).not.toEqual(before);
  }, 30_000);
});

test("record.photo-status.14: with the text at 150% the mark of a failure is as large as before, and only its number grows, to 24px", async () => {
  if (lab === undefined) throw new Error("the lab did not start");
  const tab = await lab.open("tab");
  await atRest(tab);
  await setStatus(tab, "rejected");
  const sizes = (): Promise<Readonly<Record<string, ReadonlyArray<number>>>> =>
    tab.evaluate(`(() => Object.fromEntries(["slot", "pill", "disc", "count"].map((part) => {
      const box = document.querySelector("[data-slot=app-bar] [data-slot=status-" + part + "]").getBoundingClientRect();
      return [part, [box.width, box.height]];
    })))()`);
  const mark = { slot: [44, 44], pill: [36, 36], disc: [28, 28] };
  expect(await sizes()).toEqual({ ...mark, count: [20, 20] });
  await tab.evaluate(`(() => { document.documentElement.style.fontSize = "24px"; })()`);
  expect(await sizes()).toEqual({ ...mark, count: [24, 24] });
  // the circle stands in the middle of its place, and the press takes nothing of what is beside it
  const stands = await tab.evaluate<{
    readonly off: ReadonlyArray<number>;
    readonly press: ReadonlyArray<number>;
  }>(`(() => {
    const slot = document.querySelector("[data-slot=app-bar] [data-slot=status-slot]");
    const at = slot.getBoundingClientRect();
    const pill = slot.querySelector("[data-slot=status-pill]").getBoundingClientRect();
    const press = slot.querySelector("button").getBoundingClientRect();
    const whole = (px) => Math.round(px);
    return {
      off: [whole(pill.left + pill.width / 2 - at.left - at.width / 2), whole(pill.top + pill.height / 2 - at.top - at.height / 2)],
      press: [whole(press.left - at.left), whole(press.top - at.top), whole(press.width), whole(press.height)],
    };
  })()`);
  expect(stands).toEqual({ off: [0, 0], press: [0, 0, 44, 44] });
}, 30_000);

/** A box as the page measures it. */
interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

interface Bubble {
  readonly bubble: Box;
  readonly place: Box;
  readonly head: Box;
  readonly slot: Box;
  readonly title: Box;
  readonly first: Box;
  readonly controls: ReadonlyArray<Box>;
  readonly position: string;
  readonly pointer: string;
  readonly words: string;
  readonly cut: boolean;
  readonly shown: string | null | undefined;
}

/** The line of the moment the connection goes, and what is around it in the head, as boxes. */
const READ_BUBBLE = `(() => {
  const box = (element) => {
    const r = element.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  const bar = document.querySelector("[data-slot=app-bar]");
  const bubble = document.querySelector("[data-slot=status-bubble]");
  const slot = bar.querySelector("[data-slot=status-slot]");
  const first = document.querySelector("[data-first-line]")
    ?? document.querySelector("[role=group]")
    ?? document.querySelector("ol li");
  const controls = [...bar.querySelectorAll("a, button")].filter((each) => !slot.contains(each));
  const text = bubble.firstElementChild;
  return {
    bubble: box(bubble),
    place: box(bubble.parentElement),
    head: box(bar),
    slot: box(slot),
    title: box(bar.querySelector("h1")),
    first: box(first),
    controls: controls.map(box),
    position: getComputedStyle(bubble).position,
    pointer: getComputedStyle(bubble).pointerEvents,
    words: bubble.textContent,
    cut: text.scrollWidth > text.clientWidth,
    shown: [...bubble.children].find((each) => getComputedStyle(each).display !== "none")?.textContent,
  };
})()`;

/** Whether two boxes cover each other by more than a hair (they may touch). */
const covers = (a: Box, b: Box): boolean =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;

/** The connection goes while the screen is open: the head's own line is there and its boxes are read at once. */
const connectionGoes = async (
  tab: Tab,
): Promise<{ readonly empty: Places; readonly now: Places; readonly bubble: Bubble }> => {
  await atRest(tab);
  await setStatus(tab, "none");
  const empty = await tab.evaluate<Places>(READ_PLACES);
  await tab.evaluate(`(() => { setStatus("offline"); })()`);
  await untilTrue(tab, "document.querySelector('[data-slot=status-bubble]') !== null");
  const now = await tab.evaluate<Places>(READ_PLACES);
  return { empty, now, bubble: await tab.evaluate<Bubble>(READ_BUBBLE) };
};

describe("app.tabs.33: in a window of 205px (the page zoomed to 200%) a name is on lines and a field has its room", () => {
  test("app.tabs.33: the head of an entered screen is whole at 205px on more than one line, nothing goes past the window", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.open("page", 205);
    await atRest(tab);
    await tab.evaluate(
      `(() => { document.querySelector("[data-slot=app-bar] h1").textContent = "11월 28일 토요일"; })()`,
    );
    await atRest(tab);
    const now = await tab.evaluate<Places>(READ_PLACES);
    expect(now.titleClipped, "the name is cut").toBe(false);
    // it grew to hold the name: a head of two lines or more is taller than 56px, and the name is inside it
    expect(now.title[3]).toBeGreaterThan(40);
    expect(now.head[3]).toBeGreaterThanOrEqual(57);
    expect((now.title[0] ?? 0) + (now.title[3] ?? 0)).toBeLessThanOrEqual(
      (now.head[0] ?? 0) + (now.head[3] ?? 0),
    );
    expect(now.scrollWidth).toBeLessThanOrEqual(205);
  }, 30_000);
});

describe("app.design.40: the line of the moment the connection goes is inside the head, right of the name and left of the slot, and covers nothing", () => {
  for (const width of [360, 390]) {
    for (const [screen, what] of [
      ["month", "the month's head of this year (10월, 오늘, the step and the settings gear)"],
      ["tight", "the month's head of another year (the long name and all the controls)"],
      ["day", "the day's page (the way back and a whole date)"],
      ["page", "an entered screen"],
      ["tab", "the month's head over its first frame, with the tab bar"],
    ] as const) {
      test(`app.design.40: ${what} at ${width}px: the line is in the head, out of the flow, and its box covers neither the name, a control, the slot nor the first line of the body`, async () => {
        if (lab === undefined) throw new Error("the lab did not start");
        const tab = await lab.open(screen, width);
        const { empty, now, bubble } = await connectionGoes(tab);
        const where = `${screen} ${width}px ${JSON.stringify(bubble)}`;
        // out of the flow: nothing of the head or the body is a pixel away from where it was with no line
        expect(now, where).toEqual(empty);
        expect(bubble.position).toBe("absolute");
        expect(bubble.pointer).toBe("none");
        expect(bubble.words).toContain("마지막으로 본 모습이에요");
        if (bubble.place.width < 104) {
          // the head is full (a long name, all the controls): nothing is drawn (the words stay for a reader) rather than a sliver of a line or a sentence cut in the middle
          expect(bubble.bubble.width, where).toBeLessThanOrEqual(1);
          return;
        }
        // there is room for the first words, whole (`연결이 없어요`), and the whole sentence where it fits: the line is drawn and is not cut
        // the whole sentence where the place is 272px or more; where it is less the first words only, never a sentence cut in the middle
        if (bubble.place.width >= 272)
          expect(bubble.shown, where).toContain("마지막으로 본 모습이에요");
        else expect(bubble.shown, where).toBe("연결이 없어요");
        // inside the head, in the place the name leaves, whose right end is the slot's left
        expect(bubble.bubble.top, where).toBeGreaterThanOrEqual(bubble.head.top);
        expect(bubble.bubble.bottom, where).toBeLessThanOrEqual(bubble.head.bottom);
        expect(bubble.bubble.left, where).toBeGreaterThanOrEqual(bubble.place.left - 0.5);
        expect(bubble.bubble.right, where).toBeLessThanOrEqual(bubble.place.right + 0.5);
        expect(bubble.place.right, where).toBeLessThanOrEqual(bubble.slot.left + 0.5);
        expect(bubble.bubble.left, where).toBeGreaterThanOrEqual(bubble.title.right - 0.5);
        // and over nothing
        expect(covers(bubble.bubble, bubble.title), `the name ${where}`).toBe(false);
        expect(covers(bubble.bubble, bubble.slot), `the slot ${where}`).toBe(false);
        expect(covers(bubble.bubble, bubble.first), `the body ${where}`).toBe(false);
        for (const control of bubble.controls)
          expect(covers(bubble.bubble, control), `a control ${where}`).toBe(false);
        expect(now.scrollWidth).toBeLessThanOrEqual(width);
      }, 30_000);
    }
  }

  test("app.design.40: the check can fail: a line put over the name is a box that covers it", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.open("day", 390);
    await connectionGoes(tab);
    await tab.evaluate(
      `(() => { const bubble = document.querySelector("[data-slot=status-bubble]"); bubble.style.right = "auto"; bubble.style.left = "-200px"; bubble.style.maxWidth = "none"; })()`,
    );
    const moved = await tab.evaluate<Bubble>(READ_BUBBLE);
    expect(covers(moved.bubble, moved.title)).toBe(true);
  }, 30_000);
});
