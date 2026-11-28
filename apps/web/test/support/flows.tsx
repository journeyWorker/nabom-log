/**
 * What a person does on the screens that several tests repeat: open today's day from the calendar, add a plan, turn
 * one into 함. Each presses and reads by role and name, as the person does; the test says what it expects.
 */
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { theDay } from "./dom.tsx";
import { cutConnection, openApp, screen, waitUntilSaved, within, type Opened } from "./dom.tsx";

type User = Opened["user"];

/** The calendar's cell of today: its name starts with 오늘. */
export const todayCell = (): Promise<HTMLElement> =>
  screen.findByRole("button", { name: new RegExp(`^${m.calendar_cell_today()}, `) });

/** Today's day page, opened from the calendar. */
export const openToday = async (user: User): Promise<HTMLElement> => {
  await user.click(await todayCell());
  return theDay();
};

/** On the open day page: a title in the line of 일정 추가 and Enter; the line is on the day, and the field is empty again. */
export const addPlan = async (user: User, title: string): Promise<void> => {
  const day = await theDay();
  await user.type(
    await within(day).findByRole("textbox", { name: m.day_add() }),
    `${title}{Enter}`,
  );
  await within(await theDay()).findByText(title);
};

/** On the open day page: the plan that is 안함 becomes 함. */
export const completePlan = async (user: User, title: string): Promise<void> => {
  const day = await theDay();
  await user.click(await within(day).findByLabelText(m.day_row_open({ title })));
  await within(await theDay()).findByLabelText(m.day_row_done({ title }));
};

/**
 * The person has used the app with a connection (the device knows whose it is, and keeps the calendar and the day it
 * read); the app is closed, and the connection is gone.
 */
export const seenThenCutOff = async (title: string): Promise<void> => {
  const today = todayOf();
  const { user } = await openApp(`/day/${today}`);
  await within(await theDay()).findByText(title);
  await user.click(screen.getByRole("link", { name: m.common_tab_calendar() }));
  await todayCell();
  await waitUntilSaved(title);
  cutConnection();
};
