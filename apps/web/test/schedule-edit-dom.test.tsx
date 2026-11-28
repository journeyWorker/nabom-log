// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import {
  mockState,
  openApp,
  refusedWrites,
  screen,
  serverDoes,
  useApp,
  waitFor,
  waitingWrites,
  within,
  theDay,
} from "./support/dom.tsx";
import { openStatus } from "./support/status.ts";

useApp();

const today = todayOf();
const TITLE = "방 정리";

/** The address of the detail of today's plan `TITLE`, as the server has it. */
const detailAddress = (): string => {
  const item = mockState().items.find((each) => each.title === TITLE);
  if (item === undefined) throw new Error("the plan the test edits is not in the seed");
  return `/day/${today}/items/${item.id}`;
};

describe("schedule.item.09: the title of a row is emptied and saved", () => {
  test("schedule.item.09: the reason is said over the bar, 저장 is off, the page stays, and the row and the server have what they had", async () => {
    const { user } = await openApp(detailAddress());
    const field = await screen.findByRole("textbox", { name: m.day_title_label() });
    expect((field as HTMLInputElement).value).toBe(TITLE);
    await user.clear(field);
    // 저장 is in its place and off, and the reason is said over it (the bar's own line), not under the field
    const save = (await screen.findByRole("button", {
      name: m.common_save(),
    })) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    await user.click(save);
    expect(await screen.findByText(m.errors_title_required())).toBeTruthy();
    // still on the page of the plan: the field is there, empty, and the row and the server have the title they had
    expect(
      (screen.getByRole("textbox", { name: m.day_title_label() }) as HTMLInputElement).value,
    ).toBe("");
    expect(await waitingWrites()).toEqual([]);
    expect(mockState().head).toBe(0);
    expect(mockState().items.filter((each) => each.title === TITLE)).toHaveLength(1);
    // the day shows the row unchanged
    await openApp(`/day/${today}`);
    expect(await within(await theDay()).findByText(TITLE)).toBeTruthy();
  });
});

describe("schedule.item.10: the server does not take the new title", () => {
  test("schedule.item.10: the row has its old title again, the reason is on the day, and the refused write is kept", async () => {
    const { user } = await openApp(detailAddress());
    const field = await screen.findByRole("textbox", { name: m.day_title_label() });
    serverDoes("reject");
    await user.clear(field);
    await user.type(field, "새 제목");
    await user.click(await screen.findByRole("button", { name: m.common_save() }));
    await waitFor(async () => expect(await refusedWrites()).toHaveLength(1), { timeout: 5000 });
    expect(await waitingWrites()).toEqual([]);
    expect(mockState().items.some((each) => each.title === "새 제목")).toBe(false);
    // the page left for the day: the row has its old title, and the refused record is counted
    const day = await theDay();
    expect(await within(day).findByText(TITLE)).toBeTruthy();
    expect(within(day).queryByText("새 제목")).toBeNull();
    const sheet = await openStatus(user, m.sync_rejected({ count: 1 }), day);
    expect(
      within(sheet)
        .getByRole("link", { name: new RegExp(m.sync_rejected({ count: 1 })) })
        .getAttribute("href"),
    ).toBe("/rejected");
  });
});
