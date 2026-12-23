// @vitest-environment jsdom
import type { PlanItemState } from "@nabom/domain";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, shiftMonth, todayOf, weekdayShortLabel } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  cutConnection,
  deviceHolds,
  deviceIsFull,
  deviceReadsAgain,
  forgetSentRequests,
  lastOpenedDaysAgo,
  mockState,
  openApp,
  requestsSent,
  restoreConnection,
  serverBackToMock,
  serverSignOutFails,
  screen,
  serverIs,
  serverSaysViewerIs,
  settle,
  untilReadsHaveLanded,
  useApp,
  waitFor,
  refusedWrites,
  waitingWrites,
  waitUntilSaved,
  within,
  theDay,
  goTo,
  pageOfPlan,
} from "./support/dom.tsx";
import { addPlan, completePlan, openToday, todayCell } from "./support/flows.tsx";
import {
  nothingSaidOfRecords,
  openStatus,
  said,
  slotButton,
  slotIsEmpty,
} from "./support/status.ts";
import {
  databasesOnDevice,
  deviceOf,
  rowsIn,
  rowsOnDevice,
  SEED_OWNER,
  storeNameOf,
} from "./support/device-store.ts";
import { save } from "../mocks/store.ts";

useApp();

const far = shiftMonth(monthOf(todayOf()), 3);

const gridOfMonth = (month: string): string =>
  m.calendar_grid_label({ year: Number(month.slice(0, 4)), month: Number(month.slice(5)) });

/** The months that could not be read each say so and have their own retry: every one is pressed (a connection that came back may have read them already). */
const retryAll = async (user: { click: (element: Element) => Promise<void> }): Promise<void> => {
  await settle();
  for (const retry of screen.queryAllByRole("button", { name: m.common_retry() })) {
    if (retry.isConnected) await user.click(retry);
  }
};

const today = todayOf();
const TITLE = "방 정리";
const joined = (count: number): string => said(m.sync_offline(), m.sync_pending({ count }));
/** The person the mock server says is signed in. */
const FIRST = SEED_OWNER;

/** The calendar seen with a connection, kept by the device, and the app closed. */
const seenOnce = async (): Promise<string> => {
  const { user } = await openApp(`/day/${today}`);
  await within(await theDay()).findByText(TITLE);
  await user.click(screen.getByRole("link", { name: m.common_tab_calendar() }));
  const cell = (await todayCell()).getAttribute("aria-label") ?? "";
  await waitUntilSaved(TITLE);
  return cell;
};

describe("app.offline.01 .02 .04: a calendar seen once, then writes with no connection, then the connection back", () => {
  test("app.offline.01 app.offline.02 app.offline.04: the last seen calendar opens with the status, two plans and a 함 wait through a reopen, and go up in the order written", async () => {
    const seen = await seenOnce();
    cutConnection();
    const { user } = await openApp("/calendar");

    // app.offline.01: the calendar last seen is there with the no-connection status, and the day holds what was there
    const sheet = await openStatus(user, m.sync_offline());
    expect(within(sheet).getByText(m.sync_last_seen())).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await todayCell()).getAttribute("aria-label")).toBe(seen);
    await openToday(user);
    expect(await within(await theDay()).findByText(TITLE)).toBeTruthy();

    // app.offline.02: the rows change, the count says 3, and a closed and opened app shows the same
    await addPlan(user, "먼저 적은 일정");
    await addPlan(user, "나중에 적은 일정");
    await completePlan(user, TITLE);
    // the day is open over the calendar: its own head says it
    expect(await slotButton(joined(3), await theDay())).toBeTruthy();
    expect(await waitingWrites()).toHaveLength(3);
    await openApp(`/day/${today}`);
    const again = await theDay();
    expect(await within(again).findByText("먼저 적은 일정")).toBeTruthy();
    expect(within(again).getByText("나중에 적은 일정")).toBeTruthy();
    expect(within(again).getByLabelText(m.day_row_done({ title: TITLE }))).toBeTruthy();
    expect(await slotButton(joined(3), again)).toBeTruthy();

    // app.offline.04: the writes go up in the order written and the count goes
    restoreConnection();
    await waitFor(async () => expect(await waitingWrites()).toHaveLength(0), { timeout: 4000 });
    await waitFor(() => slotIsEmpty());
    const titles = mockState().items.map((item) => item.title);
    expect(titles).toContain("먼저 적은 일정");
    expect(titles.indexOf("먼저 적은 일정")).toBeLessThan(titles.indexOf("나중에 적은 일정"));
    expect((await refusedWrites()).map((row) => row.code + row.operation)).toEqual([]);
    await waitFor(() =>
      expect(mockState().items.find((item) => item.title === TITLE)?.outcome).toBe("done"),
    );

    // another device: it has nothing kept and reads what the server has
    await deviceOf().queryCache.clear();
    await openApp(`/day/${today}`);
    const opened = await theDay();
    expect(await within(opened).findByText("먼저 적은 일정")).toBeTruthy();
    expect(within(opened).getByText("나중에 적은 일정")).toBeTruthy();
  });
});

describe("app.offline.03 .09 .10: a month the device never saw", () => {
  test("app.offline.03 app.offline.09 app.offline.10: the reason and 다시 시도 show instead of an empty month, stay when pressed with no connection, and the month opens when it is back", async () => {
    const next = far;
    serverIs({
      seed: (state) => {
        // the monthly repeats of the seed are not this month's concern: the one on today's date + 1 falls on the 15th
        // when today is the 14th (nightly run 49240947570), so the 15th holds this plan alone
        state.series = [];
        const id = newId("itm");
        state.items.push({
          id,
          title: "다음 달 치과",
          category: "appointment",
          placement: { kind: "date", on: `${next}-15` },
          outcome: "open",
          chainRoot: id,
          chainRootOn: `${next}-15`,
        } as PlanItemState);
      },
    });
    await seenOnce();
    cutConnection();
    const { user } = await openApp("/calendar");
    await todayCell();
    // the months next to the one the device saw were read with it: the one three on was not
    for (let turn = 0; turn < 3; turn += 1)
      await user.click(screen.getByRole("button", { name: m.common_next_month() }));
    // with no connection there is nothing to wait for: the month the device never saw says why from the moment it is
    // drawn, before its scroll has stopped and it is asked for (a slow runner found it a grid of empty tiles, PR #45)
    expect(screen.queryByRole("group", { name: gridOfMonth(far) })).toBeNull();
    // the months are one scroll: the ones the device has are drawn, the one it has not says why and has no grid
    await screen.findAllByText(m.calendar_load_title());
    // the reason can be the month passed on the way's: the one three on is what is asked of, once its read has ended
    await untilReadsHaveLanded();
    const saysWhyWithNoGrid = () => {
      expect(screen.getAllByText(m.calendar_load_title()).length).toBeGreaterThan(0);
      expect(screen.getAllByText(m.calendar_load_detail()).length).toBeGreaterThan(0);
      expect(screen.getAllByRole("button", { name: m.common_retry() }).length).toBeGreaterThan(0);
      expect(screen.queryByRole("group", { name: gridOfMonth(far) })).toBeNull();
    };
    // app.offline.09
    saysWhyWithNoGrid();

    // app.offline.10: 다시 시도 with no connection yet: the same reason stays
    await user.click(screen.getAllByRole("button", { name: m.common_retry() })[0] as HTMLElement);
    await settle();
    saysWhyWithNoGrid();

    // app.offline.03: the connection is back and 다시 시도 opens the month
    restoreConnection();
    await retryAll(user);
    const cell = await screen.findByRole("button", {
      name: new RegExp(`^${Number(next.slice(5))}월 15일, 일정 1개`),
    });
    expect(cell).toBeTruthy();
    expect(screen.queryByText(m.calendar_load_title())).toBeNull();
  });
});

describe("app.offline.05: reads of a device not opened for 31 days", () => {
  test("app.offline.05: the kept reads are emptied, and the calendar is the server's again", async () => {
    await seenOnce();
    await settle();
    await lastOpenedDaysAgo(31);
    cutConnection();
    await openApp("/calendar");
    // nothing kept is shown: the month cannot be read and says so
    expect((await screen.findAllByText(m.calendar_load_title())).length).toBeGreaterThan(0);
    expect(await deviceHolds(TITLE)).toBe(false);

    const { user } = await openApp("/calendar");
    await screen.findAllByText(m.calendar_load_title());
    restoreConnection();
    await retryAll(user);
    const day = await openToday(user);
    expect(await within(day).findByText(TITLE)).toBeTruthy();
  });
});

describe("app.offline.06: another account on the same device", () => {
  test("app.offline.06: after the first account signs out and another signs in, nothing of the first is shown, with no connection either", async () => {
    await seenOnce();
    const { user } = await openApp("/settings");
    await user.click(await screen.findByRole("button", { name: m.auth_logout() }));
    await screen.findByRole("button", { name: m.auth_google() });
    // nothing of the first is on the device before the second signs in
    await waitFor(async () => expect(await rowsOnDevice()).toEqual({}));

    serverIs({ empty: true });
    serverSaysViewerIs({ id: "usr_other", name: "봄이" });
    await openApp("/calendar");
    const cell = await todayCell();
    expect(cell.getAttribute("aria-label")).not.toContain("일정");

    cutConnection();
    await openApp("/calendar");
    await settle(1500);
    // the second person has read the months of their own and nothing of the first's is anywhere on the screen or the device
    // (the month that cannot be read says why in app.offline.03, 05, 09 and 10)
    expect(document.querySelector("[aria-label*='일정']")).toBeNull();
    expect(await deviceHolds(TITLE)).toBe(false);
    await openApp(`/day/${today}`);
    await settle();
    expect(screen.queryByText(TITLE)).toBeNull();
  });
});

describe("app.offline.07: the server says the login is over", () => {
  const waitingWrite = () =>
    deviceOf(FIRST).outbox.add({
      key: newId("key"),
      owner: FIRST,
      operation: "days.line",
      input: { id: today, text: "남겨 둔 한 줄" },
      createdAt: Date.now(),
    });

  test("app.offline.07: a login that ran out opens the login screen with no connection, the first person's calendar is not shown, and the waiting write stays in their own store", async () => {
    await seenOnce();
    mockState().session = "none";
    await waitingWrite();
    await openApp("/calendar");
    await screen.findByRole("button", { name: m.auth_google() });

    cutConnection();
    await openApp("/calendar");
    expect(await screen.findByRole("button", { name: m.auth_google() })).toBeTruthy();
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(await deviceHolds(TITLE)).toBe(false);
    expect((await waitingWrites()).map((row) => row.owner)).toEqual([FIRST]);
    expect(await rowsIn(storeNameOf(FIRST), "outbox")).toHaveLength(1);
    // the login screen is the next person's: nothing of the waiting write is said there
    nothingSaidOfRecords();
    expect(document.querySelector("[data-slot=status-slot]")).toBeNull();
  });
});

describe("app.offline.08 .14 .16: signing out with no connection", () => {
  test("app.offline.08 app.offline.16 app.offline.14: the login opens at once, the server's sign-out goes first and alone until it answers, and the next account sees nothing of the first", async () => {
    await seenOnce();
    const { user } = await openApp("/settings");
    await screen.findByRole("button", { name: m.auth_logout() });
    cutConnection();
    forgetSentRequests();
    await user.click(screen.getByRole("button", { name: m.auth_logout() }));
    await screen.findByRole("button", { name: m.auth_google() });

    // app.offline.08: everything of the person is off the device at once; only the mark of the server's sign-out is left
    expect(await deviceHolds(TITLE)).toBe(false);
    await waitFor(async () => expect(await rowsOnDevice()).toEqual({}));
    expect(localStorage.getItem("nabom.lastViewer")).toBeNull();
    await openApp("/calendar");
    await screen.findByRole("button", { name: m.auth_google() });
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(requestsSent()).toEqual([]);
    expect(mockState().session).toBe("user");

    // app.offline.16: the server cannot finish the sign-out: it is the first and only thing sent, and its login stays
    serverSignOutFails();
    restoreConnection();
    await waitFor(() => expect(requestsSent()).toContain("POST /api/auth/sign-out"), {
      timeout: 4000,
    });
    await openApp("/calendar");
    await screen.findByRole("button", { name: m.auth_google() });
    await settle();
    expect(requestsSent()[0]).toBe("POST /api/auth/sign-out");
    expect(requestsSent().every((sent) => sent === "POST /api/auth/sign-out")).toBe(true);
    expect(mockState().session).toBe("user");

    // it answers: the server's login ends
    serverBackToMock();
    await openApp("/calendar");
    await waitFor(() => expect(mockState().session).toBe("none"), { timeout: 4000 });

    // app.offline.14: another account signs in and sees nothing of the first, whose store is gone
    serverIs({ empty: true });
    serverSaysViewerIs({ id: "usr_other", name: "봄이" });
    await openApp("/calendar");
    expect((await todayCell()).getAttribute("aria-label")).not.toContain("일정");
    expect(await deviceHolds(TITLE)).toBe(false);
    expect(await databasesOnDevice()).not.toContain(storeNameOf(FIRST));
  });
});

describe("app.offline.11: a device that cannot keep a write", () => {
  test("app.offline.11: a plan, and then a routine, that cannot be kept stay on their pages with what was typed, and nothing waits to go", async () => {
    await seenOnce();
    cutConnection();
    const { user } = await openApp("/calendar");
    await openToday(user);
    deviceIsFull();
    await theDay();
    await goTo(pageOfPlan());
    await user.type(
      await screen.findByRole("textbox", { name: m.day_title_label() }),
      "저장하지 못할 일정",
    );
    await user.click(screen.getByRole("button", { name: m.common_save() }));
    expect(await screen.findByText(m.errors_device_full())).toBeTruthy();
    expect(await waitingWrites()).toHaveLength(0);
    // the page does not leave (it would play a 150ms exit first): wait that out, then what was typed is still there
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(
      (screen.getByRole("textbox", { name: m.day_title_label() }) as HTMLInputElement).value,
    ).toBe(`${TITLE}저장하지 못할 일정`);

    // the same on a routine's page: the app opens, and then the device is full again
    deviceReadsAgain();
    const routine = await openApp("/routines/new");
    deviceIsFull();
    await routine.user.type(
      await screen.findByRole("textbox", { name: m.routine_name_label() }),
      "달리기",
    );
    await routine.user.click(screen.getByRole("button", { name: weekdayShortLabel(1) }));
    await routine.user.click(screen.getByRole("button", { name: m.common_add() }));
    expect(await screen.findByText(m.errors_device_full())).toBeTruthy();
    expect(await waitingWrites()).toHaveLength(0);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(
      (screen.getByRole("textbox", { name: m.routine_name_label() }) as HTMLInputElement).value,
    ).toBe("달리기");
  });
});

describe("app.offline.12: the server had already deleted the plan", () => {
  test("app.offline.12: the day returns to the server's lines and the write is kept as one the server did not take", async () => {
    await seenOnce();
    cutConnection();
    const { user } = await openApp("/calendar");
    await openToday(user);
    await completePlan(user, TITLE);
    mockState().items = mockState().items.filter((item) => item.title !== TITLE);
    save();
    restoreConnection();
    await waitFor(async () => expect(await refusedWrites()).toHaveLength(1), { timeout: 4000 });
    const day = await theDay();
    await waitFor(
      () => expect(within(day).queryByLabelText(m.day_row_done({ title: TITLE }))).toBeNull(),
      { timeout: 4000 },
    );
    /* the row folds shut as it is taken away (the list's 100ms) */
    await waitFor(() => expect(within(day).queryByText(TITLE)).toBeNull());
    const sheet = await openStatus(user, m.sync_rejected({ count: 1 }), day);
    expect(
      within(sheet)
        .getByRole("link", { name: new RegExp(m.sync_rejected({ count: 1 })) })
        .getAttribute("href"),
    ).toBe("/rejected");
  });
});

describe("app.offline.13: reads kept for a device with something to send", () => {
  test("app.offline.13: 31 days without opening do not empty the calendar while a write waits", async () => {
    await seenOnce();
    cutConnection();
    const { user } = await openApp("/calendar");
    await openToday(user);
    await addPlan(user, "아직 못 올린 일정");
    await settle(1500);
    await lastOpenedDaysAgo(31);
    await openApp("/calendar");
    await openToday(user);
    expect(await within(await theDay()).findByText(TITLE)).toBeTruthy();
    expect(await waitingWrites()).toHaveLength(1);
    expect(await deviceHolds(TITLE)).toBe(true);
  });
});

describe("app.offline.15: a login the device did not hear ended", () => {
  test("app.offline.15: the calendar is seen with no connection, and the connection brings the login screen and empties it", async () => {
    await seenOnce();
    mockState().session = "none";
    cutConnection();
    await openApp("/calendar");
    await todayCell();
    expect(await deviceHolds(TITLE)).toBe(true);

    restoreConnection();
    expect(await screen.findByRole("button", { name: m.auth_google() })).toBeTruthy();
    await waitFor(async () => expect(await deviceHolds(TITLE)).toBe(false));
    // the login is over, not signed out: the person's store stays (what they wrote would be in it), and holds no reads
    expect(await rowsIn(storeNameOf(FIRST), "queryCache")).toEqual([]);
  });
});
