// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import {
  cutConnection,
  deviceCannotReadPhotos,
  deviceReadsAgain,
  forgetSentRequests,
  goOnline,
  requestsSent,
  mockState,
  keptReadsAreOld,
  openApp,
  refusedWrites,
  restoreConnection,
  screen,
  serverBackToMock,
  serverDoes,
  serverIs,
  serverRefusesOldKeys,
  serverSaysViewerIs,
  settle,
  useApp,
  waitFor,
  waitingWrites,
  waitUntilSaved,
  within,
} from "./support/dom.tsx";
import { goToList } from "./support/status.ts";
import { clockSkips } from "./support/feedback.tsx";
import { addPlan, completePlan, openToday, todayCell } from "./support/flows.tsx";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday, todayOf } from "~/shared/lib/dates.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";
import { seedFeedback } from "../mocks/feedback/seed.ts";
import { deviceOf, rowsIn, rowsOnDevice, storeNameOf } from "./support/device-store.ts";

useApp();

const today = todayOf();
const OWNER = "usr_seed001";
const DAY = 24 * 60 * 60 * 1000;

const cardOf = (text: string): HTMLElement => {
  const card = screen.getByText(text).closest("li");
  if (card === null) throw new Error(`no record of ${text}`);
  return card;
};

describe("app.rejected.01: the records the server refused", () => {
  test("app.rejected.01: two refused plans are counted, and the list says the kind, the day, the words and a reason with no code", async () => {
    await openApp("/calendar");
    await todayCell();
    await waitUntilSaved("방 정리");
    cutConnection();
    const { user } = await openApp("/calendar");
    await openToday(user);
    await addPlan(user, "거절될 일정 1");
    await addPlan(user, "거절될 일정 2");
    // the connection is back and the server does not accept what was written
    serverDoes("reject");
    goOnline();
    // the two writes go one after the other, each a round trip: wait for the device to hold both refusals, as the
    // other tests of this file do, and only then for the line that says it
    await waitFor(async () => expect(await refusedWrites()).toHaveLength(2), { timeout: 4000 });
    await goToList(user, m.sync_rejected({ count: 2 }));

    expect(
      await screen.findByRole("heading", { name: m.rejected_rejected_title({ count: 2 }) }),
    ).toBeTruthy();
    for (const title of ["거절될 일정 1", "거절될 일정 2"]) {
      const card = cardOf(title);
      expect(card.textContent).toContain(m.rejected_kind_plan_item_create());
      expect(card.textContent).toContain(formatShortWeekday(today));
      expect(card.textContent).toContain(m.errors_item_conflict());
    }
    const page = screen.getByRole("main").textContent ?? "";
    expect(page).not.toMatch(/[A-Z]{3,}_[A-Z]|the server did not accept/);
    expect(await waitingWrites()).toHaveLength(0);
    expect(await refusedWrites()).toHaveLength(2);
  });
});

describe("app.rejected.02: sending a refused record again", () => {
  test("app.rejected.02: a report over the day's limit goes up with 다시 보내기 and leaves the list", async () => {
    serverIs({ scenario: "limit" });
    const reportsBefore = mockState().feedback.length;
    const { user } = await openApp("/feedback");
    await user.click(await screen.findByRole("radio", { name: m.feedback_kind_idea() }));
    await user.type(
      screen.getByRole("textbox", { name: m.feedback_text_label() }),
      "하루 한도에 닿은 제안",
    );
    await user.click(screen.getByRole("button", { name: m.feedback_send() }));
    // the report stays on its form with the limit said above the send, and its words are kept as a record too
    expect(
      await screen.findByText(m.feedback_too_many(), { exact: false }, { timeout: 4000 }),
    ).toBeTruthy();
    expect(screen.queryByText(m.feedback_sent_toast())).toBeNull();
    await waitFor(async () => expect(await refusedWrites()).toHaveLength(1), { timeout: 4000 });

    await openApp("/rejected");
    await screen.findByText("하루 한도에 닿은 제안");
    const card = cardOf("하루 한도에 닿은 제안");
    expect(card.textContent).toContain(m.rejected_daily_limit());
    // the day it was sent: off, with the day to wait for beside it
    const resend = within(card).getByRole("button", { name: m.rejected_resend() });
    expect(resend.hasAttribute("disabled")).toBe(true);
    expect(card.textContent).toContain(m.rejected_resend_tomorrow());
    expect(card.textContent).toContain(
      `${m.feedback_kind_idea()} · ${formatShortWeekday(todayOf())}`,
    );

    // tomorrow, on the device's clock: the button is on, and the server takes it
    clockSkips(1);
    serverDoes("default");
    await openApp("/rejected");
    const next = await screen.findByText("하루 한도에 닿은 제안");
    const again = cardOf("하루 한도에 닿은 제안");
    expect(next).toBeTruthy();
    expect(within(again).queryByText(m.rejected_resend_tomorrow())).toBeNull();
    await user.click(within(again).getByRole("button", { name: m.rejected_resend() }));
    await waitFor(() => expect(screen.queryByText("하루 한도에 닿은 제안")).toBeNull());
    await waitFor(() => expect(mockState().feedback).toHaveLength(reportsBefore + 1), {
      timeout: 4000,
    });
    expect(await refusedWrites()).toHaveLength(0);
    expect(await waitingWrites()).toHaveLength(0);
  });
});

describe("app.rejected.04: the records that wait to go", () => {
  test("app.rejected.04: three writes made with no connection are listed in the order they go, and a line leaves when it has gone up", async () => {
    await openApp("/calendar");
    await todayCell();
    await waitUntilSaved("방 정리");
    cutConnection();
    const { user } = await openApp("/calendar");
    await openToday(user);
    await addPlan(user, "첫째로 적은 일정");
    await addPlan(user, "둘째로 적은 일정");
    await completePlan(user, "방 정리");
    await goToList(user, m.sync_pending({ count: 3 }));
    await screen.findByRole("heading", { name: m.rejected_pending_title({ count: 3 }) });
    const rows = screen.getAllByRole("listitem").map((row) => row.textContent ?? "");
    expect(rows[0]).toContain("첫째로 적은 일정");
    expect(rows[1]).toContain("둘째로 적은 일정");
    expect(rows[2]).toContain(m.rejected_kind_complete());
    expect(rows[2]).toContain("방 정리");

    restoreConnection();
    await waitFor(
      () => expect(screen.queryByRole("heading", { name: /아직 올리지 못한 기록/ })).toBeNull(),
      { timeout: 4000 },
    );
    expect(await waitingWrites()).toHaveLength(0);
    await waitFor(() => expect(screen.queryByText("첫째로 적은 일정")).toBeNull());
  });
});

describe("app.rejected.05: a record kept too long", () => {
  test("app.rejected.05: a write made 90 days ago is refused with a reason and 다시 보내기, and pressing it sends a new write", async () => {
    await openApp("/calendar");
    await todayCell();
    await waitUntilSaved("방 정리");
    cutConnection();
    const { user } = await openApp("/calendar");
    await openToday(user);
    await addPlan(user, "오래 못 올린 일정");
    const [waiting] = await waitingWrites();
    const oldKey = uuidv7(Date.now() - 90 * DAY);
    await deviceOf().outbox.update(waiting?.seq as number, { key: oldKey });
    serverRefusesOldKeys();
    restoreConnection();
    await waitFor(async () => expect(await refusedWrites()).toHaveLength(1), { timeout: 4000 });

    await openApp("/rejected");
    await screen.findByText("오래 못 올린 일정");
    const card = cardOf("오래 못 올린 일정");
    expect(card.textContent).toContain(m.rejected_expired());
    await user.click(within(card).getByRole("button", { name: m.rejected_resend() }));
    await waitFor(() => expect(screen.queryByText("오래 못 올린 일정")).toBeNull());
    await waitFor(
      () => expect(mockState().items.map((item) => item.title)).toContain("오래 못 올린 일정"),
      { timeout: 4000 },
    );
    // the old key was never sent again: the server applied a new one
    expect(Object.keys(mockState().applied)).not.toContain(oldKey);
    expect(await refusedWrites()).toHaveLength(0);
  });
});

describe("app.rejected.06: another account", () => {
  const refusedOfFirst = (): Promise<unknown> =>
    deviceOf(OWNER).rejected.add({
      owner: OWNER,
      operation: "plan-items.create",
      input: {
        id: newId("itm"),
        title: "앞 계정의 일정",
        category: "todo",
        placement: { kind: "date", on: today },
      },
      code: "PLAN_ITEM_CONFLICT",
      message: "x",
      createdAt: Date.now(),
    });

  test("app.rejected.06: signing out asks, then the first account's records are off the device, so the second never sees them and the first does not get them back", async () => {
    await refusedOfFirst();
    const { user } = await openApp("/rejected");
    await screen.findByText("앞 계정의 일정");

    await openApp("/settings");
    await user.click(await screen.findByRole("button", { name: m.auth_logout() }));
    // a refused record can never go up: it is counted, and goes with the sign-out
    const asked = await screen.findByRole("alertdialog");
    expect(asked.textContent).toContain(m.auth_logout_pending_title({ count: 1 }));
    await user.click(within(asked).getByRole("button", { name: m.auth_logout_clear() }));
    await screen.findByRole("button", { name: m.auth_google() });
    await waitFor(async () => expect(await rowsOnDevice()).toEqual({}));
    expect(document.body.textContent).not.toContain("앞 계정의 일정");

    serverIs();
    serverSaysViewerIs({ id: "usr_other", name: "봄이" });
    await openApp("/rejected");
    expect(await screen.findByText(m.rejected_empty())).toBeTruthy();
    expect(screen.queryByText("앞 계정의 일정")).toBeNull();

    serverBackToMock();
    await openApp("/rejected");
    expect(await screen.findByText(m.rejected_empty())).toBeTruthy();
    expect(screen.queryByText("앞 계정의 일정")).toBeNull();
  });

  test("app.rejected.06: when the login lapses the first account's records stay in its own store, the second never sees them, and they are back when the first signs in again", async () => {
    await refusedOfFirst();
    await openApp("/rejected");
    await screen.findByText("앞 계정의 일정");
    // the login lapsed while the app was closed: what the device kept is old, so the server is asked who is signed in
    await keptReadsAreOld();
    mockState().session = "none";
    await openApp("/rejected");
    await screen.findByRole("button", { name: m.auth_google() });
    // the login screen is the next person's: nothing of the records is said there
    expect(document.body.textContent).not.toMatch(/앞 계정의 일정|반영하지 못한 기록/);

    serverIs();
    serverSaysViewerIs({ id: "usr_other", name: "봄이" });
    await openApp("/rejected");
    expect(await screen.findByText(m.rejected_empty())).toBeTruthy();
    expect(screen.queryByText("앞 계정의 일정")).toBeNull();
    expect(document.body.textContent).not.toContain("반영하지 못한 기록 1개");
    // theirs stay in theirs, and the second has a store of their own
    expect(await rowsIn(storeNameOf(OWNER), "rejected")).toHaveLength(1);
    expect(await rowsIn(storeNameOf("usr_other"), "rejected")).toEqual([]);

    // the first account signs in again later: what the device kept of the second is old, so the server is asked who is signed in
    await keptReadsAreOld();
    serverBackToMock();
    await openApp("/rejected");
    expect(await screen.findByText("앞 계정의 일정")).toBeTruthy();
  });
});

describe("app.rejected.07: a record the server will not take again", () => {
  test("app.rejected.07: a plan that is gone has only 지우기, and a record sent again and refused returns with its new reason", async () => {
    await deviceOf(OWNER).rejected.add({
      owner: OWNER,
      operation: "plan-items.complete",
      input: { id: newId("itm"), today },
      code: "PLAN_ITEM_NOT_FOUND",
      message: "x",
      createdAt: Date.now(),
    });
    await deviceOf(OWNER).rejected.add({
      owner: OWNER,
      operation: "feedback-reports.create",
      input: {
        id: newId("fbk"),
        kind: "idea",
        text: "한도에 걸린 제안",
        // what a report carries now (the contract's Schema is checked by the mock server before anything else)
        context: seedFeedback(today)[0]?.context,
      },
      code: "FEEDBACK_COUNT_TOO_LARGE",
      message: "x",
      // sent two days ago: the day it was sent is over, so it can be sent again
      createdAt: Date.now() - 2 * DAY,
    });
    const { user } = await openApp("/rejected");
    const gone = (await screen.findByText(m.rejected_kind_complete())).closest("li") as HTMLElement;
    expect(within(gone).queryByRole("button", { name: m.rejected_resend() })).toBeNull();
    expect(within(gone).getByRole("button", { name: m.rejected_delete() })).toBeTruthy();

    // the server still does not take it
    serverDoes("reject");
    await user.click(
      within(cardOf("한도에 걸린 제안")).getByRole("button", { name: m.rejected_resend() }),
    );
    await waitFor(
      () => expect(cardOf("한도에 걸린 제안").textContent).toContain(m.rejected_text_refused()),
      { timeout: 4000 },
    );
    expect(
      within(cardOf("한도에 걸린 제안")).queryByRole("button", { name: m.rejected_resend() }),
    ).toBeNull();
    expect(await refusedWrites()).toHaveLength(2);
  });
});

describe("app.rejected.08: 취소 in the question about deleting", () => {
  test("app.rejected.08: the record and the count stay", async () => {
    await deviceOf(OWNER).rejected.add({
      owner: OWNER,
      operation: "plan-items.complete",
      input: { id: newId("itm"), today },
      code: "PLAN_ITEM_NOT_FOUND",
      message: "x",
      createdAt: Date.now(),
    });
    const { user } = await openApp("/rejected");
    const card = (await screen.findByText(m.rejected_kind_complete())).closest("li") as HTMLElement;
    await user.click(within(card).getByRole("button", { name: m.rejected_delete() }));
    const asked = await screen.findByRole("alertdialog");
    await user.click(within(asked).getByRole("button", { name: m.common_cancel() }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(
      screen.getByRole("heading", { name: m.rejected_rejected_title({ count: 1 }) }),
    ).toBeTruthy();
    expect(screen.getByText(m.rejected_kind_complete())).toBeTruthy();
    expect(await refusedWrites()).toHaveLength(1);
  });
});

describe("app.rejected.09: a write the server refuses as it goes up", () => {
  test("app.rejected.09: the waiting section is gone and the refused ones show with their reason", async () => {
    await openApp("/calendar");
    await todayCell();
    await waitUntilSaved("방 정리");
    cutConnection();
    const { user } = await openApp("/calendar");
    await openToday(user);
    await addPlan(user, "올라가다 거절될 일정 1");
    await addPlan(user, "올라가다 거절될 일정 2");
    await completePlan(user, "방 정리");
    await goToList(user, m.sync_pending({ count: 3 }));
    await screen.findByRole("heading", { name: m.rejected_pending_title({ count: 3 }) });

    serverDoes("reject");
    goOnline();
    expect(
      await screen.findByRole(
        "heading",
        { name: m.rejected_rejected_title({ count: 3 }) },
        { timeout: 4000 },
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /아직 올리지 못한 기록/ })).toBeNull();
    expect(screen.getAllByText(m.errors_item_conflict())).toHaveLength(3);
    expect(await waitingWrites()).toHaveLength(0);
  });
});

describe("app.rejected.10: the app does not send a refused record by itself", () => {
  test("app.rejected.10: opened again, and the connection gone and back, the record stays and nothing is sent", async () => {
    await openApp("/calendar");
    await todayCell();
    await waitUntilSaved("방 정리");
    cutConnection();
    const { user } = await openApp("/calendar");
    await openToday(user);
    await addPlan(user, "다시 보내지 않을 일정");
    const [waiting] = await waitingWrites();
    await deviceOf().outbox.update(waiting?.seq as number, { key: uuidv7(Date.now() - 90 * DAY) });
    serverRefusesOldKeys();
    restoreConnection();
    await waitFor(async () => expect(await refusedWrites()).toHaveLength(1), { timeout: 4000 });

    forgetSentRequests();
    await openApp("/rejected");
    await screen.findByText("다시 보내지 않을 일정");
    cutConnection();
    restoreConnection();
    await settle(1500);
    expect(
      requestsSent().filter((sent) => !sent.startsWith("GET") && !sent.startsWith("QUERY")),
    ).toEqual([]);
    expect(screen.getByText("다시 보내지 않을 일정")).toBeTruthy();
    expect(await refusedWrites()).toHaveLength(1);
    expect(await waitingWrites()).toHaveLength(0);
  });
});

describe("app.rejected.11: another account tries to delete", () => {
  test("app.rejected.11: the record is not deleted and stays on the device", async () => {
    const row = await deviceOf(OWNER).rejected.add({
      owner: OWNER,
      operation: "plan-items.complete",
      input: { id: newId("itm"), today },
      code: "PLAN_ITEM_NOT_FOUND",
      message: "x",
      createdAt: Date.now(),
    });
    serverSaysViewerIs({ id: "usr_other", name: "봄이" });
    await openApp("/rejected");
    expect(await screen.findByText(m.rejected_empty())).toBeTruthy();
    expect(screen.queryByText(m.rejected_kind_complete())).toBeNull();
    // the app's own: the open launch's copy of the module, which has the second account's store open
    const { deleteRejected } = await import("~/shared/outbox/index.ts");
    expect(await deleteRejected("usr_other", row as number)).toBe(false);
    expect(await refusedWrites()).toHaveLength(1);
  });
});

describe("app.rejected.12: a device that cannot read its records", () => {
  test("app.rejected.12: the reason and 다시 시도 show, and the list opens when the device answers", async () => {
    await deviceOf(OWNER).rejected.add({
      owner: OWNER,
      operation: "plan-items.complete",
      input: { id: newId("itm"), today },
      code: "PLAN_ITEM_NOT_FOUND",
      message: "x",
      createdAt: Date.now(),
    });
    deviceCannotReadPhotos();
    const { user } = await openApp("/rejected");
    expect(await screen.findByText(m.rejected_load_title())).toBeTruthy();
    expect(screen.getByText(m.rejected_load_detail())).toBeTruthy();
    expect(screen.queryByText(m.rejected_kind_complete())).toBeNull();

    deviceReadsAgain();
    await user.click(screen.getByRole("button", { name: m.common_retry() }));
    expect(await screen.findByText(m.rejected_kind_complete())).toBeTruthy();
  });
});
