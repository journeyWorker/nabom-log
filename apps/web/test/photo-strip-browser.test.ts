/**
 * A camera file that cannot be read gets a persistent strip that fades in and out without moving the diary (D40, D137).
 * It offers `닫기`, not a retry that would produce the same result.
 */
import { afterAll, beforeAll, expect, onTestFinished, test } from "vite-plus/test";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { storeNameOf } from "~/shared/outbox/db.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import type { Tab } from "./support/browser.ts";

let lab: DayLab;
let unreadableDiary: Tab;
beforeAll(async () => {
  lab = await openDayLab();
  unreadableDiary = await lab.openWhen(
    `/day/${addDays(todayOf(), -1)}/review`,
    412,
    731,
    "document.querySelector('[data-slot=day-card]') !== null",
  );
  await diaryStep(unreadableDiary);
}, 120_000);
afterAll(async () => {
  await lab.quit();
});

const DIARY_PICKER = "section:has(textarea) input[type=file][multiple]";

/** What a file chooser gets when a person picks a file the browser cannot open (bytes that are no picture). */
const pickUnreadable = (selector: string) =>
  `(() => { const input = document.querySelector(${JSON.stringify(selector)}); const picked = new DataTransfer(); picked.items.add(new File([new Uint8Array(3000).map((_, at) => at % 251)], "a.heic", { type: "image/heic" })); input.files = picked.files; input.dispatchEvent(new Event("change", { bubbles: true })); })()`;

const diaryStep = async (tab: Tab): Promise<void> => {
  await tab.evaluate(
    `(() => { const press = document.querySelector("[data-slot=day-card] button[aria-label*='일기']") ?? document.querySelector("[data-slot=day-card] button[aria-label*='사진']"); press.click(); })()`,
  );
  await untilTrue(tab, "document.querySelector('textarea') !== null");
  await new Promise((resolve) => setTimeout(resolve, 800));
};

test("app.photo.03: the unreadable photo strip fades in and out without moving the diary", async () => {
  const tab = unreadableDiary;
  const seen = await tab.evaluate<{
    readonly moved: number;
    readonly entry: number;
    readonly exit: number;
    readonly actions: string[];
  }>(`(async () => {
    const diary = document.querySelector('textarea');
    const before = diary.getBoundingClientRect().top;
    let moved = 0;
    const frame = async () => {
      await new Promise(requestAnimationFrame);
      moved = Math.max(moved, Math.abs(diary.getBoundingClientRect().top - before));
      return document.querySelector('[data-slot=alert]');
    };
    const waitFor = async (read) => {
      const deadline = performance.now() + 5000;
      do {
        const answer = read(await frame());
        if (answer !== undefined) return answer;
      } while (performance.now() < deadline);
      throw new Error('photo alert did not finish its transition');
    };
    ${pickUnreadable(DIARY_PICKER)};
    const fade = (alert) => Number(getComputedStyle(alert.parentElement).opacity);
    const entry = await waitFor((alert) => alert && fade(alert) > 0 && fade(alert) < 1 ? fade(alert) : undefined);
    const alert = await waitFor((alert) => alert && fade(alert) === 1 ? alert : undefined);
    const actions = [...alert.querySelectorAll('button')];
    actions.find((button) => button.textContent.trim() === '닫기').click();
    const exit = await waitFor((alert) => alert && fade(alert) > 0 && fade(alert) < 1 ? fade(alert) : undefined);
    await waitFor((alert) => alert === null ? true : undefined);
    return { moved, entry, exit, actions: actions.map((button) => button.textContent.trim()) };
  })()`);
  expect(seen.actions).toEqual(["닫기"]);
  expect(seen.moved).toBeLessThanOrEqual(1);
  expect(seen.entry).toBeGreaterThan(0);
  expect(seen.entry).toBeLessThan(1);
  expect(seen.exit).toBeGreaterThan(0);
  expect(seen.exit).toBeLessThan(1);
}, 60_000);

test("app.photo.03: a day photo failure leaves the whole list reachable without moving its top", async () => {
  const picker = "main input[type=file][multiple]";
  const tab = await lab.openWhen(
    `/day/${addDays(todayOf(), -1)}`,
    393,
    740,
    `document.querySelector(${JSON.stringify(picker)}) !== null`,
  );
  await tab.evaluate(
    `Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '목록').click()`,
  );
  await untilTrue(tab, 'document.querySelector("[data-slot=day-list]") !== null');
  const before = await tab.evaluate<number>(
    'document.querySelector("[data-slot=day-list]").getBoundingClientRect().top',
  );
  await tab.evaluate(pickUnreadable(picker));
  const alert =
    'Array.from(document.querySelectorAll("[role=alert]")).find((item) => item.textContent.includes("이 사진은 열리지 않아요"))';
  await untilTrue(
    tab,
    `(${alert}) !== undefined && Number(getComputedStyle((${alert}).parentElement).opacity) === 1`,
  );
  const seen = await tab.evaluate<{ top: number; cover: number; background: string }>(`(() => {
    const alert = ${alert};
    return {
      top: document.querySelector('[data-slot=day-list]').getBoundingClientRect().top,
      cover: document.querySelector('[data-slot=day-scroll]').getBoundingClientRect().bottom - alert.getBoundingClientRect().top,
      background: getComputedStyle(alert).backgroundImage,
    };
  })()`);
  expect(seen.cover).toBeLessThanOrEqual(1);
  expect(seen.top).toBeCloseTo(before, 0);
  expect(seen.background).toBe("none");
}, 60_000);

/** The mock's person (`mocks/data/journal.ts`): the reducer of their photos and their store on the device. */
const OWNER = "usr_seed001";
const REDUCER = `nabom-photos:${OWNER}`;
const STORE = storeNameOf(OWNER);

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
  // the diary's window of the same person holds the reducer, as a long pick there does, until it lets go below
  await unreadableDiary.evaluate(
    `(() => { const { promise: held, resolve } = Promise.withResolvers(); navigator.locks.request(${JSON.stringify(REDUCER)}, () => { resolve(); const { promise: done, resolve: letGo } = Promise.withResolvers(); window.nabomReducerDone = letGo; return done; }); return held; })()`,
  );
  // a failing step lets go too, or the tests after this one would wait behind it
  onTestFinished(async () => {
    await unreadableDiary.evaluate("window.nabomReducerDone()");
  });
  const picker = "main input[type=file][multiple]";
  const tab = await lab.openWhen(
    `/day/${addDays(todayOf(), -1)}`,
    393,
    740,
    `document.querySelector(${JSON.stringify(picker)}) !== null`,
  );
  await tab.evaluate(pickUnreadable(picker));
  // the photo waits for the reducer behind this window's look for photos an earlier window left
  await tab.evaluate(untilKept);
  const waiting = await tab.evaluate<string[]>(
    "navigator.locks.query().then((locks) => locks.pending.map((lock) => lock.name))",
  );
  expect(waiting).toContain(REDUCER);
  await unreadableDiary.evaluate("window.nabomReducerDone()");
  const alert =
    'Array.from(document.querySelectorAll("[role=alert]")).find((item) => item.textContent.includes("이 사진은 열리지 않아요"))';
  await untilTrue(
    tab,
    `(${alert}) !== undefined && Number(getComputedStyle((${alert}).parentElement).opacity) === 1`,
  );
}, 60_000);

test("app.motion: a decoded thumbnail fades in without moving its photo tile", async () => {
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
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#469855";
    ctx.fillRect(0, 0, 192, 192);
    const bytes = await (await fetch(canvas.toDataURL("image/jpeg"))).blob();
    const picked = new DataTransfer();
    picked.items.add(new File([bytes], "photo.jpg", { type: "image/jpeg" }));
    const input = document.querySelector('${DIARY_PICKER}');
    input.files = picked.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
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
