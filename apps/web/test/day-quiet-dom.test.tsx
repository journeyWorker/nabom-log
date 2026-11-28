// @vitest-environment jsdom
/**
 * Two things a day's page does not say in words. A day that has not come has the date above it to say so: its sections
 * keep their names and have no sentence about it. And a write that waits with no connection is said in a place the
 * routine section's head holds all the time, so saying it moves nothing under it. jsdom draws no layout, so what is
 * proved here is the place in the tree (before and after, the same line, the same neighbours, no height of its own);
 * the positions on a real page are measured in a browser.
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { goOffline, openApp, useApp, waitFor, within, theDay } from "./support/dom.tsx";

useApp();

const today = todayOf();
const dayPage = (date: string) => `/day/${date}`;

describe("a day that has not come", () => {
  test("its sections keep their names and say nothing about the day not having come, and nothing in them takes a press", async () => {
    const ahead = addDays(today, 5);
    await openApp(dayPage(ahead));
    const day = await theDay();
    for (const name of [m.record_section_mood(), m.routine_section(), m.record_section_diary()])
      expect(await within(day).findByRole("heading", { name }), name).toBeTruthy();
    // the routine rows are read and are dotted places that cannot be pressed
    const row = await within(day).findByRole("button", {
      name: m.routine_row_open({ name: "책 읽기" }),
    });
    expect(row.hasAttribute("disabled")).toBe(true);
    expect(day.textContent).not.toMatch(/아직 오지 않은/);
    expect(day.textContent).not.toMatch(/남길 수 없/);
    // no faces to choose, no line to write, no photo to add, no diary to write: the one field is the plan's own line, which a day to come has too
    expect(
      within(day)
        .getAllByRole("textbox")
        .map((box) => box.getAttribute("placeholder")),
    ).toEqual([m.day_add()]);
    expect(within(day).queryByRole("button", { name: m.record_photo_add() })).toBeNull();
  });
});

describe("the routine section while a write waits with no connection", () => {
  test("the words are in the head's line, which holds their place before and after, and no line is added under the rows", async () => {
    goOffline();
    const { user } = await openApp(dayPage(today));
    const day = await theDay();
    const heading = await within(day).findByRole("heading", { name: m.routine_section() });
    const head = heading.parentElement as HTMLElement;
    const section = head.parentElement as HTMLElement;
    const status = within(head).getByRole("status");
    const before = {
      head: [...head.children],
      sections: [...section.children],
      statusClasses: status.className,
    };
    expect(status.textContent).toBe("");
    expect(within(day).queryByText(m.record_unsent())).toBeNull();

    await user.click(
      await within(day).findByRole("button", { name: m.routine_row_open({ name: "책 읽기" }) }),
    );
    await waitFor(() => expect(within(day).getByText(m.record_unsent())).toBeTruthy());

    // the same status, in the same line, among the same neighbours; the section has gained no child
    expect(within(head).getByText(m.record_unsent())).toBe(status);
    expect([...head.children]).toEqual(before.head);
    expect([...section.children]).toEqual(before.sections);
    expect(status.className).toBe(before.statusClasses);
    // it is no block of its own: it takes the room left in the line and has no height or margin to push with
    expect(status.className).toContain("flex-1");
    expect(status.className).not.toMatch(/(^|\s)(h-|min-h-|m[tby]?-|p[tby]?-)/);
  });
});
