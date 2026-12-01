// @vitest-environment jsdom
/**
 * Where the focus goes when a question is closed (QA 2026.12.02-2 P3-3). A layer gives the focus back to what had it
 * when it opened, for the person who works with the keyboard. When that is a field and the layer was closed with no key
 * (a press, the phone's back), the focus is not put back there: focusing a field raises the soft keyboard, which the
 * person had put down (the first back of the write screen) and did not ask for again.
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import {
  device,
  goTo,
  mockState,
  openApp,
  screen,
  settle,
  theDay,
  useApp,
  waitFor,
} from "./support/dom.tsx";

useApp();

const TITLE = "방 정리";

/** The plan's page with a change typed in it, the focus in the title, and `저장하지 않고 나갈까요?` asked by the browser's back. */
const askedFromTheField = async () => {
  device.viewport(390, 844);
  const item = mockState().items.find((each) => each.title === TITLE);
  if (item === undefined) throw new Error("the plan the test edits is not in the seed");
  const { user } = await openApp(`/day/${todayOf()}`);
  await theDay();
  await goTo(`/day/${todayOf()}/items/${item.id}`);
  const field = (await screen.findByRole("textbox", {
    name: m.day_title_label(),
  })) as HTMLInputElement;
  await user.type(field, "!");
  expect(document.activeElement).toBe(field);
  window.history.back();
  await screen.findByRole("alertdialog", { name: m.common_leave_title() });
  return { user, field };
};

describe("app.back.32: the focus when the question of leaving is closed", () => {
  test("app.back.32: closed by a press, the focus is not put back in the title (no keyboard comes up); closed by Esc, it is", async () => {
    const pressed = await askedFromTheField();
    await pressed.user.click(screen.getByRole("button", { name: m.common_leave_stay() }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await settle(300);
    expect(document.activeElement).not.toBe(pressed.field);
    expect(pressed.field.value).toBe(`${TITLE}!`);

    // with the keyboard (Esc) it is the field again: a person who has no pointer is where they were
    pressed.field.focus();
    window.history.back();
    await screen.findByRole("alertdialog", { name: m.common_leave_title() });
    await pressed.user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(pressed.field));
  });
});
