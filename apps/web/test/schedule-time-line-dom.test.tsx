// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import {
  mockState,
  openApp,
  screen,
  settle,
  untilSettled,
  useApp,
  waitFor,
  waitingWrites,
  within,
  theDay,
} from "./support/dom.tsx";

useApp();

const today = todayOf();
const TITLES = ["우유 사기", "세탁소 가기", "전화하기"] as const;

/** Today's day page, opened by its address, and its field of `일정 추가`. */
const openToday = async () => {
  const { user } = await openApp(`/day/${today}`);
  const day = await theDay();
  const field = (await within(day).findByRole("textbox", {
    name: m.day_add(),
  })) as HTMLInputElement;
  return { user, day, field };
};

describe("schedule.time-web.01: three titles and three Enters make three lines", () => {
  test("schedule.time-web.01: each line is an all-day plan at the end of the plans with no time, the field is empty again and keeps the focus", async () => {
    const { user, day, field } = await openToday();
    const list = within(day).getAllByRole("list")[0] as HTMLElement;
    const before = within(list).getAllByRole("listitem").length;
    await user.click(field);
    for (const title of TITLES) {
      await user.type(field, `${title}{Enter}`);
      expect(await within(day).findByText(title)).toBeTruthy();
      // the field is empty at once, and it is still the field the keyboard is in
      expect(field.value).toBe("");
      expect(document.activeElement).toBe(field);
    }
    const lines = within(list).getAllByRole("listitem");
    expect(lines.length).toBe(before + TITLES.length);
    // in the order they were written, after the plans that were there (the bonus line of a plan done early is the last)
    const at = TITLES.map((title) => lines.findIndex((line) => line.textContent?.includes(title)));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at.every((index) => index >= 0)).toBe(true);
    await untilSettled();
    const written = mockState().items.filter((item) =>
      (TITLES as ReadonlyArray<string>).includes(item.title),
    );
    expect(written.map((item) => item.title).toSorted()).toEqual([...TITLES].toSorted());
    for (const item of written) {
      expect(item.placement).toEqual({ kind: "date", on: today });
      expect(item.when).toBeUndefined();
      expect(item.memo).toBeUndefined();
    }
  });
});

describe("schedule.time-web.02: an empty title and Enter do nothing", () => {
  test("schedule.time-web.02: no write, no line, no sentence about the title; blanks are the same as nothing", async () => {
    const { user, day, field } = await openToday();
    const list = within(day).getAllByRole("list")[0] as HTMLElement;
    const before = within(list).getAllByRole("listitem").length;
    const head = mockState().head;
    await user.click(field);
    await user.keyboard("{Enter}");
    await user.type(field, "   {Enter}");
    await settle();
    expect(within(list).getAllByRole("listitem").length).toBe(before);
    expect(await waitingWrites()).toEqual([]);
    expect(mockState().head).toBe(head);
    expect(screen.queryByText(m.errors_title_required())).toBeNull();
    expect(within(day).queryAllByRole("alert")).toEqual([]);
    expect(document.activeElement).toBe(field);
  });
});

describe("schedule.time-web.11: 자세히 opens the page of a plan with the title that was being typed", () => {
  test("schedule.time-web.11: the page has the title, says it is what was typed, and the line is empty when the day is back", async () => {
    const { user, day, field } = await openToday();
    await user.type(field, "독서 모임");
    await user.click(within(day).getByRole("button", { name: m.day_details() }));
    const title = (await screen.findByRole("textbox", {
      name: m.day_title_label(),
    })) as HTMLInputElement;
    expect(title.value).toBe("독서 모임");
    expect(window.location.pathname).toBe(`/day/${today}/new`);
    expect(await screen.findByText(m.common_draft_restored())).toBeTruthy();
    // nothing was written by pressing it
    expect(await waitingWrites()).toEqual([]);
    // leaving without saving: the line of the day is empty, and the title is still on the page when it is opened again
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await waitFor(() => expect(window.location.pathname).toBe(`/day/${today}`));
    const again = (await within(await theDay()).findByRole("textbox", {
      name: m.day_add(),
    })) as HTMLInputElement;
    expect(again.value).toBe("");
  });
});
