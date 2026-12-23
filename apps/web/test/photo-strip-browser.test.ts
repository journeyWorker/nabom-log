/**
 * The status cell of a day's photos in a real Chrome over the mock server: whatever it says, what stands under the
 * photos stays where it is (D40), on the day's screen and in the look back, at the base text and at 150%, with no word
 * cut. And a small picture fades in without moving its tile.
 */
import { afterAll, beforeAll, describe, expect, onTestFinished, test } from "vite-plus/test";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { storeNameOf } from "~/shared/outbox/db.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import type { Tab } from "./support/browser.ts";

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
/** A base text of 24px, 150%, chosen before the app draws. */
const LARGE = "document.documentElement.style.fontSize = '24px';";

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
  await untilTrue(tab, "document.querySelector('textarea') !== null");
  // the step has come to rest: the diary stands for ten frames
  await tab.evaluate(`(async () => {
    let last;
    for (let same = 0; same < 10; ) {
      await new Promise(requestAnimationFrame);
      const now = JSON.stringify(document.querySelector('textarea').getBoundingClientRect());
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
      await diaryStep(tab);
      // the photos the walk picks take rows of the grid, and the diary under it moves by that pick: the grid's top is
      // under the title row alone
      const section = "section:has(textarea)";
      await walk(tab, section, `${section} ul`, "textarea", DIARY_PICKER);
    }, 120_000);
  }
});

/** Resolves once a picked photo is kept on the device, before it is made smaller: asked again at each frame. */
const untilKept = `(async () => {
  const kept = () => {
    const { promise, resolve, reject } = Promise.withResolvers();
    const open = indexedDB.open(${JSON.stringify(STORE)});
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const count = db.transaction("photoIntake").objectStore("photoIntake").count();
      count.onsuccess = () => { db.close(); resolve(count.result); };
      count.onerror = () => { db.close(); reject(count.error); };
    };
    return promise;
  };
  const end = Date.now() + 10000;
  while ((await kept()) === 0) {
    if (Date.now() > end) throw new Error("the picked photo was not kept");
    await new Promise(requestAnimationFrame);
  }
})()`;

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
  // the photo waits for the reducer behind this window's look for photos an earlier window left
  await tab.evaluate(untilKept);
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
