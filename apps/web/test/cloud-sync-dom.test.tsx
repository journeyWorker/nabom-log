// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  cutConnection,
  forgetSentRequests,
  mockState,
  openApp,
  requestsSent,
  restoreConnection,
  screen,
  serverBackToMock,
  serverIs,
  serverSaysViewerIs,
  settle,
  useApp,
  waitFor,
  waitingWrites,
  waitUntilSaved,
} from "./support/dom.tsx";
import { rowsIn, rowsInTable, SEED_OWNER, storeNameOf } from "./support/device-store.ts";
import { addPlan, openToday, todayCell } from "./support/flows.tsx";
import { nothingSaidOfRecords, slotIsEmpty } from "./support/status.ts";

useApp();

const FIRST = SEED_OWNER;
const TITLE = "첫 사람이 연결 없이 적은 일정";

/** What the device sent that changes something on the server: not a read. */
const writesSent = (): ReadonlyArray<string> =>
  requestsSent().filter((sent) => !sent.startsWith("GET") && !sent.startsWith("QUERY"));

describe("app.offline.17: another person signs in while a write waits to go", () => {
  test("app.offline.17: after the first person's login ran out their write is not sent for the second, stays in their own store and is not counted or shown to anyone else, and goes up when the first person signs in again", async () => {
    // the first person saw the calendar, lost the connection, and wrote a plan
    await openApp("/calendar");
    await todayCell();
    await waitUntilSaved("방 정리");
    cutConnection();
    const written = await openApp("/calendar");
    await openToday(written.user);
    await addPlan(written.user, TITLE);
    expect((await waitingWrites()).map((row) => row.owner)).toEqual([FIRST]);

    // the connection is back and the server says the login is over: the write is not sent, and it is not lost
    mockState().session = "none";
    restoreConnection();
    expect(await screen.findByRole("button", { name: m.auth_google() })).toBeTruthy();
    expect(await rowsIn(storeNameOf(FIRST), "outbox")).toHaveLength(1);
    expect(await rowsIn(storeNameOf(FIRST), "queryCache")).toEqual([]);
    // the login screen is the next person's: nothing of the write is said there
    nothingSaidOfRecords();

    // somebody else signs in on the device
    serverIs({ empty: true });
    serverSaysViewerIs({ id: "usr_other", name: "봄이" });
    forgetSentRequests();
    await openApp("/calendar");
    await todayCell();
    await settle(1500);
    expect(writesSent()).toEqual([]);
    expect(await rowsIn(storeNameOf(FIRST), "outbox")).toHaveLength(1);
    slotIsEmpty();
    expect(screen.queryByText(TITLE)).toBeNull();
    nothingSaidOfRecords();
    expect(mockState().items.some((item) => item.title === TITLE)).toBe(false);

    // they sign out (nothing of theirs is waiting, so nothing is asked); the first person's store is not theirs to take
    const leaving = await openApp("/settings");
    await leaving.user.click(await screen.findByRole("button", { name: m.auth_logout() }));
    await screen.findByRole("button", { name: m.auth_google() });
    await waitFor(async () => expect(await rowsInTable("outbox")).toHaveLength(1));
    nothingSaidOfRecords();

    // the first person signs in again: the write goes up, and no count is left
    serverBackToMock();
    serverIs();
    await openApp("/calendar");
    await todayCell();
    await waitFor(async () => expect(await waitingWrites()).toHaveLength(0), { timeout: 5000 });
    await waitFor(() => expect(mockState().items.some((item) => item.title === TITLE)).toBe(true));
    slotIsEmpty();
  });
});
