/**
 * Photos picked on a card of words in the album, in a real Chrome over the mock server (D150): the card makes room for
 * them as they are picked, smoothly and once, the page goes with it as far as shows the card, and nothing that becomes of
 * the photos after moves a card or the page. What is the same after is counted from when the room has opened, in the
 * places of the page and not of the window.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import {
  atRest,
  BACK_ONLINE,
  boxes,
  HOLD_UPLOADS,
  pickGood,
  pickUnreadable,
  serverDoes,
  untilSays,
} from "./support/picked-photos.ts";
import { holdPagesAt } from "./support/test-clock.ts";

let lab: DayLab;
let letClockGo: () => void;
beforeAll(async () => {
  // the seeded days are all in one month, with cards of words and of photos on both columns
  letClockGo = holdPagesAt("2026-12-14T12:00:00+09:00");
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  letClockGo();
  await lab.quit();
});

const CARDS = "[data-slot=moment-card]";
/** Seeded days with words and no photo: the first card of the wall, and two further down in the other column. */
const [FIRST, MIDDLE, LOWER] = ["2026-12-13", "2026-12-08", "2026-12-06"] as const;

const cardOf = (day: string) => `${CARDS}[data-day="${day}"]`;
const pickerOf = (day: string) => `${cardOf(day)} input[type=file][multiple]`;
const cellOf = (day: string) => `document.querySelector('${cardOf(day)} [data-slot=photo-status]')`;
const pileOf = (day: string) =>
  `document.querySelector('${cardOf(day)} [data-slot=memories-stack]')`;
const pictureOf = (day: string) =>
  `document.querySelector('${cardOf(day)} [data-slot=memories-stack] img[src^="blob:"]')`;

const openAlbum = async (width = 384, height = 778, reduceMotion = false): Promise<Tab> => {
  await lab.fresh();
  const tab = await lab.openWhen(
    "/album",
    width,
    height,
    `document.querySelectorAll('${CARDS}').length === 7`,
  );
  await tab.media({ reduceMotion });
  await atRest(tab, CARDS);
  return tab;
};

/** Where a card is in one frame: its column's edge, its top on the page, its height, and whether it has a pile. */
type Spot = readonly [day: string, left: number, top: number, height: number, pile: boolean];
interface Frame {
  readonly scroll: number;
  /** From the foot of the wall to the foot of the page. */
  readonly under: number;
  readonly cards: ReadonlyArray<Spot>;
}

/** Notes where every card and the page are, frame by frame, until `noted` takes the notes. */
const note = (tab: Tab) =>
  tab.evaluate(`(() => {
    const frames = [];
    let next;
    const look = () => {
      frames.push({
        scroll: scrollY,
        under: document.documentElement.scrollHeight - scrollY - document.querySelector("[data-slot=masonry-grid]").getBoundingClientRect().bottom,
        cards: [...document.querySelectorAll('${CARDS}')].map((card) => {
          const box = card.getBoundingClientRect();
          return [card.dataset.day, box.left, box.top + scrollY, box.height, card.querySelector("[data-slot=memories-stack]") !== null];
        }),
      });
      next = requestAnimationFrame(look);
    };
    look();
    window.nabomNoted = () => { cancelAnimationFrame(next); return frames; };
  })()`);
const noted = (tab: Tab) => tab.evaluate<ReadonlyArray<Frame>>("window.nabomNoted()");

const spotOf = (frame: Frame | undefined, day: string): Spot => {
  const spot = frame?.cards.find(([each]) => each === day);
  if (spot === undefined) throw new Error(`no card of ${day}`);
  return spot;
};
const scrolled = (tab: Tab) => tab.evaluate<number>("scrollY");
/** The pile, what is said of the photos and the words of a card, in the order Tab and a reader meet them. */
const met = (tab: Tab, day: string) =>
  tab.evaluate<ReadonlyArray<string>>(
    `[...document.querySelectorAll('${cardOf(day)} :is([data-slot=memories-stack], [data-slot=card-photo-status], [data-slot=card-room] + div > [data-slot=pressable])')].map((each) => each.dataset.slot)`,
  );

/** The card's top and foot in the window, and what it is seen between: the app bar's foot and the tab bar's top. */
const seen = (tab: Tab, day: string) =>
  tab.evaluate<{
    readonly top: number;
    readonly foot: number;
    readonly head: number;
    readonly tabs: number;
  }>(`(() => {
    const card = document.querySelector('${cardOf(day)}').getBoundingClientRect();
    return {
      top: card.top,
      foot: card.bottom,
      head: document.querySelector("main [data-slot=app-bar]").getBoundingClientRect().bottom,
      tabs: document.querySelector("nav:not([data-side-nav]):has(a[href^='/album'])").getBoundingClientRect().top,
    };
  })()`);

/** Scrolls until the card's `edge` is `by` px under the app bar's foot (`top`) or over the tab bar's top (`bottom`). */
const putCard = async (tab: Tab, day: string, edge: "top" | "foot", by: number): Promise<void> => {
  const at = await seen(tab, day);
  const from = edge === "top" ? at.top - at.head : at.foot - at.tabs;
  await tab.evaluate(`scrollTo(0, scrollY + ${from - by})`);
  await atRest(tab, CARDS);
};

describe("D150: photos picked on a card of words", () => {
  test("record.photo-status.49 record.photo-status.57: the card opens smoothly for the photo, its column alone gives way, and nothing moves as it goes up", async () => {
    const tab = await openAlbum();
    await tab.evaluate(HOLD_UPLOADS);
    await note(tab);
    await tab.evaluate(pickGood(pickerOf(FIRST)));
    await untilSays(tab, cellOf(FIRST), "1장 올리는 중");
    const open = await atRest(tab, CARDS);
    const frames = await noted(tab);
    const [before, after] = [frames[0], frames.at(-1)];

    const heights = frames.map((frame) => spotOf(frame, FIRST)[3]);
    const [from, to] = [heights[0] ?? 0, heights.at(-1) ?? 0];
    expect(to - from).toBeGreaterThan(150);
    expect(heights).toEqual(heights.toSorted((a, b) => a - b));
    // the room opens over frames from nothing: the space under the pile does not come before it
    expect(frames.map((frame) => spotOf(frame, FIRST)).find((spot) => spot[4])?.[3]).toBe(from);
    expect(heights.some((each) => each > from + 1 && each < to - 1)).toBe(true);

    // what is under the wall goes down with it: its foot is never cut
    expect([...new Set(frames.map((frame) => Math.round(frame.under)))]).toHaveLength(1);

    // no card goes over to another column; those of the other column stand, those under the card go down with it
    const [, edge, top] = spotOf(before, FIRST);
    for (const [day, left, was] of before?.cards ?? []) {
      const spots = frames.map((frame) => spotOf(frame, day));
      expect({ day, lefts: [...new Set(spots.map((spot) => spot[1]))] }).toEqual({
        day,
        lefts: [left],
      });
      if (left !== edge || was <= top)
        expect({ day, tops: [...new Set(spots.map((spot) => spot[2]))] }).toEqual({
          day,
          tops: [was],
        });
      // the wall is laid on rows of 4px
      else expect(Math.abs(spotOf(after, day)[2] - was - (to - from))).toBeLessThanOrEqual(4);
    }

    await untilTrue(tab, `getComputedStyle(${pictureOf(FIRST)}).opacity === "1"`);
    expect(
      await tab.evaluate<string>(`document.querySelector('${cardOf(FIRST)}').textContent`),
    ).toContain("비가 와서");
    await tab.evaluate("window.nabomSend()");
    await untilSays(tab, cellOf(FIRST), "1장 올렸어요");
    expect(await boxes(tab, CARDS)).toEqual(open);
    await untilTrue(tab, `${cellOf(FIRST)}.textContent === ""`);
    expect(await atRest(tab, CARDS)).toEqual(open);
  }, 60_000);

  test("record.photo-status.50: five make the room of one, once, and the two past the three are told when the cell is quiet", async () => {
    const tab = await openAlbum();
    const heightOf = (day: string) =>
      tab.evaluate<number>(
        `document.querySelector('${cardOf(day)}').getBoundingClientRect().height`,
      );
    const grown = async (day: string, count: number): Promise<number> => {
      const from = await heightOf(day);
      await tab.evaluate(pickGood(pickerOf(day), count));
      await untilSays(tab, cellOf(day), `${count}장 올렸어요`);
      await atRest(tab, CARDS);
      return (await heightOf(day)) - from;
    };
    const one = await grown(MIDDLE, 1);
    await note(tab);
    expect(await grown(FIRST, 5)).toBe(one);
    const heights = (await noted(tab)).map((frame) => spotOf(frame, FIRST)[3]);
    expect(heights).toEqual(heights.toSorted((a, b) => a - b));
    await untilTrue(tab, `${cellOf(FIRST)}.textContent === ""`);
    const pile = pileOf(FIRST);
    expect(await tab.evaluate<number>(`${pile}.querySelectorAll("img").length`)).toBe(3);
    await untilTrue(
      tab,
      `[...${pile}.querySelectorAll("span")].some((each) => each.textContent === "+2장" && getComputedStyle(each).opacity === "1")`,
    );
  }, 60_000);

  test("record.photo-status.51: a chooser left with nothing moves nothing", async () => {
    const tab = await openAlbum();
    await putCard(tab, MIDDLE, "top", -40);
    const [cards, scroll] = [await boxes(tab, CARDS), await scrolled(tab)];
    await tab.evaluate(
      `(() => { const input = document.querySelector('${pickerOf(MIDDLE)}'); input.dispatchEvent(new Event("cancel", { bubbles: true })); input.dispatchEvent(new Event("change", { bubbles: true })); })()`,
    );
    expect(await atRest(tab, CARDS)).toEqual(cards);
    expect(await scrolled(tab)).toBe(scroll);
    expect(await tab.evaluate(`${pileOf(MIDDLE)} === null`)).toBe(true);
    expect(await tab.evaluate(`${cellOf(MIDDLE)}.textContent`)).toBe("");
  }, 60_000);

  test("record.photo-status.52 record.photo-status.54: picked with no connection it is there, and the connection, a failed send and a refusal leave the cards as they stand", async () => {
    const tab = await openAlbum();
    await tab.evaluate(HOLD_UPLOADS);
    await tab.offline(true);
    expect(await met(tab, FIRST)).toEqual(["pressable", "card-photo-status"]);
    await tab.evaluate(pickGood(pickerOf(FIRST)));
    await untilSays(tab, cellOf(FIRST), "연결되면 1장 올려요");
    await untilTrue(tab, `${pictureOf(FIRST)} !== null`);
    const open = await atRest(tab, CARDS);
    const stays = async (words: string): Promise<void> => {
      await untilSays(tab, cellOf(FIRST), words);
      expect({ words, cards: await boxes(tab, CARDS) }).toEqual({ words, cards: open });
      expect(await tab.evaluate(`${pictureOf(FIRST)} !== null`)).toBe(true);
    };
    await tab.offline(false);
    await stays("1장 올리는 중");
    await tab.evaluate(serverDoes("offline"));
    await tab.evaluate("window.nabomSend()");
    await stays("다시 해보기");
    await tab.evaluate(serverDoes("reject"));
    await tab.evaluate(BACK_ONLINE);
    await stays("1장은 못 올렸어요");
    // in the page as they are seen: the pile, what is said of it, the words
    expect(await met(tab, FIRST)).toEqual(["memories-stack", "card-photo-status", "pressable"]);
    // pressed where it is seen: nothing of the card lies over it
    const [x, y] = await tab.evaluate<readonly [number, number]>(
      `(() => { const box = ${cellOf(FIRST)}.querySelector("button").getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; })()`,
    );
    await tab.click(x, y);
    await untilTrue(tab, "document.querySelector('[role=dialog]') !== null");
    expect(await boxes(tab, CARDS)).toEqual(open);
  }, 60_000);

  test("record.photo-status.54: picked with no connection, no card moves or changes its height as the connection comes back and the photo goes up", async () => {
    const tab = await openAlbum();
    await tab.offline(true);
    await tab.evaluate(pickGood(pickerOf(FIRST)));
    await untilSays(tab, cellOf(FIRST), "연결되면 1장 올려요");
    await untilTrue(tab, `${pictureOf(FIRST)} !== null`);
    const open = await atRest(tab, CARDS);
    await note(tab);
    await tab.offline(false);
    await untilSays(tab, cellOf(FIRST), "1장 올렸어요");
    await untilTrue(tab, `${cellOf(FIRST)}.textContent === ""`);
    expect(await atRest(tab, CARDS)).toEqual(open);
    const frames = await noted(tab);
    expect(new Set(frames.map((frame) => JSON.stringify(frame.cards))).size).toBe(1);
    expect(await tab.evaluate(`${pictureOf(FIRST)} !== null`)).toBe(true);
  }, 60_000);

  test("record.photo-status.53 record.photo-status.55: a file that cannot be read leaves an empty place, erased too, and the next one picked stands there at once", async () => {
    const tab = await openAlbum();
    await tab.evaluate(pickUnreadable(pickerOf(FIRST)));
    await untilSays(tab, cellOf(FIRST), "1장은 못 올렸어요");
    const open = await atRest(tab, CARDS);
    expect(await tab.evaluate(`${pileOf(FIRST)}.querySelector("img") === null`)).toBe(true);
    await tab.evaluate(`${cellOf(FIRST)}.querySelector("button").click()`);
    const press = (scope: string) =>
      `[...document.querySelectorAll('${scope} button')].find((each) => each.textContent === "지우기")`;
    await untilTrue(tab, `${press("[role=dialog]")} !== undefined`);
    await tab.evaluate(`${press("[role=dialog]")}.click()`);
    await untilTrue(tab, `${press("[role=alertdialog]")} !== undefined`);
    await tab.evaluate(`${press("[role=alertdialog]")}.click()`);
    await untilTrue(
      tab,
      `${cellOf(FIRST)}.textContent === "" && document.querySelector("[role=dialog], [role=alertdialog]") === null`,
    );
    expect(await atRest(tab, CARDS)).toEqual(open);
    expect(await tab.evaluate(`${pileOf(FIRST)} !== null`)).toBe(true);

    await tab.evaluate(HOLD_UPLOADS);
    await tab.evaluate(pickGood(pickerOf(FIRST)));
    await untilSays(tab, cellOf(FIRST), "1장 올리는 중");
    await untilTrue(tab, `${pictureOf(FIRST)} !== null`);
    expect(await atRest(tab, CARDS)).toEqual(open);
  }, 60_000);

  test("D150: a photo the device has no room to keep says so as ever, and the room it was given stays", async () => {
    const tab = await openAlbum();
    await tab.evaluate(`(() => {
      for (const way of ["add", "put"]) {
        const real = IDBObjectStore.prototype[way];
        IDBObjectStore.prototype[way] = function (...asked) {
          if (this.name === "photoSlots" || this.name === "photoIntake")
            throw new DOMException("the storage is full", "QuotaExceededError");
          return real.apply(this, asked);
        };
      }
    })()`);
    await note(tab);
    await tab.evaluate(pickGood(pickerOf(FIRST)));
    await untilSays(tab, cellOf(FIRST), "다시 해보기");
    await atRest(tab, CARDS);
    const heights = (await noted(tab)).map((frame) => spotOf(frame, FIRST)[3]);
    expect((heights.at(-1) ?? 0) - (heights[0] ?? 0)).toBeGreaterThan(150);
    expect(heights).toEqual(heights.toSorted((a, b) => a - b));
  }, 60_000);

  test("record.photo-status.56: a card that is hidden is scrolled to as far as shows it whole, and one in sight is not", async () => {
    const tab = await openAlbum();
    const pick = async (day: string): Promise<number> => {
      const from = await scrolled(tab);
      await tab.evaluate(pickGood(pickerOf(day)));
      await untilSays(tab, cellOf(day), "1장 올렸어요");
      await atRest(tab, CARDS);
      return (await scrolled(tab)) - from;
    };
    // in sight when it has grown
    expect(await pick(FIRST)).toBe(0);
    // its foot goes behind the tab bar as it grows
    await putCard(tab, LOWER, "foot", -20);
    expect(await pick(LOWER)).toBeGreaterThan(0);
    const low = await seen(tab, LOWER);
    expect(Math.abs(low.foot - low.tabs)).toBeLessThanOrEqual(1);
    // its top is behind the app bar
    await putCard(tab, MIDDLE, "top", -40);
    expect(Math.abs((await pick(MIDDLE)) + 40)).toBeLessThanOrEqual(1);
    const high = await seen(tab, MIDDLE);
    expect(Math.abs(high.top - high.head)).toBeLessThanOrEqual(1);
    // the browser puts the scroll right again for what the person did not do
    expect(await tab.evaluate("getComputedStyle(document.documentElement).overflowAnchor")).toBe(
      "auto",
    );
  }, 60_000);

  /* each is the first thing of its column's day that is seen: what the browser would hold on to is on the card */
  test.each([
    ["left", FIRST],
    ["right", LOWER],
  ])(
    "record.photo-status.56: a card of words in the %s column, half behind the app bar, comes under it from where the page was",
    async (_, day) => {
      // low enough that the page can be scrolled to halve the lower card
      const tab = await openAlbum(384, 540);
      const { top, foot } = await seen(tab, day);
      await putCard(tab, day, "top", -Math.round((foot - top) / 2));
      const from = await scrolled(tab);
      // read before a frame of the slide: the pick itself has moved nothing
      expect(await tab.evaluate(`${pickGood(pickerOf(day))}.then(() => scrollY)`)).toBe(from);
      await untilSays(tab, cellOf(day), "1장 올렸어요");
      await atRest(tab, CARDS);
      const at = await seen(tab, day);
      expect(Math.abs(at.top - at.head)).toBeLessThanOrEqual(1);
    },
    60_000,
  );

  test("record.photo-status.56: the page goes one way as the room opens: the browser does not hold on to what the pile pushes down", async () => {
    const tab = await openAlbum();
    await putCard(tab, FIRST, "top", -150);
    await note(tab);
    /* the page is kept busy from the pick, as a slow phone's is: the room has grown much by the next frame, and what the
       browser would put right for that is there to be seen */
    await tab.evaluate(
      `${pickGood(pickerOf(FIRST))}.then(() => { const end = performance.now() + 150; while (performance.now() < end); })`,
    );
    await untilSays(tab, cellOf(FIRST), "1장 올렸어요");
    await atRest(tab, CARDS);
    const scrolls = (await noted(tab)).map((frame) => frame.scroll);
    expect(scrolls).toEqual(scrolls.toSorted((a, b) => b - a));
    expect(Math.abs((scrolls.at(-1) ?? 0) - (scrolls[0] ?? 0) + 150)).toBeLessThanOrEqual(1);
  }, 60_000);

  test("record.photo-status.56: a page the person takes as the room opens stays where they have it", async () => {
    const tab = await openAlbum();
    await putCard(tab, MIDDLE, "top", -40);
    const from = await scrolled(tab);
    /* at once, before a frame of the slide: a hand that is heard leaves the page where it was */
    await tab.evaluate(
      `${pickGood(pickerOf(MIDDLE))}.then(() => window.dispatchEvent(new WheelEvent("wheel")))`,
    );
    await untilSays(tab, cellOf(MIDDLE), "1장 올렸어요");
    await atRest(tab, CARDS);
    expect(Math.abs((await scrolled(tab)) - from)).toBeLessThanOrEqual(1);
    expect(await tab.evaluate("getComputedStyle(document.documentElement).overflowAnchor")).toBe(
      "auto",
    );
  }, 60_000);

  test("record.photo-status.56: a card taller than what is seen has its top under the app bar", async () => {
    const tab = await openAlbum(384, 420);
    await putCard(tab, FIRST, "top", 30);
    await tab.evaluate(pickGood(pickerOf(FIRST)));
    await untilSays(tab, cellOf(FIRST), "1장 올렸어요");
    await atRest(tab, CARDS);
    const { top, foot, head, tabs } = await seen(tab, FIRST);
    expect(foot - top).toBeGreaterThan(tabs - head);
    expect(Math.abs(top - head)).toBeLessThanOrEqual(1);
  }, 60_000);

  test.each([
    ["is refused by the server", pickGood, serverDoes("reject")],
    ["cannot be read", (picker: string) => pickUnreadable(picker), "undefined"],
  ])(
    "record.photo-status.60: a photo that %s moves neither the page nor a card again",
    async (_, pick, first) => {
      const tab = await openAlbum();
      await tab.evaluate(HOLD_UPLOADS);
      await tab.evaluate(first);
      await putCard(tab, MIDDLE, "foot", -20);
      const from = await scrolled(tab);
      await tab.evaluate(pick(pickerOf(MIDDLE)));
      await untilTrue(tab, `${pileOf(MIDDLE)} !== null`);
      const open = await atRest(tab, CARDS);
      const scroll = await scrolled(tab);
      expect(scroll).toBeGreaterThan(from);
      await note(tab);
      await tab.evaluate("window.nabomSend()");
      await untilSays(tab, cellOf(MIDDLE), "1장은 못 올렸어요");
      expect(await atRest(tab, CARDS)).toEqual(open);
      const frames = await noted(tab);
      expect([...new Set(frames.map((frame) => frame.scroll))]).toEqual([scroll]);
      expect(new Set(frames.map((frame) => JSON.stringify(frame.cards))).size).toBe(1);
    },
    60_000,
  );

  test("D150: a photo picked raises no error of the page", async () => {
    const tab = await openAlbum();
    await tab.evaluate(
      `(() => { window.nabomErrors = []; addEventListener("error", (event) => window.nabomErrors.push(event.message)); })()`,
    );
    await tab.evaluate(pickGood(pickerOf(FIRST)));
    await untilSays(tab, cellOf(FIRST), "1장 올렸어요");
    await atRest(tab, CARDS);
    expect(await tab.evaluate("window.nabomErrors")).toEqual([]);
  }, 60_000);

  test("record.photo-status.57: the wall is laid anew when it has another number of columns", async () => {
    const tab = await openAlbum();
    const columns = () =>
      tab.evaluate<number>(
        `new Set([...document.querySelectorAll('${CARDS}')].map((card) => card.getBoundingClientRect().left)).size`,
      );
    await tab.evaluate(pickGood(pickerOf(FIRST)));
    await untilSays(tab, cellOf(FIRST), "1장 올렸어요");
    expect(await columns()).toBe(2);
    // the album's own column is never as wide as three take: the wall is given the room
    const wide = (width: string) =>
      tab.evaluate(
        `document.querySelector("[data-slot=masonry-grid]").parentElement.style.width = "${width}"`,
      );
    await wide("700px");
    await atRest(tab, CARDS);
    expect(await columns()).toBe(3);
    await wide("");
    await atRest(tab, CARDS);
    expect(await columns()).toBe(2);
  }, 60_000);

  test("record.photo-status.58: with reduced motion the room is there whole in its first frame, the cards under it have moved, and the photo alone fades in", async () => {
    const tab = await openAlbum(384, 778, true);
    /* what each frame showed, read once it was painted: a message posted in the frame is heard after it */
    await tab.evaluate(`(() => {
      const { promise: first, resolve: started } = Promise.withResolvers();
      const card = document.querySelector('${cardOf(FIRST)}');
      const box = card.getBoundingClientRect();
      const under = [...document.querySelectorAll('${CARDS}')].filter((each) => {
        const at = each.getBoundingClientRect();
        return at.left === box.left && at.top > box.top;
      });
      const shown = (element) => {
        let opacity = 1;
        for (let at = element; at !== null; at = at.parentElement) opacity *= Number(getComputedStyle(at).opacity);
        return opacity;
      };
      const frames = [];
      const painted = new MessageChannel();
      let next;
      painted.port1.onmessage = () => {
        const picture = ${pictureOf(FIRST)};
        frames.push({
          pile: ${pileOf(FIRST)} !== null,
          height: card.getBoundingClientRect().height,
          under: under.map((each) => each.getBoundingClientRect().top + scrollY),
          photo: picture === null ? null : shown(picture),
          others: [card.querySelector("[data-slot=card-room] + div > [data-slot=pressable]"), ...under].map(shown),
        });
        started();
      };
      const look = () => { painted.port2.postMessage(null); next = requestAnimationFrame(look); };
      next = requestAnimationFrame(look);
      window.nabomPainted = frames;
      window.nabomUnpaint = () => cancelAnimationFrame(next);
      return first;
    })()`);
    await tab.evaluate(pickGood(pickerOf(FIRST)));
    await untilSays(tab, cellOf(FIRST), "1장 올렸어요");
    await untilTrue(tab, "window.nabomPainted.at(-1).photo === 1");
    const frames = await tab.evaluate<
      ReadonlyArray<{
        readonly pile: boolean;
        readonly height: number;
        readonly under: ReadonlyArray<number>;
        readonly photo: number | null;
        readonly others: ReadonlyArray<number>;
      }>
    >("(window.nabomUnpaint(), window.nabomPainted)");
    const [before, after] = [frames[0], frames.at(-1)];
    if (before === undefined || after === undefined) throw new Error("no frame was painted");

    expect(after.height - before.height).toBeGreaterThan(150);
    expect(before.under.length).toBeGreaterThan(0);
    expect(after.under.every((top, at) => top > (before.under[at] ?? top))).toBe(true);
    // painted at once: no frame has the room without the cards under it moved, or a step between
    expect([...new Set(frames.map((each) => JSON.stringify([each.height, each.under])))]).toEqual([
      JSON.stringify([before.height, before.under]),
      JSON.stringify([after.height, after.under]),
    ]);
    expect(frames.find((each) => each.pile)?.height).toBe(after.height);
    const photo = frames.flatMap((each) => (each.photo === null ? [] : [each.photo]));
    expect(photo).toEqual(photo.toSorted((a, b) => a - b));
    expect(photo.some((each) => each > 0 && each < 1)).toBe(true);
    // the words and the cards under do not fade
    expect([...new Set(frames.flatMap((each) => each.others))]).toEqual([1]);
  }, 60_000);

  test("record.photo-status.59: a photo picked at the head line or in another window for a card of words moves no card, and the next visit has it", async () => {
    const tab = await openAlbum();
    await tab.evaluate(
      `document.querySelector("[data-slot=album-photo-add] [aria-haspopup=dialog]").click()`,
    );
    const dayOfSheet = `document.querySelector('[role=dialog] button[data-date="${FIRST}"]')`;
    await untilTrue(tab, `${dayOfSheet} !== null`);
    await tab.evaluate(`${dayOfSheet}.click()`);
    await untilTrue(tab, "document.querySelector('[role=dialog]') === null");
    const open = await atRest(tab, CARDS);
    await tab.evaluate(HOLD_UPLOADS);
    await note(tab);

    await tab.evaluate(pickGood("[data-slot=album-photo-add] input[type=file][multiple]"));
    await untilSays(tab, cellOf(FIRST), "1장 올리는 중");

    const line = "[data-slot=day-photo-line] input[type=file][multiple]";
    const other = await lab.openWhen(
      `/day/${MIDDLE}`,
      384,
      778,
      `document.querySelector("${line}") !== null`,
    );
    await other.evaluate(HOLD_UPLOADS);
    await other.evaluate(pickGood(line));
    await untilSays(tab, cellOf(MIDDLE), "1장 올리는 중");

    await tab.evaluate("window.nabomSend()");
    await other.evaluate("window.nabomSend()");
    for (const day of [FIRST, MIDDLE]) await untilTrue(tab, `${cellOf(day)}.textContent === ""`);
    expect(await atRest(tab, CARDS)).toEqual(open);
    const frames = await noted(tab);
    expect(new Set(frames.map((frame) => JSON.stringify(frame.cards))).size).toBe(1);

    await other.close();
    await tab.reload();
    for (const day of [FIRST, MIDDLE])
      await untilTrue(
        tab,
        `document.querySelector('${cardOf(day)} [data-slot=memories-stack] img') !== null`,
      );
  }, 60_000);
});
