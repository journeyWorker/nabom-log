import { afterAll, afterEach, beforeAll, expect, test } from "vite-plus/test";
import { addDays, formatShortWeekday, monthOf, type LocalDate } from "~/shared/lib/dates.ts";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { clockShim } from "./support/test-clock.ts";

let lab: DayLab;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});
afterEach(async () => {
  await lab?.fresh();
});

const today: LocalDate = "2026-12-06";
const noon = Date.parse(`${today}T12:00:00+09:00`);
const viewer = "[data-slot=image-viewer]";
const card = "[data-slot=moment-card]";
const ENTRY_TIMEOUT_MS = 120_000;
const UI_TIMEOUT_MS = 20_000;
const buttons = (scope: string, label: string): string =>
  `Array.from(document.querySelectorAll(${JSON.stringify(`${scope} button`)})).find((button) => !button.closest('[inert]') && (button.getAttribute('aria-label') ?? button.textContent.trim()) === ${JSON.stringify(label)})`;

/** It takes a press: a button that waits is `aria-disabled` and keeps the focus, the others are `disabled`. */
const ready = (target: string): string => `!${target}.matches(':disabled, [aria-disabled=true]')`;

const press = async (tab: Tab, scope: string, label: string) => {
  const target = buttons(scope, label);
  await untilTrue(tab, `${target} !== undefined && ${ready(target)}`, UI_TIMEOUT_MS);
  await tab.evaluate(`${target}.click()`);
};

const upload = async (tab: Tab, scope: string) => {
  const target = buttons(scope, "사진 추가");
  await untilTrue(tab, `${target} !== undefined && ${ready(target)}`, UI_TIMEOUT_MS);
  const attaches =
    "performance.getEntriesByType('resource').filter((entry) => entry.name.includes('/v1/photos/') && entry.name.endsWith('/attach')).length";
  await tab.evaluate("performance.clearResourceTimings()");
  await tab.evaluate(`(async () => {
    const button = ${target};
    if (!(${ready("button")})) throw new Error('photo chooser is disabled');
    const input = button.nextElementSibling;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#469855';
    ctx.fillRect(0, 0, 192, 192);
    const { promise, resolve } = Promise.withResolvers();
    canvas.toBlob(resolve, 'image/jpeg');
    const picked = new DataTransfer();
    picked.items.add(new File([await promise], 'garden.jpg', { type: 'image/jpeg' }));
    input.files = picked.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await untilTrue(tab, `${attaches} > 0`, UI_TIMEOUT_MS);
};

const open = (path: string) =>
  lab.openWhen(
    path,
    412,
    820,
    'document.querySelector("main") !== null',
    clockShim(noon - Date.now()),
  );

const viewDay = async (tab: Tab, day: LocalDate) =>
  press(tab, card, `${formatShortWeekday(day)} 사진 보기`);

/** A card the visit did not begin with is drawn at the next one (decisions D40): away to the calendar and back. */
const visitAgain = async (tab: Tab, leave: () => Promise<void> = async () => undefined) => {
  // the app has taken the server's answer: the cell of a day with no card says so
  await untilTrue(
    tab,
    `Array.from(document.querySelectorAll("[data-slot=photo-status] [role=status]")).some((cell) => cell.textContent === "1장 올렸어요")`,
    UI_TIMEOUT_MS,
  );
  await leave();
  const go = async (path: string) => {
    const link = `document.querySelector('nav:not([inert]) a[href="${path}"]')`;
    await untilTrue(tab, `${link} !== null`, UI_TIMEOUT_MS);
    await tab.evaluate(`${link}.click()`);
  };
  await go("/calendar");
  // the album has been left once it is gone: a second press while the calendar is still being loaded stays on it
  await untilTrue(tab, `document.querySelector("[data-slot=album-photo-add]") === null`);
  await go("/album");
};

const seePhoto = async (tab: Tab, from: number, count: number) => {
  // Upload completion precedes the read that adds the new photo to the open viewer.
  if (count > 1)
    await untilTrue(
      tab,
      `document.querySelector('${viewer}')?.textContent.includes('${from} / ${count}')`,
      UI_TIMEOUT_MS,
    );
  for (let at = from; at < count; at += 1) await press(tab, viewer, "다음 사진");
  if (count > 1)
    await untilTrue(
      tab,
      `document.querySelector('${viewer}').textContent.includes('${count} / ${count}')`,
    );
  await untilTrue(
    tab,
    `Array.from(document.querySelectorAll('${viewer} [data-slot=image-viewer-picture] img')).some((image) => image.complete && image.naturalWidth === 192)`,
  );
};

test.each([0, -1])(
  "app.photo.05: the day (%i) accepts a photo directly",
  async (offset) => {
    const day = addDays(today, offset);
    const tab = await open(`/day/${day}`);
    await upload(tab, "main");
    const albumTab = `document.querySelector('nav:not([inert]) a[href="/album"]')`;
    await untilTrue(tab, `${albumTab} !== null`);
    await tab.evaluate(`${albumTab}.click()`);
    await viewDay(tab, day);
    await seePhoto(tab, 1, 1);
  },
  ENTRY_TIMEOUT_MS,
);

test(
  "app.photo.05: the album defaults to today and accepts a photo for a chosen date",
  async () => {
    const day = addDays(today, -3);
    const tab = await open("/album");
    await press(tab, "main", formatShortWeekday(today));
    const cell = `document.querySelector('button[data-date="${day}"]')`;
    await untilTrue(tab, `${cell} !== null && !${cell}.disabled`);
    await tab.evaluate(`${cell}.click()`);
    await upload(tab, "main");
    await visitAgain(tab);
    await viewDay(tab, day);
    await seePhoto(tab, 1, 1);
  },
  ENTRY_TIMEOUT_MS,
);

test(
  "app.photo.05: a moment card adds directly to that moment’s day",
  async () => {
    const day = addDays(today, -4);
    const tab = await open(`/album?m=${monthOf(day)}`);
    await upload(tab, `${card}:has(button[aria-label^="${formatShortWeekday(day)}"])`);
    await viewDay(tab, day);
    await seePhoto(tab, 1, 4);
  },
  ENTRY_TIMEOUT_MS,
);

test(
  "app.photo.05: the photo viewer adds to the day that is being viewed",
  async () => {
    const day = addDays(today, -2);
    const tab = await open(`/album?m=${monthOf(day)}`);
    await viewDay(tab, day);
    await upload(tab, viewer);
    await seePhoto(tab, 1, 3);
  },
  ENTRY_TIMEOUT_MS,
);

test(
  "app.photo.05: the month page also accepts a photo for that month",
  async () => {
    const day = addDays(`${monthOf(today)}-01`, -1);
    const tab = await open(`/album?m=${monthOf(day)}`);
    await press(tab, "main", "이 달의 한 장");
    const monthPage = "[role=dialog]";
    await upload(tab, monthPage);
    await visitAgain(tab, async () => {
      await press(tab, monthPage, "닫기");
      // the page takes its history entry back as it goes: a tab pressed before that would be undone by it
      await untilTrue(tab, `document.querySelector("[role=dialog]") === null`);
    });
    await viewDay(tab, day);
    await seePhoto(tab, 1, 1);
  },
  ENTRY_TIMEOUT_MS,
);

test(
  "app.photo.06: a future date cannot take the place of the selected day",
  async () => {
    const selected = addDays(today, -5);
    const tomorrow = addDays(today, 1);
    const tab = await open("/album");
    await press(tab, "main", formatShortWeekday(today));
    const selectedCell = `document.querySelector('button[data-date="${selected}"]')`;
    await untilTrue(tab, `${selectedCell} !== null && !${selectedCell}.disabled`);
    await tab.evaluate(`${selectedCell}.click()`);
    await press(tab, "main", formatShortWeekday(selected));
    const cell = `document.querySelector('button[data-date="${tomorrow}"]')`;
    await untilTrue(tab, `${cell} !== null`);
    expect(await tab.evaluate(`${cell}.disabled`)).toBe(true);
    await tab.evaluate(`${cell}.click()`);
    await press(tab, "[role=dialog]", "닫기");
    await upload(tab, "main");
    await visitAgain(tab);
    await viewDay(tab, selected);
    await seePhoto(tab, 1, 1);
  },
  ENTRY_TIMEOUT_MS,
);
