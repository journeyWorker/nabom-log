// @vitest-environment jsdom
/**
 * Two things a day's page does not say in words. A day that has not come has the date above it to say so: its line of
 * routines keeps its name and has no sentence about it, and the look back is not behind a door there. And a write that
 * waits with no connection is said under the routines' line, once the press that made it has been made.
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { goOffline, openApp, useApp, waitFor, within, theDay } from "./support/dom.tsx";

useApp();

const today = todayOf();
const dayPage = (date: string) => `/day/${date}`;

describe("a day that has not come", () => {
  test("its routines are dotted places that cannot be pressed, nothing says the day has not come, and there is no door to the look back", async () => {
    const ahead = addDays(today, 5);
    await openApp(dayPage(ahead));
    const day = await theDay();
    expect(await within(day).findByRole("button", { name: m.routine_section() })).toBeTruthy();
    const row = await within(day).findByRole("button", {
      name: m.routine_row_open({ name: "책 읽기" }),
    });
    expect(row.hasAttribute("disabled")).toBe(true);
    expect(day.textContent).not.toMatch(/아직 오지 않은/);
    expect(day.textContent).not.toMatch(/남길 수 없/);
    expect(within(day).queryByRole("button", { name: m.day_face_add() })).toBeNull();
    // the sections of the look back are not on the day: the one field is the plan's own line
    expect(
      within(day)
        .getAllByRole("textbox")
        .map((box) => box.getAttribute("placeholder")),
    ).toEqual([m.day_add()]);
  });
});

describe("the routines' line while a write waits with no connection", () => {
  test("the words come under the line when the press is made, and the circles stay", async () => {
    goOffline();
    const { user } = await openApp(dayPage(today));
    const day = await theDay();
    const open = await within(day).findByRole("button", {
      name: m.routine_row_open({ name: "책 읽기" }),
    });
    expect(within(day).queryByText(m.record_unsent())).toBeNull();
    await user.click(open);
    await waitFor(() => expect(within(day).getByText(m.record_unsent())).toBeTruthy());
    expect(
      within(day).getByRole("button", { name: m.routine_row_done({ name: "책 읽기" }) }),
    ).toBeTruthy();
  });
});
