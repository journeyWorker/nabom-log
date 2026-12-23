/**
 * What needs a layout of the phone's day: a long title or place is cut on its one line and pushes nothing, the photo row
 * is one height whatever it holds and however late it is read, and a picture just chosen is scrolled into sight.
 */
import type { PlanItemState } from "@nabom/domain";
import { afterAll, beforeAll, beforeEach, expect, test } from "vite-plus/test";
import { newId } from "~/shared/lib/ids.ts";
import { seedState } from "../mocks/seed.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import type { Tab } from "./support/browser.ts";
import { holdPagesAt } from "./support/test-clock.ts";

/** 크리스마스: a day with a holiday's name at the end of the date line. */
const TODAY = "2026-12-25";

let lab: DayLab;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
beforeEach(async () => {
  await lab.fresh();
}, 60_000);
afterAll(async () => {
  await lab.quit();
});

const plan = (title: string, extra: Partial<PlanItemState> = {}): PlanItemState => {
  const id = newId("itm");
  return {
    id,
    title,
    category: "appointment",
    placement: { kind: "date", on: TODAY },
    outcome: "open",
    chainRoot: id,
    chainRootOn: TODAY,
    ...extra,
  } as PlanItemState;
};

interface Seed {
  readonly items?: ReadonlyArray<PlanItemState>;
  readonly photos?: number;
  /** The last picture's file is not on the server: it cannot be drawn. */
  readonly lost?: boolean;
  /** Every read answers 1.5 s late. */
  readonly slow?: boolean;
}

/** The phone's day of `date` at 14:20 of `TODAY`, holding the seed, once `ready` is true. */
const openSeeded = async (
  seed: Seed,
  width: number,
  ready: string,
  path = "/day",
): Promise<Tab> => {
  const state = seedState(TODAY);
  state.items = [...(seed.items ?? [plan("성탄 미사")])] as never;
  state.series = [];
  state.record.photos = Array.from({ length: seed.photos ?? 0 }, (_, order) => ({
    id: newId("pho"),
    day: TODAY,
    order: order + 1,
  })) as never;
  state.record.uploads = state.record.photos
    .map((photo) => photo.id)
    .slice(0, seed.lost === true ? -1 : undefined);
  const release = holdPagesAt(`${TODAY}T14:20:00+09:00`);
  try {
    return await lab.openWhen(
      path,
      width,
      778,
      ready,
      `if (sessionStorage.getItem('seeded') === null) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('nabom.mock.scenario', ${JSON.stringify(seed.slow === true ? "slow" : "default")}); localStorage.setItem('nabom.mock.db.v3', ${JSON.stringify(JSON.stringify(state))}); }`,
    );
  } finally {
    release();
  }
};

const SUMMARY = "document.querySelector('[data-part=done]')?.closest('p')";

test("schedule.day-scroll.12: a long title is cut on the plan's line, what was done and the holiday's name are whole, and the line is 20px", async () => {
  const title = "정기 모임 자료 정리하고 카페에 자리 예약한 다음 다 같이 저녁 먹을 곳까지 알아보기";
  const tab = await openSeeded(
    { items: [plan(title, { when: { kind: "timed", start: "13:30", end: "15:00" } })] },
    360,
    `document.querySelector('[data-slot=plan-now]') !== null && document.querySelector('[data-slot=holiday-name]').textContent !== '' && ${SUMMARY} !== undefined`,
  );
  const seen = await tab.evaluate<{
    readonly planCut: boolean;
    readonly summaryCut: boolean;
    readonly holidayCut: boolean;
    readonly holiday: string;
    readonly line: number;
    readonly planHeight: number;
    readonly inside: boolean;
  }>(`(() => {
    const plan = document.querySelector('[data-slot=plan-now]');
    const holiday = document.querySelector('[data-slot=holiday-name]');
    const summary = ${SUMMARY};
    const line = plan.parentElement.getBoundingClientRect();
    return {
      planCut: plan.scrollWidth > plan.clientWidth,
      summaryCut: summary.scrollWidth > summary.clientWidth,
      holidayCut: holiday.scrollWidth > holiday.clientWidth,
      holiday: holiday.textContent,
      line: line.height,
      planHeight: plan.getBoundingClientRect().height,
      inside: holiday.getBoundingClientRect().right <= line.right + 0.5 && line.right <= innerWidth,
    };
  })()`);
  expect(seen).toMatchObject({
    planCut: true,
    summaryCut: false,
    holidayCut: false,
    holiday: "크리스마스",
    line: 20,
    inside: true,
  });
  expect(seen.planHeight).toBeLessThanOrEqual(20);
  /* a line with less room than what was done and the holiday's name need: the count stays whole and the name gives way */
  const narrow = await tab.evaluate<{
    readonly summaryCut: boolean;
    readonly holidayCut: boolean;
    readonly line: number;
  }>(`(async () => {
    const plan = document.querySelector('[data-slot=plan-now]');
    const holiday = document.querySelector('[data-slot=holiday-name]');
    const summary = ${SUMMARY};
    plan.parentElement.style.width = summary.getBoundingClientRect().width + 56 + 'px';
    const { promise, resolve } = Promise.withResolvers();
    requestAnimationFrame(() => requestAnimationFrame(resolve));
    await promise;
    return {
      summaryCut: summary.scrollWidth > summary.clientWidth,
      holidayCut: holiday.scrollWidth > holiday.clientWidth,
      line: plan.parentElement.getBoundingClientRect().height,
    };
  })()`);
  expect(narrow).toEqual({ summaryCut: false, holidayCut: true, line: 20 });

  const other = await openSeeded(
    { items: [plan(title, { when: { kind: "timed", start: "13:30", end: "15:00" } })] },
    360,
    "document.querySelector('[data-slot=day-list]') !== null",
    "/day/2026-12-26",
  );
  expect(
    await other.evaluate<boolean>("document.querySelector('[data-slot=plan-now]') === null"),
  ).toBe(true);
}, 120_000);

const ROW = "document.querySelector('[data-slot=day-photos]')?.closest('[data-arrive]')";
/** Where the photo row stands and how tall it is, and whether its two first pictures are whole (clear of the faded end). */
const ROW_READ = `(() => {
  const row = ${ROW}.getBoundingClientRect();
  const list = document.querySelector('[data-slot=day-photos]');
  const box = list.getBoundingClientRect();
  const fade = Number(/calc\\(100% - (\\d+)px\\)/.exec(list.style.maskImage)?.[1] ?? 0);
  const items = [...list.children].map((item) => item.getBoundingClientRect());
  return {
    top: row.top,
    height: row.height,
    count: items.length,
    sizes: [...new Set(items.map((item) => item.width + 'x' + item.height))],
    whole: items.slice(0, 2).every((item) => item.left >= box.left && item.right <= box.right - fade + 0.5),
    fades: list.style.maskImage !== '',
  };
})()`;

interface RowRead {
  readonly top: number;
  readonly height: number;
  readonly count: number;
  readonly sizes: ReadonlyArray<string>;
  readonly whole: boolean;
  readonly fades: boolean;
}

test("schedule.day-scroll.14: the photo row is one height with 0, 2 and 10 pictures, late or unreadable, two are whole at 360 and 384, and a day ahead has none", async () => {
  const reads: RowRead[] = [];
  for (const [photos, width] of [
    [0, 384],
    [2, 384],
    [10, 384],
    [2, 360],
    [10, 360],
  ] as const) {
    const tab = await openSeeded(
      { photos },
      width,
      `document.querySelectorAll('[data-slot=day-photos] li img').length === ${photos} && ${ROW} !== undefined && document.querySelector('[data-slot=day-list]') !== null`,
    );
    const read = await tab.evaluate<RowRead>(ROW_READ);
    expect(read).toMatchObject({ count: photos, whole: true, fades: photos > 2 });
    if (photos > 0) expect(read.sizes).toEqual(["44x44"]);
    reads.push(read);
    await lab.fresh();
  }
  expect(new Set(reads.map((read) => read.height))).toEqual(new Set([52]));

  /* a picture whose file cannot be had keeps its place and size */
  const lost = await openSeeded(
    { photos: 2, lost: true },
    384,
    "document.querySelector('[data-slot=day-photos] li [role=img]') !== null",
  );
  expect(await lost.evaluate<RowRead>(ROW_READ)).toMatchObject({
    count: 2,
    sizes: ["44x44"],
    height: 52,
  });
  await lab.fresh();

  /* read late: the row has its height before the pictures come, and stands where it stood after */
  const slow = await openSeeded(
    { photos: 10, slow: true },
    384,
    `${ROW} !== undefined && document.querySelector('[data-slot=day-photos] li') === null`,
  );
  const before = await slow.evaluate<RowRead>(ROW_READ);
  await untilTrue(slow, "document.querySelectorAll('[data-slot=day-photos] li img').length === 10");
  const after = await slow.evaluate<RowRead>(ROW_READ);
  expect({ top: after.top, height: after.height }).toEqual({
    top: before.top,
    height: before.height,
  });
  await lab.fresh();

  const ahead = await openSeeded(
    {},
    384,
    "document.querySelector('[data-slot=day-list]') !== null",
    "/day/2026-12-26",
  );
  expect(
    await ahead.evaluate<boolean>("document.querySelector('[data-slot=day-photos]') === null"),
  ).toBe(true);
}, 240_000);

test("schedule.day-scroll.13: after a choice the row is scrolled sideways once to the new picture", async () => {
  const tab = await openSeeded(
    { photos: 6 },
    384,
    "document.querySelectorAll('[data-slot=day-photos] li img').length === 6",
  );
  expect(
    await tab.evaluate<number>("document.querySelector('[data-slot=day-photos]').scrollLeft"),
  ).toBe(0);
  await tab.evaluate(`(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    const ink = canvas.getContext('2d');
    ink.fillStyle = '#469855';
    ink.fillRect(0, 0, 192, 192);
    const bytes = await (await fetch(canvas.toDataURL('image/jpeg'))).blob();
    const picked = new DataTransfer();
    picked.items.add(new File([bytes], 'photo.jpg', { type: 'image/jpeg' }));
    const input = document.querySelector('[data-slot=day-photos]').parentElement.querySelector('input[type=file]');
    input.files = picked.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await untilTrue(
    tab,
    "(() => { const list = document.querySelector('[data-slot=day-photos]'); const added = list.children[6]?.getBoundingClientRect(); const box = list.getBoundingClientRect(); return added !== undefined && list.scrollLeft > 0 && added.left >= box.left - 0.5 && added.right <= box.right + 0.5; })()",
  );
}, 120_000);

test("schedule.day-scroll.16: a long place stays on the time's one line, cut at its end", async () => {
  const place = "서울특별시 마포구 연남동 경의선숲길 끝에 있는 작은 솥밥집 2층 창가 자리";
  const tab = await openSeeded(
    {
      items: [
        plan("저녁", {
          when: { kind: "timed", start: "19:00", end: "21:00" },
          place: { text: place },
        }),
      ],
    },
    360,
    "document.querySelector('[data-slot=day-list] [id^=clock-]') !== null",
  );
  const seen = await tab.evaluate<{
    readonly text: string;
    readonly cut: boolean;
    readonly height: number;
  }>(`(() => {
    const clock = document.querySelector('[data-slot=day-list] [id^=clock-]');
    const line = clock.parentElement;
    return { text: clock.textContent, cut: line.scrollWidth > line.clientWidth, height: line.getBoundingClientRect().height };
  })()`);
  expect(seen.text).toBe(`오후 7:00 – 9:00 · ${place}`);
  expect(seen.cut).toBe(true);
  expect(seen.height).toBeLessThan(24);
}, 60_000);
