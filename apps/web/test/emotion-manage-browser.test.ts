/**
 * The fourteen emotions where they are managed and chosen, in a real Chrome over the mock server (`support/day-lab.ts`),
 * from the QA of 2026.12.02-7: a list of eight the device kept that grows to the server's list while 감정 관리 is open
 * moves nothing over anything (P3-1, D40), and `감정 관리` is in sight on the choice of the look back on a phone (P3-2).
 * jsdom has no layout: the boxes are asked here.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import type { Tab } from "./support/browser.ts";
import { openDayLab, todayIn, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

/** Every frame of the page from its first: how many rows the list has, where its last row ends and where the writing line under it begins. */
const WATCH_ROWS = `window.__rows = []; (() => {
  const look = () => {
    const rows = [...document.querySelectorAll("[data-slot=reorder-row]")];
    const add = rows[0]?.closest("ul")?.parentElement?.querySelector(":scope > ul:last-of-type > li");
    if (rows.length > 0 && add) window.__rows.push({ rows: rows.length, last: Math.max(...rows.map((row) => row.getBoundingClientRect().bottom)), add: add.getBoundingClientRect().top });
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;

/**
 * The device's kept read of the emotions becomes its first eight, a day old: the app shows them at once and reads the list
 * again. The read is kept a moment after it is drawn: it is waited for.
 */
const KEEP_EIGHT = `(async () => {
  const ask = (asked) => new Promise((done, fail) => { asked.onsuccess = () => done(asked.result); asked.onerror = fail; });
  const end = Date.now() + 15000;
  for (;;) {
    const name = (await indexedDB.databases()).map((each) => each.name).find((each) => each?.startsWith("nabom:"));
    if (name !== undefined) {
      const db = await ask(indexedDB.open(name));
      const rows = db.objectStoreNames.contains("queryCache") ? await ask(db.transaction("queryCache").objectStore("queryCache").getAll()) : [];
      const row = rows.find((each) => each.key.startsWith('q:["emotions.list"') && JSON.parse(each.value).state.data.items.length >= 14);
      if (row !== undefined) {
        const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
        const value = JSON.parse(row.value);
        value.state.data.items = value.state.data.items.slice(0, 8);
        value.state.dataUpdatedAt = dayAgo;
        await ask(db.transaction("queryCache", "readwrite").objectStore("queryCache").put({ ...row, at: dayAgo, value: JSON.stringify(value) }));
        db.close();
        return;
      }
      db.close();
    }
    if (Date.now() > end) throw new Error("the device kept no read of the emotions");
    await new Promise((done) => requestAnimationFrame(done));
  }
})()`;

interface Frame {
  readonly rows: number;
  readonly last: number;
  readonly add: number;
}

describe("record.emotions.15: the list of 감정 관리 grows by a read and nothing passes over a row", () => {
  test("record.emotions.15: at 390×844 the kept rows grow and the line that adds an emotion is never over a row", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    await lab.fresh();
    const tab = await lab.openWhen(
      "/moods",
      390,
      844,
      "document.querySelectorAll('[data-slot=reorder-row]').length >= 14",
    );
    await tab.evaluate(KEEP_EIGHT);
    await tab.beforeLoad(WATCH_ROWS);
    await tab.reload();
    await untilTrue(tab, "document.querySelectorAll('[data-slot=reorder-row]').length >= 14");
    // the slide the line had (150ms) is long over after sixty more frames
    await untilTrue(
      tab,
      "window.__rows.length > 60 && window.__rows.slice(window.__rows.findIndex((frame) => frame.rows >= 14)).length > 60",
    );
    const frames = await tab.evaluate<ReadonlyArray<Frame>>("window.__rows");
    // the kept eight were drawn first: the growth was seen
    expect(frames.some((frame) => frame.rows === 8)).toBe(true);
    const over = frames.filter((frame) => frame.add < frame.last - 1);
    expect(over).toEqual([]);
  }, 120_000);
});

describe("record.emotions.16: 감정 관리 is in sight on the choice of the look back on a phone and an open fold", () => {
  for (const [width, height] of [
    [384, 854],
    [411, 866],
    [390, 844],
    // an open fold (QA 2026.12.03-9 P2-1): wider than 600px, and as short as a phone
    [859, 870],
  ] as const)
    test(`record.emotions.16: at ${width}×${height} with the default emotions the button stands in the window, above the bar of 이 감정으로, and is what a press there lands on`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      await lab.fresh();
      const tab = await lab.open(width, height);
      const day = `${Number((await todayIn(tab)).slice(0, 4)) - 1}-12-31`;
      await tab.goto(`${await tab.evaluate<string>("location.origin")}/day/${day}/review`);
      await untilTrue(
        tab,
        `document.querySelectorAll("[data-scroll-restoration-id=page] [role=radio]").length >= 14`,
      );
      const seen = await tab.evaluate<{
        top: number;
        bottom: number;
        bar: number;
        hit: boolean;
        sizes: ReadonlyArray<string>;
      }>(`(() => {
        const page = document.querySelector("[data-scroll-restoration-id=page]");
        const buttons = [...page.querySelectorAll("button")];
        const manage = buttons.find((button) => button.textContent.trim() === ${JSON.stringify(m.record_manage())});
        const choose = buttons.find((button) => button.textContent.trim() === ${JSON.stringify(m.record_choose())});
        const box = manage.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        const face = document.querySelector("[data-slot=mood-tile] img");
        return { top: box.top, bottom: box.bottom, bar: choose.closest(".sticky").getBoundingClientRect().top, hit: hit !== null && manage.contains(hit), sizes: [...face.classList].filter((name) => name.startsWith("size-")) };
      })()`);
      expect(seen.top).toBeGreaterThanOrEqual(0);
      expect(seen.bottom).toBeLessThanOrEqual(seen.bar);
      expect(seen.hit).toBe(true);
      // the big face has one size, 160 of its tile's 208, and not its own 160px beside it: which wins is not left to the order of the style sheet (D132)
      expect(seen.sizes).toEqual(["size-[calc(var(--tile)*10/13)]"]);
    }, 120_000);
});

const PAGE = "[data-scroll-restoration-id=page]";

const press = (tab: Tab, name: string): Promise<unknown> =>
  tab.evaluate(
    `[...document.querySelectorAll("${PAGE} button")].find((button) => button.textContent.trim() === ${JSON.stringify(name)} || button.getAttribute("aria-label") === ${JSON.stringify(name)}).click()`,
  );

/** Every frame from now: the big face's tile, its height (none while the step is not drawn). */
const WATCH_TILE = `window.__tiles = []; (() => {
  const look = () => {
    const tile = document.querySelector("[data-slot=mood-tile]");
    window.__tiles.push(tile === null ? null : Math.round(tile.getBoundingClientRect().height * 10) / 10);
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;

describe("record.emotions.39: the big face keeps the size of the window without the keyboard when the line's keyboard goes", () => {
  test("record.emotions.39: at 411×980 back from the line with the keyboard up, the tile is drawn at its size for 980 and does not change as the keyboard goes", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    await lab.fresh();
    const tab = await lab.open(411, 980);
    const day = `${Number((await todayIn(tab)).slice(0, 4)) - 1}-12-31`;
    await tab.goto(`${await tab.evaluate<string>("location.origin")}/day/${day}/review`);
    await untilTrue(tab, `document.querySelector("[data-slot=mood-tile]") !== null`);
    await press(tab, m.record_choose());
    await untilTrue(tab, `document.querySelector("${PAGE} textarea, ${PAGE} input") !== null`);
    // the line's field is pressed and the keyboard comes: Android Chrome makes the window 376px lower
    await tab.evaluate(`document.querySelector("${PAGE} textarea, ${PAGE} input").focus()`);
    await tab.viewport(411, 604);
    await new Promise((resolve) => setTimeout(resolve, 300));
    await tab.evaluate(WATCH_TILE);
    // the head's ← while the keyboard is up: the emotion's step is drawn, and the keyboard goes as the field goes
    await press(tab, m.common_back());
    await untilTrue(tab, `document.querySelector("[data-slot=mood-tile]") !== null`);
    await tab.viewport(411, 980);
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    await untilTrue(tab, "window.__tiles.filter((height) => height !== null).length > 30");
    const tiles = (await tab.evaluate<ReadonlyArray<number | null>>("window.__tiles")).filter(
      (height): height is number => height !== null,
    );
    expect(tiles.length).toBeGreaterThan(30);
    // one size from the first frame the step is drawn: the one of 980 without the keyboard (more than the least, 96)
    const sizes = [...new Set(tiles)];
    expect(sizes).toHaveLength(1);
    expect(sizes[0]).toBeGreaterThan(96);
  }, 120_000);
});

describe("record.emotions.41: in a wide and low window the big face stands left of the faces", () => {
  for (const [width, height] of [
    [1280, 744],
    [1440, 900],
  ] as const)
    test(`record.emotions.41: at ${width}×${height} with the default emotions the big face is left of the faces, and every face and 감정 관리 stand above the bar of 이 감정으로`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      await lab.fresh();
      const tab = await lab.open(width, height);
      const day = `${Number((await todayIn(tab)).slice(0, 4)) - 1}-12-31`;
      await tab.goto(`${await tab.evaluate<string>("location.origin")}/day/${day}/review`);
      await untilTrue(tab, `document.querySelectorAll("${PAGE} [role=radio]").length >= 14`);
      const seen = await tab.evaluate<{
        tile: { left: number; right: number; height: number };
        grid: { left: number; top: number; bottom: number };
        manage: { top: number; bottom: number };
        bar: number;
        hit: boolean;
      }>(`(() => {
        const page = document.querySelector("${PAGE}");
        const buttons = [...page.querySelectorAll("button")];
        const manage = buttons.find((button) => button.textContent.trim() === ${JSON.stringify(m.record_manage())});
        const choose = buttons.find((button) => button.textContent.trim() === ${JSON.stringify(m.record_choose())});
        const radios = [...page.querySelectorAll("[role=radio]")].map((radio) => radio.getBoundingClientRect());
        const tile = document.querySelector("[data-slot=mood-tile]").getBoundingClientRect();
        const box = manage.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return {
          tile: { left: tile.left, right: tile.right, height: tile.height },
          grid: { left: Math.min(...radios.map((each) => each.left)), top: Math.min(...radios.map((each) => each.top)), bottom: Math.max(...radios.map((each) => each.bottom), box.bottom) },
          manage: { top: box.top, bottom: box.bottom },
          bar: choose.closest(".sticky").getBoundingClientRect().top,
          hit: hit !== null && manage.contains(hit),
        };
      })()`);
      // the big face at its full size, left of the faces, and the faces from the top of the step
      expect(seen.tile.height).toBe(208);
      expect(seen.tile.right).toBeLessThanOrEqual(seen.grid.left);
      expect(seen.manage.top).toBeGreaterThanOrEqual(0);
      expect(seen.grid.bottom).toBeLessThanOrEqual(seen.bar);
      expect(seen.hit).toBe(true);
    }, 120_000);
});

describe("record.emotions.42: 감정 빼기 and 감정 관리 can both be reached without scrolling", () => {
  for (const [width, height, count] of [
    [384, 854, 17],
    [390, 844, 19],
    [411, 866, 18],
    [411, 878, 19],
    [411, 980, 17],
    [859, 870, 19],
    [1280, 744, 19],
    [800, 1224, 18],
  ] as const)
    test(`record.emotions.42: at ${width}×${height} with ${count} emotions both actions are visible above 이 감정으로`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      await lab.fresh();
      const tab = await lab.open(width, height);
      const day = await todayIn(tab);
      await tab.evaluate(`(async () => {
        const read = await fetch('/v1/emotions?sort=order');
        if (!read.ok) throw new Error(await read.text());
        const shown = (await read.json()).data.items.filter(emotion => !emotion.hidden && !emotion.deleted);
        const today = ${JSON.stringify(day)};
        let sequence = 0;
        const write = async (path, data) => {
          const response = await fetch(path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Idempotency-Key': '01936af8-a123-7abc-8def-' + String(++sequence).padStart(12, '0') },
            body: JSON.stringify({ ...data, today }),
          });
          if (!response.ok) throw new Error(await response.text());
        };
        for (const emotion of shown.slice(${count})) await write('/v1/emotions/' + emotion.id + '/hide', {});
        for (let i = shown.length; i < ${count}; i++) {
          const id = 'emo_01936af8-a123-7abc-8def-0000000000' + i;
          await write('/v1/emotions', { id, name: '테스트' + i, emoji: '🌿' });
        }
      })()`);
      await tab.media({ reduceMotion: true });
      await tab.goto(`${await tab.evaluate<string>("location.origin")}/day/${day}/review`);
      await untilTrue(
        tab,
        '(() => { const button = document.querySelector("[data-slot=day-card] button"); if (!button) return false; button.click(); return true; })()',
      );
      await untilTrue(tab, `document.querySelectorAll('${PAGE} [role=radio]').length === ${count}`);
      const seen = await tab.evaluate<{
        bar: number;
        scroll: number;
        clear: { top: number; bottom: number; x: number; y: number; hit: boolean };
        manage: { top: number; bottom: number; hit: boolean };
      }>(`(async () => {
        await document.fonts.ready;
        const page = document.querySelector('${PAGE}');
        const buttons = [...page.querySelectorAll('button')];
        const button = (name) => buttons.find((each) => each.textContent.trim() === name);
        const box = (element) => {
          const {top, bottom, left, width, height} = element.getBoundingClientRect();
          const x = left + width / 2, y = top + height / 2;
          return { top, bottom, x, y, hit: element.contains(document.elementFromPoint(x, y)) };
        };
        return {
          bar: button(${JSON.stringify(m.record_choose())}).closest('.sticky').getBoundingClientRect().top,
          scroll: page.scrollTop,
          clear: box(button(${JSON.stringify(m.record_unchoose())})),
          manage: box(button(${JSON.stringify(m.record_manage())})),
        };
      })()`);
      expect(seen.scroll).toBe(0);
      for (const action of [seen.clear, seen.manage]) {
        expect(action.top).toBeGreaterThanOrEqual(0);
        expect(action.bottom).toBeLessThanOrEqual(seen.bar);
        expect(action.hit).toBe(true);
      }
      expect(seen.clear.bottom - seen.clear.top).toBeGreaterThanOrEqual(44);
      await tab.click(seen.clear.x, seen.clear.y);
      await untilTrue(
        tab,
        `![...document.querySelectorAll('${PAGE} button')].some((button) => button.textContent.trim() === ${JSON.stringify(m.record_unchoose())})`,
      );
    }, 120_000);
});
