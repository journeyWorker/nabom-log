// @vitest-environment jsdom
import { DEFAULT_EMOTIONS, type PhotoState, type PlanItemState } from "@nabom/domain";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  formatMonthTitle,
  formatShortWeekday,
  monthOf,
  shiftMonth,
  todayOf,
} from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import type { MockState } from "../mocks/store.ts";
import {
  openApp,
  refusedWrites,
  screen,
  serverDoes,
  serverIs,
  useApp,
  waitFor,
  waitingWrites,
  within,
  type Opened,
  theDay,
} from "./support/dom.tsx";
import { toReviewStep } from "./support/review.ts";

useApp();

/** Last month: all of it is over, so the days these tests write on are never ahead whatever day they run. */
const month = shiftMonth(monthOf(todayOf()), -1);
const day = (n: number) => `${month}-${String(n).padStart(2, "0")}`;
const dayPage = (date: string) => `/day/${date}`;
/** The look back of a day: its feeling, its diary and its photos are written there. */
const reviewPage = (date: string) => `/day/${date}/review`;
const feeling = DEFAULT_EMOTIONS[0];
if (feeling === undefined) throw new Error("the emotions everyone starts with are not there");

/** What the cell of a day says it holds: the parts of its name after the date. */
const partsOf = async (date: string): Promise<ReadonlyArray<string>> => {
  const cell = await screen.findByRole("button", {
    name: new RegExp(`^${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`),
  });
  return (cell.getAttribute("aria-label") ?? "").split(", ").slice(1);
};

/**
 * Whether the cell shows the day as one that was recorded: a feeling, a photo, a routine sticker, a bonus sticker, or a
 * plan done. A plan that is only 안함 does not (`일정 1개` is plans, not a record).
 */
const showsRecord = (parts: ReadonlyArray<string>): boolean =>
  parts.some(
    (part) =>
      part.startsWith("감정 ") ||
      part === m.calendar_cell_photo() ||
      part.startsWith("루틴 스티커") ||
      part.startsWith("보너스 스티커") ||
      part.startsWith("해낸 일정"),
  );

/** A plan done on its day: an appointment, the kind a cell draws (a to-do has no place in a cell, D108). */
const planOn = (on: string, title: string): PlanItemState => {
  const id = newId("itm");
  return {
    id,
    title,
    category: "appointment",
    placement: { kind: "date", on },
    outcome: "done",
    doneOn: on,
    chainRoot: id,
    chainRootOn: on,
  } as PlanItemState;
};

const photoOn = (on: string): PhotoState => ({ id: newId("pho"), day: on, order: 1 });

/** An account whose last month holds only what `put` writes in it: no plans, no repeats, no stickers, nothing on any day. */
const lastMonthHolds = (put: (state: MockState) => void) =>
  serverIs({
    seed: (state) => {
      state.items = state.items.filter(
        (item) => item.placement.kind !== "date" || monthOf(item.placement.on) !== month,
      );
      state.series = [];
      state.routine.stickers = state.routine.stickers.filter(
        (sticker) => monthOf(sticker.on) !== month,
      );
      state.record.days = state.record.days.filter((each) => monthOf(each.day) !== month);
      state.record.photos = state.record.photos.filter((each) => monthOf(each.day) !== month);
      put(state);
    },
  });

const withPhoto = (state: MockState, on: string) => {
  const photo = photoOn(on);
  state.record.photos.push(photo);
  state.record.uploads.push(photo.id);
};

/** The calendar tab, on the month of the days these tests write on: a day opened by its address has no month behind it, so it opens this month. */
const closeDay = async (user: Opened["user"]) => {
  // the look back is a page over the tabs: its `×` closes it, and the day is behind it
  const [close] = screen.queryAllByRole("button", { name: m.common_close() });
  if (close !== undefined) {
    await user.click(close);
    await waitFor(() => expect(window.location.pathname).not.toMatch(/\/review$/));
  }
  await user.click(screen.getByRole("link", { name: m.common_tab_calendar() }));
  await waitFor(() => expect(screen.queryByRole("main", { name: /월 \d+일 .요일$/ })).toBeNull());
  const head = await screen.findByRole("heading", { level: 1 });
  if (head.getAttribute("aria-label") !== formatMonthTitle(month))
    await user.click(await screen.findByRole("button", { name: m.common_prev_month() }));
};

/** On the open day page: the feeling that was chosen is pressed again, which takes it off. */
const takeFeelingOff = async (user: Opened["user"]) => {
  await toReviewStep(user, "mood");
  await user.click(await screen.findByRole("button", { name: m.record_unchoose() }));
};

const noWriteWaits = () =>
  waitFor(async () => expect(await waitingWrites()).toEqual([]), { timeout: 5000 });

describe("record.empty.06: the feeling is taken off a day that has more", () => {
  test("record.empty.06: the day keeps its photo, so its cell still shows a recorded day, with the feeling gone from it", async () => {
    const date = day(10);
    lastMonthHolds((state) => {
      state.record.days.push({ day: date, mood: feeling.id });
      withPhoto(state, date);
    });
    const { user } = await openApp(`/calendar?m=${month}`);
    const moodPart = m.calendar_cell_mood({ name: feeling.name });
    // the month is read: the cell holds the feeling and the photo
    await waitFor(async () =>
      expect(await partsOf(date)).toEqual(
        expect.arrayContaining([moodPart, m.calendar_cell_photo()]),
      ),
    );
    await user.click(
      await screen.findByRole("button", { name: new RegExp(`^${Number(month.slice(5))}월 10일`) }),
    );
    await user.click(await screen.findByRole("button", { name: /돌아보기$/ }));
    await takeFeelingOff(user);
    await noWriteWaits();
    await closeDay(user);
    await waitFor(async () => expect(await partsOf(date)).toContain(m.calendar_cell_photo()));
    const parts = await partsOf(date);
    expect(parts).not.toContain(moodPart);
    expect(showsRecord(parts)).toBe(true);
  });
});

describe("record.empty.07: the server does not take the feeling off", () => {
  test("record.empty.07: the feeling comes back on the day and its cell, and the refused write is kept", async () => {
    const date = day(11);
    lastMonthHolds((state) => {
      state.record.days.push({ day: date, mood: feeling.id });
    });
    const { user } = await openApp(reviewPage(date));
    serverDoes("reject");
    await takeFeelingOff(user);
    await waitFor(async () => expect(await refusedWrites()).toHaveLength(1), { timeout: 5000 });
    expect(await waitingWrites()).toEqual([]);
    await closeDay(user);
    await waitFor(async () =>
      expect(await partsOf(date)).toContain(m.calendar_cell_mood({ name: feeling.name })),
    );
    const parts = await partsOf(date);
    expect(showsRecord(parts)).toBe(true);
  });
});

describe("record.empty.08: the diary is emptied on a day that has a photo", () => {
  test("record.empty.08: the day is still a recorded day: its cell shows the photo and the day still has its card among the photos and diaries", async () => {
    const date = day(12);
    lastMonthHolds((state) => {
      state.record.days.push({ day: date, diary: "하루 종일 사진을 찍었다." });
      withPhoto(state, date);
    });
    const { user } = await openApp(reviewPage(date));
    await toReviewStep(user, "diary");
    const diary = await screen.findByRole("textbox", { name: m.record_diary_label() });
    expect((diary as HTMLTextAreaElement).value).not.toBe("");
    await user.clear(diary);
    await noWriteWaits();
    await closeDay(user);
    expect(showsRecord(await partsOf(date))).toBe(true);
    await openApp(`/album?m=${month}`);
    expect(
      await screen.findByRole("button", {
        name: m.growth_moments_open({ date: formatShortWeekday(date) }),
      }),
    ).toBeTruthy();
  });
});

/** A day with a plan that was done, and a routine sticker if `sticker`. */
const dayWithPlanDone = (date: string, sticker: boolean) =>
  lastMonthHolds((state) => {
    state.items.push(planOn(date, "치과 가기"));
    const [routine] = state.routine.routines;
    if (routine === undefined || !sticker) return;
    // the routine was there before that day, whatever day the test runs
    const there = {
      ...routine,
      createdOn: day(1),
      dayRules: routine.dayRules.map((rule) => ({ ...rule, from: day(1) })),
    };
    state.routine.routines = state.routine.routines.map((each) =>
      each.id === routine.id ? there : each,
    );
    state.routine.stickers.push({
      id: newId("stk"),
      routineId: routine.id,
      on: date,
    });
  });

const turnPlanBack = async (user: Opened["user"]) => {
  const page = await theDay();
  await user.click(await within(page).findByLabelText(m.day_row_done({ title: "치과 가기" })));
};

describe("record.empty.09: the plan is turned back on a day that has a sticker", () => {
  test("record.empty.09: the day is still a recorded day by its routine sticker, though no plan of it is done", async () => {
    const date = day(13);
    dayWithPlanDone(date, true);
    const { user } = await openApp(dayPage(date));
    await turnPlanBack(user);
    await within(await theDay()).findByLabelText(m.day_row_open({ title: "치과 가기" }));
    await noWriteWaits();
    await closeDay(user);
    const parts = await partsOf(date);
    expect(parts).toContain("일정 1개");
    expect(parts).not.toContain(m.calendar_cell_done({ count: 1 }));
    expect(parts).toContain(m.calendar_cell_routine({ count: 1 }));
    expect(showsRecord(parts)).toBe(true);
  });
});

describe("record.empty.10: the server does not turn the plan back", () => {
  test("record.empty.10: the plan is done again on the day and its cell is a recorded day, and the refused write is kept", async () => {
    const date = day(14);
    dayWithPlanDone(date, false);
    const { user } = await openApp(dayPage(date));
    await within(await theDay()).findByLabelText(m.day_row_done({ title: "치과 가기" }));
    serverDoes("reject");
    await turnPlanBack(user);
    await waitFor(async () => expect(await refusedWrites()).toHaveLength(1), { timeout: 5000 });
    expect(
      await within(await theDay()).findByLabelText(m.day_row_done({ title: "치과 가기" })),
    ).toBeTruthy();
    await closeDay(user);
    const parts = await partsOf(date);
    expect(parts).toContain("일정 1개");
    expect(parts).toContain(m.calendar_cell_done({ count: 1 }));
    expect(showsRecord(parts)).toBe(true);
  });
});
