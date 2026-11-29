// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { newId } from "~/shared/lib/ids.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import {
  goTo,
  mockState,
  openApp,
  screen,
  theDay,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { changeOfRecord, rememberedName, rememberReadNames } from "~/shared/outbox/index.ts";
import { deviceOf } from "./support/device-store.ts";
import { said, slotButton } from "./support/status.ts";

useApp();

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

describe("app.rejected.13: a refused record says what it was about and what it was going to do", () => {
  test("app.rejected.13: a time changed on a plan is told with the plan's name and `시간 바꾸기`, in words with nothing of a line or a server", async () => {
    await openApp(`/day/${todayOf()}`);
    const plan = mockState().items.find((item) => item.title === "방 정리");
    if (plan === undefined) throw new Error("the seed has no 방 정리");
    await within(await theDay()).findByText("방 정리");
    await refuse(
      "plan-items.update",
      { id: plan.id, when: { kind: "timed", start: "10:00", end: "11:00" } },
      "PLAN_ITEM_NOT_FOUND",
    );
    await goTo("/rejected");
    expect(await screen.findByText("방 정리")).toBeTruthy();
    expect(screen.getByText(m.rejected_change({ what: m.rejected_changed_time() }))).toBeTruthy();
    expect(screen.getByText(m.errors_gone())).toBeTruthy();
    expect(m.errors_gone()).not.toMatch(/줄|서버/);
    expect(m.rejected_delete_detail()).not.toMatch(/서버/);
    expect(m.rejected_delete()).toBe("이 기록 치우기");
  });

  test("app.rejected.13: the name of a plan that was read is kept when the read no longer has it", () => {
    const id = newId("itm");
    rememberReadNames("plan-items.list", { items: [{ id, title: "산책" }] });
    rememberReadNames("plan-items.list", { items: [] });
    expect(rememberedName(id)).toBe("산책");
  });

  test("app.rejected.13: what a change was going to change is said by its members, and a write that is no change says nothing", () => {
    expect(
      changeOfRecord({ operation: "plan-items.update", input: { id: "a", title: "x", memo: "y" } }),
    ).toBe(
      m.rejected_change({ what: `${m.rejected_changed_title()}, ${m.rejected_changed_memo()}` }),
    );
    expect(
      changeOfRecord({ operation: "plan-items.complete", input: { id: "a" } }),
    ).toBeUndefined();
  });
});

describe("app.rejected.14: the red warning in the head is for the first time", () => {
  test("app.rejected.14: a refused record is red in the head until its list was opened, and then the head keeps the mark without the red until something newer is refused", async () => {
    await refuse(
      "plan-items.complete",
      { id: newId("itm"), today: todayOf() },
      "PLAN_ITEM_NOT_FOUND",
    );
    await openApp("/settings");
    const first = await slotButton(said(m.sync_rejected({ count: 1 })));
    expect(first.outerHTML).toMatch(/bg-error/);

    await openApp("/rejected");
    await screen.findByRole("heading", { name: m.rejected_rejected_title({ count: 1 }) });
    await openApp("/settings");
    const quiet = await slotButton(said(m.sync_rejected({ count: 1 })));
    expect(quiet.outerHTML).not.toMatch(/bg-error/);
    // a newer one is red again
    await refuse(
      "plan-items.reopen",
      { id: newId("itm"), today: todayOf() },
      "PLAN_ITEM_NOT_FOUND",
    );
    await openApp("/settings");
    await waitFor(async () =>
      expect((await slotButton(said(m.sync_rejected({ count: 2 })))).outerHTML).toMatch(/bg-error/),
    );
  });
});
