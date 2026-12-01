// @vitest-environment jsdom
/**
 * Signing out takes everything of the person off the device (decisions D27, the QA round of 2026-11-26): what is still
 * to go up is sent first, what cannot be sent is asked about once, and what the person answers decides. Each test reads
 * the device itself (every database, every table, every cached file), not what the screen says.
 */
import { act } from "@testing-library/react";
import { describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import {
  cutConnection,
  forgetSentRequests,
  goOnline,
  mockState,
  openApp,
  requestsSent,
  restoreConnection,
  screen,
  serverBackToMock,
  serverCannotTakeWrites,
  serverDoes,
  serverIs,
  serverSaysViewerIs,
  serverTakesTime,
  settle,
  useApp,
  waitFor,
  waitUntilSaved,
  within,
  theDay,
} from "./support/dom.tsx";
import { said, slotButton, slotIsEmpty } from "./support/status.ts";
import {
  cacheStorageHolding,
  deviceOf,
  databasesOnDevice,
  rowsInTable,
  rowsOnDevice,
} from "./support/device-store.ts";
import { addPlan, openToday, todayCell } from "./support/flows.tsx";

useApp();

const today = todayOf();
const TITLE = "방 정리";
const PHOTO_FILE = "/v1/photos/pho_0193a000-0000-7000-8000-000000000001/thumbnail";

/** The calendar seen with a connection, kept by the device, and the app closed. */
const seenOnce = async (): Promise<void> => {
  const { user } = await openApp(`/day/${today}`);
  await within(await theDay()).findByText(TITLE);
  await user.click(screen.getByRole("link", { name: m.common_tab_calendar() }));
  await todayCell();
  await waitUntilSaved(TITLE);
};

/** A plan written with no connection: it waits on the device. The connection stays cut. */
const writeOffline = async (title: string): Promise<void> => {
  cutConnection();
  const { user } = await openApp("/calendar");
  await openToday(user);
  await addPlan(user, title);
  expect(await rowsInTable("outbox")).toHaveLength(1);
};

/** The menu, and 로그아웃 pressed. */
const pressLogout = async () => {
  const { user } = await openApp("/settings");
  await user.click(await screen.findByRole("button", { name: m.auth_logout() }));
  return user;
};

/** The question about what is left: how many, and that they go from this device with the sign-out. */
const expectAsked = (asked: HTMLElement, count: number): void => {
  expect(asked.textContent).toContain(m.auth_logout_pending_title({ count }));
  expect(asked.textContent).toContain("이 기기에서 지워져요");
};

/** Once the person is out nothing of their records is said anywhere: the login screen is the next person's. */
const expectNothingSaid = (): void => {
  expect(document.body.textContent).not.toMatch(/올리지 못한 기록|반영하지 못한 기록|지워/);
};

/** The device holds no database, no cached photo file and no mark of who was here. */
const expectDeviceEmpty = async (files: {
  readonly kept: () => Promise<ReadonlyArray<string>>;
}) => {
  await waitFor(async () => expect(await rowsOnDevice()).toEqual({}), { timeout: 4000 });
  expect(await databasesOnDevice()).toEqual([]);
  expect(await files.kept()).toEqual([]);
  expect(localStorage.getItem("nabom.lastViewer")).toBeNull();
};

describe("app.logout.01: signing out with writes still to go and a connection", () => {
  test("app.logout.01: the writes go up first, nothing is asked, and the device keeps nothing", async () => {
    await seenOnce();
    await writeOffline("로그아웃 전에 적은 일정");
    const files = cacheStorageHolding([PHOTO_FILE]);
    localStorage.setItem("nabom.export.usr_seed001", "exp_kept");
    const { user } = await openApp("/settings");
    const logout = await screen.findByRole("button", { name: m.auth_logout() });
    const other = deviceOf();
    await other.outbox.count();
    // the server is slow to answer, so the write is still on its way when 로그아웃 is pressed
    serverTakesTime(300);
    restoreConnection();
    await user.click(logout);
    // the button waits while the write goes up: it is busy, and a second press of it is let go
    expect(logout.getAttribute("aria-busy")).toBe("true");
    await user.click(logout);

    expect(await screen.findByRole("button", { name: m.auth_google() })).toBeTruthy();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(mockState().items.some((item) => item.title === "로그아웃 전에 적은 일정")).toBe(true);
    await expectDeviceEmpty(files);
    expect(localStorage.getItem("nabom.export.usr_seed001")).toBeNull();
    // another connection to the person's database (a second tab) is let go for good, not opened again by its next query
    expect(other.hasBeenClosed()).toBe(true);
    await other.outbox.count().catch(() => undefined);
    expect(await databasesOnDevice()).toEqual([]);
  });

  test("app.logout.01: what the screens keep in memory of the person's writes goes in the first step, before the store is deleted", async () => {
    await seenOnce();
    await writeOffline("화면이 기억하던 일정");
    const files = cacheStorageHolding([PHOTO_FILE]);
    await openApp("/settings");
    const counted = said(m.sync_offline(), m.sync_pending({ count: 1 }));
    await slotButton(counted);
    // the app of this launch, with a write the server applied that the reads have not caught up with
    const kept = await import("~/shared/outbox/index.ts");
    const { wipeDevice } = await import("~/shared/auth/index.ts");
    const { queryClient } = await import("~/app/query-client.ts");
    kept.holdApplied(
      {
        key: "key-applied",
        owner: "usr_seed001",
        operation: "days.line",
        input: { id: today, text: "올라간 줄", today },
        createdAt: Date.now(),
      },
      0,
    );
    expect(kept.appliedRows()).toHaveLength(1);

    const wiping = wipeDevice(queryClient);
    // synchronously: nothing is drawn of the person's writes while the store is still being deleted
    expect(kept.appliedRows()).toEqual([]);
    await waitFor(() => expect(screen.queryByRole("link", { name: counted })).toBeNull());
    await wiping;
    await expectDeviceEmpty(files);
  });
});

describe("app.logout.02: signing out with writes that cannot go", () => {
  test("app.logout.02: the question says how many are lost, and the answer takes everything off the device", async () => {
    await seenOnce();
    await writeOffline("거절될 일정");
    // the server takes the first back as refused: a record the server did not take, kept on the device
    serverDoes("reject");
    goOnline();
    await waitFor(async () => expect(await rowsInTable("rejected")).toHaveLength(1), {
      timeout: 4000,
    });
    cutConnection();
    const { user } = await openApp("/calendar");
    await openToday(user);
    await addPlan(user, "아직 못 올린 일정");
    expect(await rowsInTable("outbox")).toHaveLength(1);
    const files = cacheStorageHolding([PHOTO_FILE]);

    await openApp("/settings");
    await user.click(await screen.findByRole("button", { name: m.auth_logout() }));
    const asked = await screen.findByRole("alertdialog");
    expectAsked(asked, 2);
    // nothing is taken before the answer
    expect(await rowsInTable("outbox")).toHaveLength(1);
    expect(await rowsInTable("rejected")).toHaveLength(1);

    await user.click(within(asked).getByRole("button", { name: m.auth_logout_clear() }));
    expect(await screen.findByRole("button", { name: m.auth_google() })).toBeTruthy();
    expectNothingSaid();
    await expectDeviceEmpty(files);
    // the server's sign-out waits for the connection, as with no one's writes to lose
    expect(mockState().session).toBe("user");
    forgetSentRequests();
    restoreConnection();
    await waitFor(() => expect(mockState().session).toBe("none"), { timeout: 4000 });
    expect(requestsSent()[0]).toBe("POST /api/auth/sign-out");

    // what was lost does not come back for anybody: not for another person, not for the same one signing in again
    serverIs({ empty: true });
    serverSaysViewerIs({ id: "usr_other", name: "봄이" });
    await openApp("/calendar");
    await todayCell();
    await settle(1200);
    expectNothingSaid();
    slotIsEmpty();
    serverBackToMock();
    serverIs();
    await openApp("/calendar");
    await todayCell();
    await settle(1200);
    expect(await rowsInTable("outbox")).toEqual([]);
    expect(await rowsInTable("rejected")).toEqual([]);
    expect(mockState().items.some((item) => item.title === "아직 못 올린 일정")).toBe(false);
  });
});

describe("app.logout.03: 취소 in the question", () => {
  test("app.logout.03: nothing is taken off the device and the person is still signed in", async () => {
    await seenOnce();
    await writeOffline("지워지지 않을 일정");
    const user = await pressLogout();
    const asked = await screen.findByRole("alertdialog");
    expectAsked(asked, 1);
    await user.click(within(asked).getByRole("button", { name: m.common_cancel() }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

    expect(screen.getByRole("button", { name: m.auth_logout() })).toBeTruthy();
    expect(screen.queryByRole("button", { name: m.auth_google() })).toBeNull();
    expect(await rowsInTable("outbox")).toHaveLength(1);
    expect(await rowsInTable("queryCache")).not.toHaveLength(0);
    expect(localStorage.getItem("nabom.lastViewer")).not.toBeNull();
    expect(mockState().session).toBe("user");
  });
});

describe("app.logout.04: a connection that does not get the writes up", () => {
  test("app.logout.04: a write the server refuses as it goes up is counted with the refused ones, and asked about", async () => {
    await seenOnce();
    await writeOffline("올라가다 거절될 일정");
    await openApp("/settings");
    serverDoes("reject");
    goOnline();
    await waitFor(async () => expect(await rowsInTable("rejected")).toHaveLength(1), {
      timeout: 4000,
    });
    const files = cacheStorageHolding([PHOTO_FILE]);
    const { user } = await openApp("/settings");
    await user.click(await screen.findByRole("button", { name: m.auth_logout() }));
    const asked = await screen.findByRole("alertdialog");
    expectAsked(asked, 1);
    await user.click(within(asked).getByRole("button", { name: m.auth_logout_clear() }));
    await screen.findByRole("button", { name: m.auth_google() });
    await expectDeviceEmpty(files);
  });

  test("app.logout.04: a server that cannot take writes now leaves them to be asked about, with a connection", async () => {
    await seenOnce();
    await writeOffline("서버가 못 받는 일정");
    const { user } = await openApp("/settings");
    const logout = await screen.findByRole("button", { name: m.auth_logout() });
    serverCannotTakeWrites();
    restoreConnection();
    await user.click(logout);
    const asked = await screen.findByRole("alertdialog");
    expectAsked(asked, 1);
    // the sign-out is still not made: nothing was taken, and the write is still on the device
    expect(await rowsInTable("outbox")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: m.auth_google() })).toBeNull();
  });

  test("app.logout.04: a server that does not answer in time leaves the writes to be asked about once the wait is over", async () => {
    await seenOnce();
    await writeOffline("답이 오지 않는 일정");
    const { user } = await openApp("/settings");
    const logout = await screen.findByRole("button", { name: m.auth_logout() });
    // the clock is the test's: the wait the sign-out puts on the send is run through, not lived through
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    serverTakesTime(60_000);
    restoreConnection();
    await user.click(logout);
    expect(logout.getAttribute("aria-busy")).toBe("true");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(5500));
    const asked = await screen.findByRole("alertdialog");
    expectAsked(asked, 1);
    // asked, not waiting any more: the button is let go, and nothing was taken
    expect(logout.getAttribute("aria-busy")).not.toBe("true");
    expect(await rowsInTable("outbox")).toHaveLength(1);
  });
});

describe("app.logout.05: the invite is withdrawn", () => {
  test("app.logout.05: nothing is asked and everything of the person is taken off the device, writes and all", async () => {
    await seenOnce();
    await writeOffline("초대가 취소되기 전에 적은 일정");
    const files = cacheStorageHolding([PHOTO_FILE]);
    localStorage.setItem("nabom.import.usr_seed001", "imp_kept");
    serverDoes("revoked");
    goOnline();
    await openApp("/calendar");

    expect(await screen.findByText(m.auth_revoked_title())).toBeTruthy();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await expectDeviceEmpty(files);
    expect(localStorage.getItem("nabom.import.usr_seed001")).toBeNull();
  });
});

describe("app.logout.13: another window of the device signed the person out", () => {
  test("app.logout.13: the window that still draws them lets go of them and opens the login, with no press and no request of its own", async () => {
    await seenOnce();
    await openApp("/calendar");
    await todayCell();
    const mark = localStorage.getItem("nabom.lastViewer");
    expect(mark).not.toBeNull();
    forgetSentRequests();

    // the other window took the mark of who was here: all this window is told of it is the browser's storage event
    localStorage.removeItem("nabom.lastViewer");
    window.dispatchEvent(
      new StorageEvent("storage", { key: "nabom.lastViewer", oldValue: mark, newValue: null }),
    );

    expect(await screen.findByRole("button", { name: m.auth_google() })).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: new RegExp(`^${m.calendar_cell_today()}, `) }),
    ).toBeNull();
    expect(requestsSent().filter((each) => each.includes("/v1/"))).toEqual([]);
  });

  test("app.logout.13: a window woken in front after the mark went, which was sent no storage event, opens the login too", async () => {
    await seenOnce();
    await openApp("/calendar");
    await todayCell();

    localStorage.removeItem("nabom.lastViewer");
    document.dispatchEvent(new Event("resume"));

    expect(await screen.findByRole("button", { name: m.auth_google() })).toBeTruthy();
  });
});

describe("app.logout.14: another window of the device signed a person in", () => {
  const MARK = "nabom.lastViewer";
  /** What the other window leaves on the device when it signs in: the server's login and the mark of who is signed in. */
  const otherWindowSignsIn = (): string => {
    mockState().session = "user";
    const mark = JSON.stringify({ id: "usr_seed001", name: "또뚱이", operator: false });
    localStorage.setItem(MARK, mark);
    return mark;
  };
  /** This window is at the login: nobody is signed in on the server, and it was opened at `path`. */
  const atTheLogin = async (path: string): Promise<void> => {
    serverIs({ scenario: "signed-out" });
    await openApp(path);
    await screen.findByRole("button", { name: m.auth_google() });
  };

  test("app.logout.14: the window at the login opens the calendar, with no press, after asking the server who is signed in", async () => {
    await atTheLogin("/");
    forgetSentRequests();

    // all this window is told of the other's login is the browser's storage event
    const mark = otherWindowSignsIn();
    window.dispatchEvent(
      new StorageEvent("storage", { key: MARK, oldValue: null, newValue: mark }),
    );

    expect(await theDay()).toBeTruthy();
    expect(screen.queryByRole("button", { name: m.auth_google() })).toBeNull();
    expect(requestsSent()).toContain("GET /v1/whoami");
  });

  test("app.logout.14: the screen the person was going to opens, and a window woken in front with no storage event goes too", async () => {
    await atTheLogin("/settings");
    otherWindowSignsIn();
    document.dispatchEvent(new Event("resume"));

    expect(await screen.findByRole("button", { name: m.auth_logout() })).toBeTruthy();
    expect(screen.queryByRole("button", { name: m.auth_google() })).toBeNull();
  });

  test("app.logout.14: the screens that say the invite was withdrawn or the account was refused stay where they are", async () => {
    serverDoes("revoked");
    await openApp("/calendar");
    expect(await screen.findByText(m.auth_revoked_title())).toBeTruthy();
    forgetSentRequests();

    const mark = otherWindowSignsIn();
    window.dispatchEvent(
      new StorageEvent("storage", { key: MARK, oldValue: null, newValue: mark }),
    );
    await settle(800);

    expect(screen.getByText(m.auth_revoked_title())).toBeTruthy();
    expect(requestsSent().filter((each) => each.includes("/v1/"))).toEqual([]);
  });
});
