// @vitest-environment jsdom
/**
 * The parts are Base UI's now (brief ds-base F6): three operations that go through its parts, done by a person's
 * presses on the opened app: the check of a plan's row, a sheet that opens and closes, and a question that is
 * answered. What they do is what they did on the parts before.
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import {
  mockState,
  openApp,
  screen,
  untilSettled,
  useApp,
  waitFor,
  within,
  theDay,
} from "./support/dom.tsx";

useApp();

const dayAddress = (): string => `/day/${todayOf()}`;

describe("app.design.12: what a person did before the new parts is done with them", () => {
  test("app.design.12: the row of a plan is checked from the day and the server has it done", async () => {
    const { user } = await openApp(dayAddress());
    const day = await theDay();
    await user.click(
      await within(day).findByRole("button", { name: m.day_row_open({ title: "방 정리" }) }),
    );
    await within(day).findByRole("button", { name: m.day_row_done({ title: "방 정리" }) });
    await untilSettled();
    expect(mockState().items.find((item) => item.title === "방 정리")?.outcome).toBe("done");
  });

  test("app.design.12: the sheet of 미루기 opens from a plan's detail and closes with Esc without moving the plan, and 내일 moves it", async () => {
    const placed = (): unknown =>
      mockState().items.find((item) => item.title === "엄마랑 통화")?.placement;
    const before = placed();
    const { user } = await openApp(dayAddress());
    const day = await theDay();
    await user.click(
      await within(day).findByRole("button", { name: m.day_detail({ title: "엄마랑 통화" }) }),
    );
    await user.click(await screen.findByRole("button", { name: m.day_postpone() }));
    const sheet = await screen.findByRole("dialog", { name: m.deferral_label() });
    expect(
      within(sheet).getByRole("button", { name: new RegExp(`^${m.deferral_tomorrow()}`) }),
    ).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: m.deferral_label() })).toBeNull(),
    );
    expect(placed()).toEqual(before);

    await user.click(await screen.findByRole("button", { name: m.day_postpone() }));
    await user.click(
      await screen.findByRole("button", { name: new RegExp(`^${m.deferral_tomorrow()}`) }),
    );
    await untilSettled();
    expect(
      mockState().items.some(
        (item) => item.title === "엄마랑 통화" && item.movedFrom !== undefined,
      ),
    ).toBe(true);
  });

  test("app.design.12: the question before a deletion is answered with 취소 (nothing is deleted) and then with 삭제 (the plan is gone)", async () => {
    const item = mockState().items.find((each) => each.title === "방 정리");
    if (item === undefined) throw new Error("the seed has no 방 정리");
    const { user } = await openApp(`/day/${todayOf()}/items/${item.id}`);
    await user.click(await screen.findByRole("button", { name: m.common_delete() }));
    const asked = await screen.findByRole("alertdialog");
    expect(within(asked).getByText(m.day_delete_title({ title: "방 정리" }))).toBeTruthy();
    await user.click(within(asked).getByRole("button", { name: m.common_cancel() }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(mockState().items.some((each) => each.id === item.id)).toBe(true);

    await user.click(screen.getByRole("button", { name: m.common_delete() }));
    const again = await screen.findByRole("alertdialog");
    await user.click(within(again).getByRole("button", { name: m.common_delete() }));
    await waitFor(() => expect(mockState().items.some((each) => each.id === item.id)).toBe(false), {
      timeout: 5000,
    });
  });
});
