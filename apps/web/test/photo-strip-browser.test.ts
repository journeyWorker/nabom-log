/**
 * The status cell of a day's photos in a real Chrome over the mock server: whatever it says, what stands under the
 * photos stays where it is (D40), on the day's screen and in the look back, at the base text and at 150%, with no word
 * cut; the album's cards and the lines of `반영하지 못한 기록` keep their heights and places in every state. And a small
 * picture fades in without moving its tile.
 */
import { afterAll, beforeAll, describe, expect, onTestFinished, test } from "vite-plus/test";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { storeNameOf } from "~/shared/outbox/db.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import type { Tab } from "./support/browser.ts";
import { clockShim } from "./support/test-clock.ts";

let lab: DayLab;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab.quit();
});

const DIARY_PICKER = "section:has(textarea) input[type=file][multiple]";
const DAY_PICKER = "[data-slot=day-photo-line] input[type=file][multiple]";
/** The mock's person (`mocks/data/journal.ts`): the reducer of their photos and their store on the device. */
const OWNER = "usr_seed001";
const REDUCER = `nabom-photos:${OWNER}`;
const STORE = storeNameOf(OWNER);
/** A base text of 24px, 150%, chosen before the app draws: the script runs before the document has its root. */
const LARGE =
  "new MutationObserver((_, watch) => { if (document.documentElement === null) return; document.documentElement.style.fontSize = '24px'; watch.disconnect(); }).observe(document, { childList: true });";

const baseText = (tab: Tab) =>
  tab.evaluate<string>("getComputedStyle(document.documentElement).fontSize");

/** What a file chooser gets when a person picks a file the browser cannot open (bytes that are no picture). */
const pickUnreadable = (selector: string) =>
  `(() => { const input = document.querySelector(${JSON.stringify(selector)}); const picked = new DataTransfer(); picked.items.add(new File([new Uint8Array(3000).map((_, at) => at % 251)], "a.heic", { type: "image/heic" })); input.files = picked.files; input.dispatchEvent(new Event("change", { bubbles: true })); })()`;

/** A file chooser's answer with one good picture. */
const pickGood = (selector: string) => `(async () => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#469855";
  ctx.fillRect(0, 0, 192, 192);
  const bytes = await (await fetch(canvas.toDataURL("image/jpeg"))).blob();
  const picked = new DataTransfer();
  picked.items.add(new File([bytes], "photo.jpg", { type: "image/jpeg" }));
  const input = document.querySelector(${JSON.stringify(selector)});
  input.files = picked.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
})()`;

/** Holds the reducer of the person's photos, as a long pick in another window does, until `release`. */
const HOLD = `(() => { const { promise: held, resolve } = Promise.withResolvers(); navigator.locks.request(${JSON.stringify(REDUCER)}, () => { resolve(); const { promise: done, resolve: letGo } = Promise.withResolvers(); window.nabomReducerDone = letGo; return done; }); return held; })()`;
const RELEASE = "window.nabomReducerDone()";

const diaryStep = async (tab: Tab): Promise<void> => {
  await tab.evaluate(
    `(() => { const press = document.querySelector("[data-slot=day-card] button[aria-label*='일기']") ?? document.querySelector("[data-slot=day-card] button[aria-label*='사진']"); press.click(); })()`,
  );
  await untilTrue(tab, "document.querySelector('section textarea') !== null");
  // the step has come to rest: the diary stands for ten frames
  await tab.evaluate(`(async () => {
    let last;
    for (let same = 0; same < 10; ) {
      await new Promise(requestAnimationFrame);
      const now = JSON.stringify(document.querySelector('section textarea').getBoundingClientRect());
      same = now === last ? same + 1 : 0;
      last = now;
    }
  })()`);
};

interface Place {
  /** Where what stands under the photos begins. */
  readonly under: number;
  /** How tall the cell's place is. */
  readonly cell: number;
  /** No word of the cell is cut or leaves it sideways. */
  readonly whole: boolean;
}

/** Where things stand once the cell says `words` and its fade is over. */
const whenSaid = async (tab: Tab, scope: string, below: string, words: string): Promise<Place> => {
  const cell = `document.querySelector('${scope} [data-slot=photo-status]')`;
  await untilTrue(
    tab,
    `${cell}.textContent.includes(${JSON.stringify(words)}) && ${cell}.querySelectorAll('[data-fade-leaving]').length === 0`,
  );
  return tab.evaluate<Place>(`(() => {
    const cell = ${cell};
    const box = cell.getBoundingClientRect();
    // the faces of the cell's own fade: the look back's step is a fade around the whole cell
    const drawn = [...cell.querySelectorAll(':scope [data-fade-active] *')];
    return {
      under: document.querySelector('${below}').getBoundingClientRect().top,
      cell: box.height,
      whole: drawn.every((each) => {
        const at = each.getBoundingClientRect();
        return at.width === 0 || (at.left >= box.left - 0.5 && at.right <= box.right + 0.5 && each.scrollWidth <= Math.max(each.clientWidth, at.width) + 1);
      }),
    };
  })()`);
};

/**
 * The states one after another on one screen: every one of them leaves what is under the photos (`below`) where it was,
 * and the last, which comes of no pick, leaves `still` where it was too.
 */
const walk = async (
  tab: Tab,
  scope: string,
  below: string,
  still: string,
  picker: string,
): Promise<void> => {
  const before = await whenSaid(tab, scope, below, "");
  const stays = async (words: string): Promise<void> => {
    const now = await whenSaid(tab, scope, below, words);
    expect({ words, ...now }).toEqual({ words, under: before.under, cell: 44, whole: true });
  };

  await tab.evaluate(HOLD);
  await tab.evaluate(pickGood(picker));
  await stays("줄이는 중");
  await tab.evaluate(RELEASE);
  await stays("1장 올렸어요");

  await tab.offline(true);
  await tab.evaluate(pickGood(picker));
  await stays("연결되면 1장 올려요");
  await tab.offline(false);
  await stays("올렸어요");

  await tab.evaluate(pickUnreadable(picker));
  await stays("못 올렸어요");

  await tab.evaluate(
    `window.nabomWorker = window.Worker; window.Worker = class { constructor() { throw new Error("no worker"); } };`,
  );
  await tab.evaluate(pickGood(picker));
  await stays("다시 해보기");

  const top = `document.querySelector('${still}').getBoundingClientRect().top`;
  const at = await tab.evaluate<number>(top);
  await tab.evaluate("window.Worker = window.nabomWorker");
  await tab.evaluate(
    `[...document.querySelectorAll('${scope} [data-slot=photo-status] button')].find((each) => each.textContent.includes("다시 해보기")).click()`,
  );
  await stays("올렸어요");
  expect(await tab.evaluate<number>(top)).toBe(at);
};

/** Resolves once the person's store on the device has a row in `table`: asked again at each frame. */
const untilStored = (table: string) => `(async () => {
  const count = () => {
    const { promise, resolve, reject } = Promise.withResolvers();
    const open = indexedDB.open(${JSON.stringify(STORE)});
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const rows = db.transaction(${JSON.stringify(table)}).objectStore(${JSON.stringify(table)}).count();
      rows.onsuccess = () => { db.close(); resolve(rows.result); };
      rows.onerror = () => { db.close(); reject(rows.error); };
    };
    return promise;
  };
  const end = Date.now() + 10000;
  while ((await count()) === 0) {
    if (Date.now() > end) throw new Error("no row in ${table}");
    await new Promise(requestAnimationFrame);
  }
})()`;

/** Holds the files being sent until `nabomSend()`: a photo stays `올리는 중` meanwhile. */
const HOLD_UPLOADS = `(() => { const send = XMLHttpRequest.prototype.send; const { promise, resolve } = Promise.withResolvers(); XMLHttpRequest.prototype.send = function (body) { promise.then(() => send.call(this, body)); }; window.nabomSend = () => { XMLHttpRequest.prototype.send = send; resolve(); }; })()`;
/** What the mock server does from here on (`mocks/scenario.ts`). */
const serverDoes = (scenario: "default" | "offline" | "reject") =>
  `localStorage.setItem("nabom.mock.scenario", "${scenario}")`;
const BACK_ONLINE = 'window.dispatchEvent(new Event("online"))';
const goTo = (path: string) => `history.pushState(null, "", "${path}")`;

const CARDS = "[data-slot=moment-card]";
const CARD = `${CARDS}:has([data-slot=memories-stack])`;
const CARD_PICKER = `${CARD} input[type=file][multiple]`;
const LINES = "[data-line]";

/** Where each of `selector` begins on the page, and how tall it is. */
const boxes = (tab: Tab, selector: string) =>
  tab.evaluate<ReadonlyArray<readonly [number, number]>>(
    `[...document.querySelectorAll(${JSON.stringify(selector)})].map((each) => { const box = each.getBoundingClientRect(); return [box.top + scrollY, box.height]; })`,
  );

/** Where each of `selector` stands once none of them has moved for ten frames. */
const atRest = async (tab: Tab, selector: string) => {
  await tab.evaluate(`(async () => {
    let last;
    for (let same = 0; same < 10; ) {
      await new Promise(requestAnimationFrame);
      const now = JSON.stringify([...document.querySelectorAll(${JSON.stringify(selector)})].map((each) => each.getBoundingClientRect()));
      same = now === last ? same + 1 : 0;
      last = now;
    }
  })()`);
  return boxes(tab, selector);
};

/** Resolves once what `found` (a JavaScript expression) holds says `words` and its fades are over. */
const untilSays = (tab: Tab, found: string, words: string) =>
  untilTrue(
    tab,
    `${found}.textContent.includes(${JSON.stringify(words)}) && ${found}.querySelectorAll('[data-fade-leaving]').length === 0`,
  );

/**
 * The states of one day's photos on its card of the album, then on the lines of `반영하지 못한 기록`: no card and no line
 * changes its height or its place.
 */
const walkAlbum = async (tab: Tab, large: boolean): Promise<void> => {
  const cell = `document.querySelector('${CARD} [data-slot=photo-status]')`;
  // the list's screen is read before the connection goes
  await tab.evaluate(goTo("/rejected"));
  await untilTrue(tab, "document.querySelector('[data-slot=moment-card]') === null");
  await tab.evaluate("history.back()");
  await untilTrue(tab, `${cell} !== null`);
  const cards = await atRest(tab, CARDS);
  const cardStays = async (words: string): Promise<void> => {
    await untilSays(tab, cell, words);
    expect({ words, cards: await boxes(tab, CARDS) }).toEqual({ words, cards });
  };

  await tab.offline(true);
  await tab.evaluate(pickGood(CARD_PICKER));
  await cardStays("연결되면 1장 올려요");
  await tab.evaluate(HOLD_UPLOADS);
  await tab.offline(false);
  await cardStays("1장 올리는 중");
  await tab.evaluate("window.nabomSend()");
  await cardStays("1장 올렸어요");
  await tab.evaluate(serverDoes("offline"));
  await tab.evaluate(pickGood(CARD_PICKER));
  await cardStays("1장 ›");
  await tab.evaluate(serverDoes("reject"));
  await tab.evaluate(BACK_ONLINE);
  await tab.evaluate(untilStored("rejected"));
  await cardStays(large ? "1장 ›" : "1장은 못 올렸어요");

  // a second photo waits beside the refused one, and both have their lines
  await tab.evaluate(serverDoes("default"));
  await tab.offline(true);
  await tab.evaluate(pickGood(CARD_PICKER));
  await untilSays(tab, cell, "연결되면 1장 올려요");
  await tab.evaluate(goTo("/rejected"));
  await untilTrue(tab, `document.querySelectorAll('${LINES}').length === 2`);
  const waiting = `document.querySelector('${LINES}')`;
  await untilSays(tab, waiting, "연결되면 올려요");
  const lines = await atRest(tab, LINES);
  if (!large) expect(lines.map(([, height]) => height)).toEqual([90, 90]);
  const lineStays = async (words: string): Promise<void> => {
    await untilSays(tab, waiting, words);
    expect({ words, lines: await boxes(tab, LINES) }).toEqual({ words, lines });
  };
  await tab.evaluate(HOLD_UPLOADS);
  await tab.offline(false);
  await lineStays("올리는 중");
  await tab.evaluate(serverDoes("offline"));
  await tab.evaluate("window.nabomSend()");
  await lineStays("못 올렸어요");
  await tab.evaluate(serverDoes("default"));
  await tab.evaluate(BACK_ONLINE);
  // `못 올렸어요` holds `올렸어요`: the line that went up takes no press
  await untilTrue(tab, `${waiting}.querySelector('[data-press]') === null`);
  await lineStays("올렸어요");
};

describe("record.photo-status.04 record.photo-status.05: what the cell says moves nothing and is never cut", () => {
  for (const [width, text, before] of [
    [384, "16px", undefined],
    [360, "24px", LARGE],
  ] as const) {
    test(`record.photo-status.04 record.photo-status.05: the day's rows stand still at ${width}px with ${text} text`, async () => {
      await lab.fresh();
      const tab = await lab.openWhen(
        `/day/${addDays(todayOf(), -1)}`,
        width,
        778,
        `document.querySelector(${JSON.stringify(DAY_PICKER)}) !== null && document.querySelector("[data-slot=day-list]") !== null`,
        before,
      );
      expect(await baseText(tab)).toBe(text);
      const list = "[data-slot=day-list]";
      await walk(tab, "[data-slot=day-photo-line]", list, list, DAY_PICKER);
    }, 120_000);

    test(`record.photo-status.04 record.photo-status.05: the look back's diary stands still at ${width}px with ${text} text`, async () => {
      await lab.fresh();
      const tab = await lab.openWhen(
        `/day/${addDays(todayOf(), -1)}/review`,
        width,
        778,
        "document.querySelector('[data-slot=day-card]') !== null",
        before,
      );
      expect(await baseText(tab)).toBe(text);
      await diaryStep(tab);
      // the photos the walk picks take rows of the grid, and the diary under it moves by that pick: the grid's top is
      // under the title row alone
      const section = "section:has(textarea)";
      await walk(tab, section, `${section} ul`, "textarea", DIARY_PICKER);
    }, 120_000);

    test(`record.photo-status.22 record.photo-status.30: the album's cards and the record lines stand still at ${width}px with ${text} text`, async () => {
      await lab.fresh();
      // the seeded month has its cards from a few days in
      const clock = clockShim(Date.parse("2026-12-06T12:00:00+09:00") - Date.now());
      const tab = await lab.openWhen(
        "/album",
        width,
        778,
        `document.querySelector(${JSON.stringify(CARD_PICKER)}) !== null`,
        `${clock};${before ?? ""}`,
      );
      expect(await baseText(tab)).toBe(text);
      await walkAlbum(tab, before !== undefined);
    }, 120_000);
  }
});

test("D150: the album entered while a photo goes up has the day's card on its first frame, and no card moves or grows as it goes up", async () => {
  await lab.fresh();
  const clock = clockShim(Date.parse("2026-12-06T12:00:00+09:00") - Date.now());
  // the mock keeps a mood alone on this day: it has no card until a photo is on it
  const day = "2026-12-03";
  const tab = await lab.openWhen(
    `/day/${day}`,
    384,
    778,
    `document.querySelector(${JSON.stringify(DAY_PICKER)}) !== null`,
    clock,
  );
  await tab.evaluate(HOLD_UPLOADS);
  await tab.evaluate(pickGood(DAY_PICKER));
  await untilSays(
    tab,
    "document.querySelector('[data-slot=day-photo-line] [data-slot=photo-status]')",
    "1장 올리는 중",
  );
  const card = `[data-slot=moment-card][data-day="${day}"]`;
  // whether the day's card and its pile are there the moment any card is
  await tab.evaluate(
    `window.nabomFirstCards = new Promise((resolve) => { const seen = new MutationObserver(() => { if (document.querySelector("[data-slot=moment-card]") === null) return; seen.disconnect(); resolve(document.querySelector('${card} [data-slot=memories-stack]') !== null); }); seen.observe(document.body, { childList: true, subtree: true }); }); ${goTo("/album")}`,
  );
  expect(await tab.evaluate<boolean>("window.nabomFirstCards")).toBe(true);
  const cell = `document.querySelector('${card} [data-slot=photo-status]')`;
  await untilSays(tab, cell, "1장 올리는 중");
  await untilTrue(tab, `document.querySelector('${card} img[src^="blob:"]') !== null`);
  const cards = await atRest(tab, CARDS);
  await tab.evaluate("window.nabomSend()");
  await untilSays(tab, cell, "1장 올렸어요");
  expect(await boxes(tab, CARDS)).toEqual(cards);
  await untilTrue(tab, `${cell}.textContent === ""`);
  expect(await atRest(tab, CARDS)).toEqual(cards);
}, 60_000);

test("app.photo.03: a photo picked while another window makes photos smaller tells its failure where it was picked", async () => {
  await lab.fresh();
  const other = await lab.openWhen(
    `/day/${addDays(todayOf(), -1)}`,
    393,
    740,
    `document.querySelector(${JSON.stringify(DAY_PICKER)}) !== null`,
  );
  // the other window of the same person holds the reducer until it lets go below
  await other.evaluate(HOLD);
  // a failing step lets go too, or the tests after this one would wait behind it
  onTestFinished(async () => {
    await other.evaluate(RELEASE);
  });
  const tab = await lab.openWhen(
    `/day/${addDays(todayOf(), -1)}`,
    393,
    740,
    `document.querySelector(${JSON.stringify(DAY_PICKER)}) !== null`,
  );
  await tab.evaluate(pickUnreadable(DAY_PICKER));
  // the photo is kept before it is made small: it waits for the reducer behind this window's look for photos an earlier window left
  await tab.evaluate(untilStored("photoIntake"));
  const waiting = await tab.evaluate<string[]>(
    "navigator.locks.query().then((locks) => locks.pending.map((lock) => lock.name))",
  );
  expect(waiting).toContain(REDUCER);
  await other.evaluate(RELEASE);
  await whenSaid(tab, "[data-slot=day-photo-line]", "[data-slot=day-list]", "못 올렸어요");
}, 60_000);

test("app.motion: a decoded thumbnail fades in without moving its photo tile", async () => {
  await lab.fresh();
  const tab = await lab.openWhen(
    `/day/${addDays(todayOf(), -1)}/review`,
    412,
    731,
    "document.querySelector('[data-slot=day-card]') !== null",
  );
  await diaryStep(tab);
  const read = await tab.evaluate<{
    readonly before: ReadonlyArray<number>;
    readonly after: ReadonlyArray<number>;
    readonly middle: number;
  } | null>(`(async () => {
    const result = Promise.withResolvers();
    const size = (image) => {
      const { x, y, width, height } = image.getBoundingClientRect();
      return [x, y, width, height];
    };
    const listener = (event) => {
      const target = event.target;
      if (!(target instanceof HTMLImageElement) || !target.classList.contains("photo-decode")) return;
      const animation = target.getAnimations().find((item) => item.transitionProperty === "opacity");
      if (!animation) return;
      document.removeEventListener("transitionstart", listener);
      const before = size(target);
      animation.pause();
      animation.currentTime = Number(animation.effect.getTiming().duration) / 2;
      const middle = Number(getComputedStyle(target).opacity);
      animation.finish();
      result.resolve({ before, after: size(target), middle });
    };
    document.addEventListener("transitionstart", listener);
    await ${pickGood(DIARY_PICKER)};
    // Fail when Chrome never emits a transition, rather than delaying a successful run.
    const timeout = setTimeout(() => result.resolve(null), 6000);
    try { return await result.promise; } finally {
      clearTimeout(timeout);
      document.removeEventListener("transitionstart", listener);
    }
  })()`);
  expect(read).not.toBeNull();
  expect(read?.middle).toBeGreaterThan(0);
  expect(read?.middle).toBeLessThan(1);
  expect(read?.before).toEqual(read?.after);
}, 60_000);
