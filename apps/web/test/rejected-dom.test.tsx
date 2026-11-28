// @vitest-environment jsdom
import type { PlanItemState } from "@nabom/domain";
import { describe, expect, test } from "vite-plus/test";
import { openApp, screen, serverIs, settle, useApp, waitFor, within } from "./support/dom.tsx";
import { goToList } from "./support/status.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShort, formatShortWeekday, monthOf, todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import { deviceOf, rowsInTable } from "./support/device-store.ts";

useApp();

const today = todayOf();
const OWNER = "usr_seed001";

const refuse = (operation: string, input: object, code: string): Promise<unknown> =>
  deviceOf(OWNER).rejected.add({
    owner: OWNER,
    operation,
    input,
    code,
    message: "x",
    createdAt: Date.now(),
  });

const row = (name: string): HTMLElement => {
  const item = screen.getByText(name).closest("li");
  if (item === null) throw new Error(`no row of ${name}`);
  return item;
};

describe("app.rejected.03: deleting a refused record", () => {
  test("app.rejected.03: a refused sticker names its day and leads to it; 지우기 asks, then the row is gone and the count is one less", async () => {
    await refuse("plan-items.complete", { id: newId("itm"), today }, "PLAN_ITEM_NOT_FOUND");
    await refuse(
      "stickers.create",
      { id: newId("stk"), routineId: newId("rtn"), on: today },
      "STICKER_CONFLICT",
    );
    const { user } = await openApp("/rejected");
    const kind = await screen.findByText(m.rejected_kind_sticker_create());
    const card = kind.closest("li") as HTMLElement;
    expect(card.textContent).toContain(formatShortWeekday(today));
    expect(
      screen.getByRole("heading", { name: m.rejected_rejected_title({ count: 2 }) }),
    ).toBeTruthy();

    // the first quiet button stands on the text's own line, not 21px in from it
    const view = within(card).getByRole("button", {
      name: m.rejected_view_day({ date: formatShort(today) }),
    });
    expect(view.className).toContain("-ml-4");
    await user.click(view);
    await waitFor(() => expect(window.location.pathname).toBe(`/day/${today}`));

    await openApp("/rejected");
    const again = (await screen.findByText(m.rejected_kind_sticker_create())).closest("li");
    await user.click(
      within(again as HTMLElement).getByRole("button", { name: m.rejected_delete() }),
    );
    const asked = await screen.findByRole("alertdialog");
    await user.click(within(asked).getByRole("button", { name: m.rejected_delete() }));
    await waitFor(() => expect(screen.queryByText(m.rejected_kind_sticker_create())).toBeNull());
    expect(
      await screen.findByRole("heading", { name: m.rejected_rejected_title({ count: 1 }) }),
    ).toBeTruthy();
    expect(screen.getByText(m.rejected_kind_complete())).toBeTruthy();
    expect(await rowsInTable("rejected")).toHaveLength(1);
  });
});

describe("반영하지 못한 기록: a row can open its day and goes with a fold", () => {
  test("a refused 함으로 바꾸기 says the day of the item it was about, read from the calendar", async () => {
    const id = newId("itm");
    serverIs({
      seed: (state) => {
        state.items.push({
          id,
          title: "방 정리",
          category: "todo",
          placement: { kind: "date", on: today },
          outcome: "open",
          chainRoot: id,
          chainRootOn: today,
        } as PlanItemState);
      },
    });
    await refuse("plan-items.complete", { id, today }, "PLAN_ITEM_NOT_FOUND");
    const { user } = await openApp(`/calendar?m=${monthOf(today)}`);
    await goToList(user, m.sync_rejected({ count: 1 }));
    const kind = await screen.findByText(m.rejected_kind_complete());
    await settle();
    const card = kind.closest("li") as HTMLElement;
    expect(card.textContent).toContain("방 정리");
    expect(card.textContent).toContain(formatShortWeekday(today));
    expect(row("방 정리")).toBe(card);
  });

  test("a refused text has 글 복사 as an outline button (the card's face and a line: the acorn is for a bonus) next to 지우기 in the body's colour, not red (review ds-base C-403, C-409)", async () => {
    await refuse("days.line", { id: today, text: "오늘의 한 줄" }, "INPUT_INVALID");
    await openApp("/rejected");
    const card = (await screen.findByText("오늘의 한 줄")).closest("li") as HTMLElement;
    const copy = within(card).getByRole("button", { name: m.rejected_copy_text() });
    expect(copy.className).toContain("bg-card");
    expect(copy.className).not.toContain("bg-secondary");
    const remove = within(card).getByRole("button", { name: m.rejected_delete() });
    expect(remove.className).not.toContain("text-destructive");
  });
});
