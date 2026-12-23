// @vitest-environment jsdom
/**
 * The day and the calendar on Avara's parts (brief avara-redesign F6): the squirrel's word is an `Alert`, what has no time
 * past the third folds in an `Accordion`, and the days that come are a timeline; and what comes late moves no line of the
 * day, nor takes a plan of the small hours off its axis. Read as a person reads it: by roles, names and words.
 */
import { vi } from "vite-plus/test";
import { expect } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  openApp,
  screen,
  serverIs,
  theDayAsDrawn,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { blocks, dayHolds, plan, scenario, daysOpenAsTimetable } from "./support/day-world.ts";

const TITLES = ["하나", "둘", "셋", "넷", "다섯"];

/** The day's lines of plans with no time that a person can reach now (a folded one is not there). */
const rowsOf = (day: HTMLElement): ReadonlyArray<HTMLElement> =>
  TITLES.flatMap(
    (title) => within(day).queryByRole("button", { name: m.day_row_open({ title }) }) ?? [],
  );

vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });

useApp();
daysOpenAsTimetable();

/** The 10th of December 2026 at the hour in Seoul (UTC+9). */
const at = (hour: number): void => {
  vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, hour - 9, 30)));
};

const todo = (title: string) => plan("2026-12-10", title, { category: "todo" });

scenario(
  "app.design.75",
  "the evening word is the squirrel's card with 적기 and ×, the plans past the third open and fold under 2개 더, and the days to come are a line of days with D-n",
  async () => {
    at(19);
    dayHolds("2026-12-10", TITLES.map(todo));
    const { user } = await openApp("/day");
    const day = await theDayAsDrawn();
    // the squirrel's word: one card with its picture, the sentence and its two answers
    const word = (await screen.findByText(m.day_evening_ask())).closest<HTMLElement>(
      "[data-slot=alert]",
    );
    if (word === null) throw new Error("the evening word is not a card");
    expect(word.querySelector("img")).not.toBeNull();
    expect(within(word).getByRole("button", { name: m.day_evening_write() })).toBeTruthy();
    expect(within(word).getByRole("button", { name: m.day_evening_skip() })).toBeTruthy();
    // three plans, and the two past them folded
    const more = await within(day).findByRole("button", { name: m.day_more_rows({ count: 2 }) });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(rowsOf(day)).toHaveLength(3);
    await user.click(more);
    const fold = within(day).getByRole("button", { name: m.common_fold() });
    expect(fold.getAttribute("aria-expanded")).toBe("true");
    expect(rowsOf(day)).toHaveLength(5);
    await user.click(fold);
    await waitFor(() => expect(rowsOf(day)).toHaveLength(3));
  },
);

scenario(
  "app.design.75",
  "the days to come open from the calendar's head as the lines of the 할 일 tab's card: each day's title over its weekday, and D-n at the end (C-7)",
  async () => {
    at(12);
    dayHolds("2026-12-12", [plan("2026-12-12", "엄마 생신", { category: "anniversary" })]);
    const { user } = await openApp("/calendar");
    await user.click(
      await screen.findByRole("button", { name: new RegExp(m.calendar_upcoming_title()) }),
    );
    const sheet = await screen.findByRole("dialog", { name: m.calendar_upcoming_title() });
    /* the row, not its 위로 and 아래로 (it can be moved past the red days of the sheet) */
    const row = within(sheet)
      .getAllByRole("button", { name: /엄마 생신/ })
      .find((button) => !button.hasAttribute("data-move"));
    expect(row?.textContent).toContain("D-2");
  },
);

scenario(
  "app.design.76",
  "a day whose reads come late moves none of its lines: the evening word that comes after is over the foot, and a plan at four in the morning stays on the axis below the evening",
  async () => {
    at(19);
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [
          plan("2026-12-10", "새벽 통화", {
            when: { kind: "timed", start: "04:00", end: "05:00" },
          }),
          todo("방 정리"),
        ] as never;
      },
    });
    await openApp("/day");
    const day = await theDayAsDrawn();
    await within(day).findByRole("button", { name: m.day_row_open({ title: "방 정리" }) });
    const word = (await screen.findByText(m.day_evening_ask())).closest("[data-slot=evening-ask]");
    // it came after the day was opened: its box is out of the flow, so nothing of the page is pushed
    expect(word?.parentElement?.className).toContain("absolute");
    // and it is the only one: there is no card of it in the flow of the page as well
    const cards = [...day.querySelectorAll("[data-slot=evening-ask]")];
    expect(cards).toHaveLength(1);
    expect(cards.every((card) => card.parentElement?.className.includes("absolute"))).toBe(true);
    // the plan of the small hours is on the axis, 22 hours below its first line of 오전 6시
    await waitFor(() => expect(blocks(day)[0]?.textContent).toContain("새벽 통화"));
    expect(blocks(day)[0]?.style.top).toBe(`${22 * 56 + 2}px`);
  },
);
