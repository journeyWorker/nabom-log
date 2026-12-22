// @vitest-environment jsdom
/**
 * The third stage of the Avara redesign as the person meets it: the order of 루틴 관리 and 감정 관리 changed from the
 * keyboard alone and kept when the screen is opened again (F7), the album's wall of days in the order of the days and
 * its piles that open the day's photos large (F9), and a photo going up showing how far it has gone (F9).
 */
import type { PhotoState } from "@nabom/domain";
import type { UserEvent } from "@testing-library/user-event";
import { act } from "react";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday, monthOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  mockState,
  openApp,
  screen,
  serverIs,
  serverTakesTime,
  settle,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";

useApp();

/** The names of a list's rows the person orders, as they stand. */
const rowNames = (): ReadonlyArray<string> =>
  [...document.querySelectorAll("[data-slot=reorder-row]")].map(
    (row) => row.querySelector("[data-slot=item] span span")?.textContent ?? "",
  );

/** Presses Enter on the button named `name` that the focus is on, as the keyboard does. */
const pressFocused = async (user: UserEvent, name: string): Promise<void> => {
  await settle(100);
  const button = screen.getByRole("button", { name });
  act(() => button.focus());
  expect(document.activeElement).toBe(button);
  await user.keyboard("{Enter}");
};

describe("app.design.79: the order of 루틴 관리 and 감정 관리 is changed with the keyboard alone and kept", () => {
  test("app.design.79: 아래로 pressed twice from the keyboard puts the first routine third, and the screen opened again has it there; the same for an emotion", async () => {
    serverIs();
    const { user } = await openApp("/routines");
    await waitFor(() => expect(rowNames().length).toBeGreaterThanOrEqual(3));
    const [first, second, third] = rowNames();
    if (first === undefined || second === undefined || third === undefined)
      throw new Error("three routines");
    await pressFocused(user, m.common_order_down({ name: first }));
    await pressFocused(user, m.common_order_down({ name: first }));
    await waitFor(() => expect(rowNames().slice(0, 3)).toEqual([second, third, first]));
    await settle(300);
    const kept = mockState()
      .routine.routines.filter((each) => each.archivedFrom === undefined)
      .toSorted((a, b) => a.order - b.order)
      .map((each) => each.name);
    expect(kept.slice(0, 3)).toEqual([second, third, first]);
    await openApp("/routines");
    await waitFor(() => expect(rowNames().slice(0, 3)).toEqual([second, third, first]));

    const moods = await openApp("/moods");
    await waitFor(() => expect(rowNames().length).toBeGreaterThanOrEqual(3));
    const [glad, next, after] = rowNames();
    if (glad === undefined || next === undefined || after === undefined)
      throw new Error("three emotions");
    await pressFocused(moods.user, m.common_order_down({ name: glad }));
    /* the row is the second now: its 위로 is there, and the focus is still on its 아래로 */
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: m.common_order_down({ name: glad }) }),
    );
    await pressFocused(moods.user, m.common_order_down({ name: glad }));
    await waitFor(() => expect(rowNames().slice(0, 3)).toEqual([next, after, glad]));
    await settle(300);
    await openApp("/moods");
    await waitFor(() => expect(rowNames().slice(0, 3)).toEqual([next, after, glad]));
  }, 30_000);

  test("app.design.79: a row carried to the top by the keyboard keeps the focus on its 아래로, its 위로 gone", async () => {
    serverIs();
    const { user } = await openApp("/routines");
    await waitFor(() => expect(rowNames().length).toBeGreaterThanOrEqual(2));
    const [, second] = rowNames();
    if (second === undefined) throw new Error("two routines");
    await pressFocused(user, m.common_order_up({ name: second }));
    await waitFor(() => expect(rowNames()[0]).toBe(second));
    expect(screen.queryByRole("button", { name: m.common_order_up({ name: second }) })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: m.common_order_down({ name: second }) }),
    );
  }, 30_000);
});

const MONTH = shiftMonth(monthOf(todayOf()), -1);
const THREE = `${MONTH}-17`;
const ONE = `${MONTH}-10`;
const WORDS = `${MONTH}-20`;

const withDays = (): void => {
  serverIs({
    seed: (state) => {
      const photo = (day: string, order: number): PhotoState => ({ id: newId("pho"), day, order });
      state.record.days = [
        { day: WORDS, diary: "공원에서 산책" },
        { day: THREE, line: "책 고른 날" },
        { day: ONE, line: "비 온 날" },
      ] as never;
      const photos = [photo(THREE, 1), photo(THREE, 2), photo(THREE, 3), photo(ONE, 1)];
      state.record.photos = photos;
      state.record.uploads = photos.map((each) => each.id);
    },
  });
};

describe("app.design.81: a day's pile opens its photos large, and a slide or ‹ › goes to the next", () => {
  test("app.design.81: the day of three photos shows the third after 다음 사진 twice, and the day of one photo has no way to another", async () => {
    withDays();
    const { user } = await openApp(`/album?m=${MONTH}`);
    await user.click(
      await screen.findByRole("button", {
        name: m.growth_moments_photos({ date: formatShortWeekday(THREE) }),
      }),
    );
    const viewer = await screen.findByRole("dialog", { name: m.record_photo_viewer() });
    await waitFor(() =>
      expect(viewer.textContent).toContain(m.record_photo_position({ n: 1, total: 3 })),
    );
    expect(screen.queryByRole("button", { name: m.record_photo_prev() })).toBeNull();
    await user.click(screen.getByRole("button", { name: m.record_photo_next() }));
    await user.click(screen.getByRole("button", { name: m.record_photo_next() }));
    expect(viewer.textContent).toContain(m.record_photo_position({ n: 3, total: 3 }));
    /* the last one: there is no further */
    expect(screen.queryByRole("button", { name: m.record_photo_next() })).toBeNull();
    await user.keyboard("{ArrowLeft}");
    expect(viewer.textContent).toContain(m.record_photo_position({ n: 2, total: 3 }));
    await user.click(screen.getByRole("button", { name: m.common_close() }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user.click(
      screen.getByRole("button", {
        name: m.growth_moments_photos({ date: formatShortWeekday(ONE) }),
      }),
    );
    const single = await screen.findByRole("dialog", { name: m.record_photo_viewer() });
    await settle(200);
    expect(screen.queryByRole("button", { name: m.record_photo_next() })).toBeNull();
    expect(screen.queryByRole("button", { name: m.record_photo_prev() })).toBeNull();
    expect(single.textContent).not.toContain(m.record_photo_position({ n: 1, total: 1 }));
  }, 30_000);

  test("app.design.81: a press on a pile brings the viewer in, the first time for each day, not in one frame", async () => {
    withDays();
    const { user } = await openApp(`/album?m=${MONTH}`);
    for (const day of [THREE, ONE]) {
      await user.click(
        await screen.findByRole("button", {
          name: m.growth_moments_photos({ date: formatShortWeekday(day) }),
        }),
      );
      const viewer = await screen.findByRole("dialog", { name: m.record_photo_viewer() });
      expect(viewer.classList).not.toContain("animate-none");
      expect(viewer.classList).toContain("data-[state=open]:animate-in");
      await user.click(within(viewer).getByRole("button", { name: m.common_close() }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }
  }, 30_000);
});

const FIVE = `${MONTH}-24`;
/** The name of any small picture of the viewer's strip (`사진 2 크게 보기`). */
const THUMB = new RegExp(`^${m.record_photo_open({ n: 0 }).replace("0", "\\d")}$`);

describe("app.design.84: a day of five photos is counted five from the first frame, before its photos are read", () => {
  test("app.design.84: the pile of three and +2 opens at 1 of 5 with five places, the ones not read yet wait in their size, and the read changes no number", async () => {
    serverIs({
      seed: (state) => {
        const photos = [1, 2, 3, 4, 5].map((order): PhotoState => ({
          id: newId("pho"),
          day: FIVE,
          order,
        }));
        state.record.days = [{ day: FIVE, line: "다섯 장 찍은 날" }] as never;
        state.record.photos = photos;
        state.record.uploads = photos.map((each) => each.id);
      },
    });
    const { user } = await openApp(`/album?m=${MONTH}`);
    const pile = await screen.findByRole("button", {
      name: m.growth_moments_photos({ date: formatShortWeekday(FIVE) }),
    });
    /* the tag on the pile says what the two are */
    expect(pile.textContent).toContain("+2장");
    /* the day's photos answer late: what the viewer draws before is watched */
    serverTakesTime(1500);
    await user.click(pile);
    const viewer = await screen.findByRole("dialog", { name: m.record_photo_viewer() });
    expect(viewer.textContent).toContain(m.record_photo_position({ n: 1, total: 5 }));
    expect(within(viewer).getAllByRole("button", { name: THUMB })).toHaveLength(5);
    /* the two the card has not are places that wait */
    expect(within(viewer).getAllByRole("img", { name: m.common_loading() }).length).toBeGreaterThan(
      0,
    );
    await user.click(within(viewer).getByRole("button", { name: m.record_photo_next() }));
    await user.click(within(viewer).getByRole("button", { name: m.record_photo_next() }));
    await user.click(within(viewer).getByRole("button", { name: m.record_photo_next() }));
    expect(viewer.textContent).toContain(m.record_photo_position({ n: 4, total: 5 }));
    /* the read answers: the places are photos, and the number and the place shown are the same */
    await waitFor(
      () =>
        expect(within(viewer).queryAllByRole("img", { name: m.common_loading() })).toHaveLength(0),
      { timeout: 5000 },
    );
    expect(viewer.textContent).toContain(m.record_photo_position({ n: 4, total: 5 }));
    expect(within(viewer).getAllByRole("button", { name: THUMB })).toHaveLength(5);
  }, 30_000);
});

describe("app.design.82: the album's wall reads its days along the rows, the latest first, and a photo going up shows how far it has gone", () => {
  test("app.design.82: the bricks are in the order of the days in a grid placed along its rows, not columns that run down", async () => {
    withDays();
    await openApp(`/album?m=${MONTH}`);
    const wall = await waitFor(() => {
      const found = document.querySelector<HTMLElement>("[data-slot=masonry-grid]");
      if (found === null || found.children.length !== 3) throw new Error("the wall is not drawn");
      return found;
    });
    expect([...wall.children].map((cell) => cell.textContent)).toEqual([
      expect.stringContaining(formatShortWeekday(WORDS)),
      expect.stringContaining(formatShortWeekday(THREE)),
      expect.stringContaining(formatShortWeekday(ONE)),
    ]);
    expect(wall.className).toContain("grid-cols-2");
    expect(wall.className).not.toMatch(/columns-/);
  }, 30_000);
});
