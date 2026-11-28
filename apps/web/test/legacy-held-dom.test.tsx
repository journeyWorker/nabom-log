// @vitest-environment jsdom
/**
 * A tab of the build before the store of each person keeps the old database `nabom` open and does not let go. The
 * app's windows opened after the first one must still have the person's store and write to it: a question to the old
 * database left waiting by one window is not an answer any other window waits for (`app/open-device.ts`).
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import {
  createLegacyDatabase,
  databasesOnDevice,
  holdOpen,
  rowsIn,
  SEED_OWNER,
  storeNameOf,
} from "./support/device-store.ts";
import {
  cutConnection,
  openApp,
  screen,
  useApp,
  waitUntilSaved,
  within,
  theDay,
} from "./support/dom.tsx";
import { addPlan, openToday, todayCell } from "./support/flows.tsx";

useApp();

const today = todayOf();
const TITLE = "방 정리";

/** The person has used the app on this device with a connection (the device knows whose it is and keeps what it read), and the app is closed. */
const usedOnce = async (): Promise<void> => {
  const { user } = await openApp(`/day/${today}`);
  await within(await theDay()).findByText(TITLE);
  await user.click(screen.getByRole("link", { name: m.common_tab_calendar() }));
  await todayCell();
  await waitUntilSaved(TITLE);
};

describe("app.offline.18: a tab of the old build holds the old database", () => {
  test("app.offline.18: the second window opened has the person's store, and what is written in it goes to the store and stays there", async () => {
    await usedOnce();
    await createLegacyDatabase();
    // a tab of the build before this one is open on the device: it holds `nabom` and does not let go when asked
    const oldTab = await holdOpen("nabom");
    cutConnection();

    // the first window asks the old database whether anything holds it, and leaves that question waiting
    await openApp("/calendar");
    await todayCell();
    // the second window (the installed app beside the browser tab) is the one that used to wait for it for ever
    const { user } = await openApp("/calendar");
    await todayCell();
    // dynamic on purpose, as `openApp`'s are: the modules are read anew for each launch, and the store asked is the open launch's own
    const store = await import("~/shared/outbox/db.ts");
    expect(store.openStoreOf(SEED_OWNER)).toBeDefined();

    await openToday(user);
    await addPlan(user, "비행기 모드에서 적은 일정");
    // the person's own store, not every database of the device: a new connection to the held `nabom` waits behind the question left to it
    expect(await rowsIn(storeNameOf(SEED_OWNER), "outbox")).toMatchObject([
      { operation: "plan-items.create" },
    ]);
    // the old database was not touched, nor made to go
    expect(await oldTab.rows("outbox")).toEqual([]);
    expect(await databasesOnDevice()).toContain("nabom");
    expect(screen.queryByText(m.errors_device_full())).toBeNull();
    // the screen still says why the old rows are left where they are
    expect(screen.getByText(m.sync_store_held())).toBeTruthy();
  }, 20_000);
});
