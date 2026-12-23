/**
 * What the person adds to or takes from the diary's tiles gives the rest its room over about 200ms (D40): the tiles and
 * the diary are seen on their way. What another window brings is drawn at once, and so is everything on a device that
 * asks for less motion. jsdom has no layout, so it is asked of a real browser.
 */
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import type { Tab } from "./support/browser.ts";

let lab: DayLab;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab.quit();
});

/* the page's clock for its own animations runs five times slower, so a loaded machine still draws frames on the way */
const SLOW_CLOCK =
  "(() => { const now = performance.now.bind(performance); const start = now(); performance.now = () => start + (now() - start) / 5; const frame = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (run) => frame(() => run(performance.now())); })();";

const TILES = "[...document.querySelectorAll('section:has(textarea) ul > li:not([inert])')]";
/** The tiles, `사진 추가` left out. */
const COUNT = `(${TILES}.length - 1)`;
const LOOK = `({
  diary: Math.round(document.querySelector('section textarea').getBoundingClientRect().top),
  tiles: Object.fromEntries(${TILES}.map((tile) => {
    const box = tile.getBoundingClientRect();
    return [tile.dataset.tile ?? 'add', [Math.round(box.left), Math.round(box.top)]];
  })),
})`;

interface Look {
  readonly diary: number;
  readonly tiles: Readonly<Record<string, readonly [number, number]>>;
}
interface Seen {
  readonly before: Look;
  readonly frames: ReadonlyArray<Look>;
  readonly after: Look;
}

/** Does `act` and looks at every frame from then on, until `done` is true and nothing has moved for 20 frames. */
const watched = (tab: Tab, act: string, done: string): Promise<Seen> =>
  tab.evaluate<Seen>(`(async () => {
    const look = () => ${LOOK};
    const before = look();
    const frames = [];
    ${act};
    const end = Date.now() + 15000;
    let rest = 0;
    while (rest < 20) {
      await new Promise(requestAnimationFrame);
      if (Date.now() > end) throw new Error('never came to rest: ' + JSON.stringify(frames.at(-1)));
      const now = look();
      const still = frames.length > 0 && JSON.stringify(now) === JSON.stringify(frames.at(-1));
      frames.push(now);
      rest = still && (${done}) ? rest + 1 : 0;
    }
    return { before, frames, after: frames.at(-1) };
  })()`);

/** How many frames showed `read` on its way: strictly between where it was and where it ended. */
const onItsWay = (seen: Seen, read: (look: Look) => number): number => {
  const from = read(seen.before);
  const to = read(seen.after);
  expect(to).not.toBe(from);
  const [low, high] = from < to ? [from, to] : [to, from];
  return seen.frames.filter((frame) => read(frame) > low + 2 && read(frame) < high - 2).length;
};

/** The same for the first tile (`사진 추가` too) that stands elsewhere than it did. */
const neighbourOnItsWay = (seen: Seen): number => {
  const moved = Object.entries(seen.after.tiles).find(([id, [x, y]]) => {
    const was = seen.before.tiles[id];
    return was !== undefined && (was[0] !== x || was[1] !== y);
  });
  expect(moved).toBeDefined();
  const [id, [x]] = moved as [string, readonly [number, number]];
  const axis = seen.before.tiles[id]?.[0] === x ? 1 : 0;
  return onItsWay(seen, (look) => look.tiles[id]?.[axis] ?? Number.NaN);
};

/** How far, at most, the diary and `사진 추가` came closer or further apart on their way than they end. */
const parted = (seen: Seen): number => {
  const gap = (look: Look): number => look.diary - (look.tiles["add"]?.[1] ?? Number.NaN);
  return Math.max(...seen.frames.map((frame) => Math.abs(gap(frame) - gap(seen.after))));
};

/** A file chooser's answer: `bad` files that are no picture, then `good` photos. */
const pick = (bad: number, good: number) => `(async () => {
  const picked = new DataTransfer();
  for (let at = 0; at < ${bad}; at += 1)
    picked.items.add(new File([new Uint8Array(3000).map((_, i) => (i + at) % 251)], 'a.heic', { type: 'image/heic' }));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#469855';
  ctx.fillRect(0, 0, 192, 192);
  const bytes = await (await fetch(canvas.toDataURL('image/jpeg'))).blob();
  for (let at = 0; at < ${good}; at += 1) picked.items.add(new File([bytes], 'p.jpg', { type: 'image/jpeg' }));
  const input = document.querySelector('section:has(textarea) input[type=file][multiple]');
  input.files = picked.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
})()`;

const button = (within: string, text: string) =>
  `[...document.querySelectorAll('${within} button')].find((each) => each.textContent.trim() === '${text}')`;
const press = async (tab: Tab, find: string): Promise<void> => {
  await untilTrue(tab, `(${find}) !== undefined && (${find}) !== null`);
  await tab.evaluate(`(${find}).click()`);
};
/** Every upload of the diary has ended. */
const sent = (tab: Tab) =>
  untilTrue(
    tab,
    "document.querySelector('[data-slot=photo-sending], [role=status][aria-label=\"사진 줄이는 중\"]') === null",
  );

const openDiary = async (): Promise<Tab> => {
  const tab = await lab.openWhen(
    `/day/${addDays(todayOf(), -1)}/review`,
    412,
    1400,
    "document.querySelector('[data-slot=day-card]') !== null",
    SLOW_CLOCK,
  );
  await tab.evaluate(
    `(document.querySelector("[data-slot=day-card] button[aria-label*='일기']") ?? document.querySelector("[data-slot=day-card] button[aria-label*='사진']")).click()`,
  );
  await untilTrue(tab, "document.querySelector('section:has(textarea) input[type=file]') !== null");
  // the step has come to rest
  await watched(tab, "", "true");
  return tab;
};

/**
 * A diary whose tiles fill their rows to the last but `사진 추가`, one of them a place that could not be made small and
 * a photo after it. Gives the number of tiles: one fewer of them is one row fewer.
 */
const withAPlace = async (tab: Tab): Promise<number> => {
  const had = await tab.evaluate<number>(COUNT);
  const good = (3 - ((had + 1) % 3)) % 3 || 3;
  const count = had + 1 + good;
  await tab.evaluate(pick(1, good));
  await untilTrue(tab, `${COUNT} === ${count}`);
  await sent(tab);
  await press(tab, button("[role=alert]", "닫기"));
  await watched(tab, "", "document.querySelector('[data-slot=alert]') === null");
  return count;
};

const askErase = async (tab: Tab): Promise<void> => {
  await press(tab, "document.querySelector('button[data-slot=photo-place]')");
  await press(tab, button("[role=alert]", "지우기"));
  await untilTrue(tab, `(${button("[role=alertdialog]", "이 기록 치우기")}) !== undefined`);
};
const openLastButOne = async (tab: Tab): Promise<void> => {
  await press(tab, `${TILES}.at(-3).querySelector('button')`);
  await untilTrue(tab, `(${button("[role=dialog]", "떼기")}) !== undefined`);
};
const click = (find: string) => `(${find}).click()`;

test("app.motion: 지우기, a photo added, 떼기 and 되돌리기 give the tiles and the diary their room on the way", async () => {
  await lab.fresh();
  const tab = await openDiary();
  const count = await withAPlace(tab);

  await askErase(tab);
  const erased = await watched(
    tab,
    click(button("[role=alertdialog]", "이 기록 치우기")),
    `${COUNT} === ${count - 1}`,
  );
  expect(onItsWay(erased, (look) => look.diary)).toBeGreaterThan(0);
  expect(neighbourOnItsWay(erased)).toBeGreaterThan(0);

  const added = await watched(tab, `await ${pick(0, 1)}`, `${COUNT} === ${count}`);
  expect(onItsWay(added, (look) => look.diary)).toBeGreaterThan(0);
  expect(neighbourOnItsWay(added)).toBeGreaterThan(0);
  // `사진 추가` goes to a new row and the diary with it, on one curve: neither runs into the other
  expect(parted(added)).toBeLessThanOrEqual(3);
  await sent(tab);

  await openLastButOne(tab);
  const detached = await watched(
    tab,
    click(button("[role=dialog]", "떼기")),
    `${COUNT} === ${count - 1}`,
  );
  expect(onItsWay(detached, (look) => look.diary)).toBeGreaterThan(0);
  expect(neighbourOnItsWay(detached)).toBeGreaterThan(0);

  const undo = button("[data-toast-region]", "되돌리기");
  await untilTrue(tab, `(${undo}) !== undefined`);
  const undone = await watched(tab, click(undo), `${COUNT} === ${count}`);
  expect(onItsWay(undone, (look) => look.diary)).toBeGreaterThan(0);
  expect(neighbourOnItsWay(undone)).toBeGreaterThan(0);
}, 120_000);

test("app.motion: on a device set to reduce motion the tiles and the diary are at their new places at once", async () => {
  await lab.fresh();
  const tab = await openDiary();
  await tab.media({ reduceMotion: true });
  const count = await withAPlace(tab);
  await askErase(tab);
  const erased = await watched(
    tab,
    click(button("[role=alertdialog]", "이 기록 치우기")),
    `${COUNT} === ${count - 1}`,
  );
  expect(onItsWay(erased, (look) => look.diary)).toBe(0);
  expect(neighbourOnItsWay(erased)).toBe(0);
}, 120_000);

test("app.motion: places another window brings are drawn where they stand, with nothing sliding", async () => {
  await lab.fresh();
  const here = await openDiary();
  const count = await withAPlace(here);
  const there = await openDiary();
  await untilTrue(there, `${COUNT} >= 1`);
  // both windows are on the screen, side by side: this one hears of the other's rows as they are written
  const brought = watched(here, "window.nabomWatching = true", `${COUNT} === ${count + 3}`);
  await untilTrue(here, "window.nabomWatching === true");
  await there.evaluate(pick(3, 0));
  const seen = await brought;
  expect(onItsWay(seen, (look) => look.diary)).toBe(0);
  expect(neighbourOnItsWay(seen)).toBe(0);
}, 120_000);
