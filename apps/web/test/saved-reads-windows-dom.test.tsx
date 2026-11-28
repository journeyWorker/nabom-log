// @vitest-environment jsdom
/**
 * The windows of one device save their reads into the one copy a closed app shows (QA round 4, P2-2: a day opened with no
 * connection showed the check as it was before the last one, which the server had already taken). Each test reads the
 * device's copy itself, then opens the app with no connection as a closed app is opened.
 */
import { describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import {
  cutConnection,
  mockState,
  openApp,
  screen,
  useApp,
  waitFor,
  waitingWrites,
  waitUntilSaved,
  within,
  theDay,
} from "./support/dom.tsx";
import { completePlan, todayCell } from "./support/flows.tsx";
import { deviceOf } from "./support/device-store.ts";
import { KEEP_FOR, mergeReads } from "~/shared/auth/persist.ts";

useApp();

const today = todayOf();
const TITLE = "방 정리";
const DAY = `/day/${today}`;
const CLIENT_KEY = "nabom-query-cache";

/** The calendar and the day seen with a connection, kept by the device, and the app closed. */
const seenOnce = async (): Promise<void> => {
  const { user } = await openApp(DAY);
  await within(await theDay()).findByText(TITLE);
  await user.click(screen.getByRole("link", { name: m.common_tab_calendar() }));
  await todayCell();
  await waitUntilSaved(TITLE);
};

/** The device's copy of the reads as the text it is; nothing when it keeps none. */
const savedText = async (): Promise<string> =>
  (await deviceOf().queryCache.get(CLIENT_KEY))?.value ?? "";

/** What the device's copy says the plan is: every `outcome` it holds for it (the month and the day each hold the plan). */
const savedOutcomes = async (): Promise<ReadonlyArray<string>> => {
  const text = await savedText();
  const found: Array<string> = [];
  const walk = (value: unknown): void => {
    if (typeof value !== "object" || value === null) return;
    if ("title" in value && value.title === TITLE && "outcome" in value)
      if (typeof value.outcome === "string") found.push(value.outcome);
    for (const inner of Object.values(value)) walk(inner);
  };
  walk(text === "" ? undefined : JSON.parse(text));
  return found;
};

/** When the device's copy was last saved, by the clock of the window that saved it. */
const savedAt = async (): Promise<number> => {
  const text = await savedText();
  const copy: unknown = text === "" ? undefined : JSON.parse(text);
  return typeof copy === "object" && copy !== null && "timestamp" in copy
    ? Number(copy.timestamp)
    : 0;
};

/** The press has gone up and the reads that follow it have landed: nothing the app reads is older than the write. */
const writeIsRead = async (): Promise<void> => {
  // dynamic on purpose, as `openApp`'s are: the outbox and the query client are the open launch's own
  const { appliedRows } = await import("~/shared/outbox/index.ts");
  const { queryClient } = await import("~/app/query-client.ts");
  await waitFor(
    async () => {
      expect(mockState().items.find((item) => item.title === TITLE)?.outcome).toBe("done");
      expect(await waitingWrites()).toEqual([]);
      expect(appliedRows()).toEqual([]);
      expect(queryClient.isFetching()).toBe(0);
    },
    { timeout: 8000, interval: 5 },
  );
};

describe("app.offline.32: windows of one device saving the reads", () => {
  test("app.offline.32: a window that holds an older read saves after the one that read the write, and a closed app opened with no connection shows the write", async () => {
    await seenOnce();
    // a window opened before the write: it brings the copy back as it was and reads nothing of the day again (a tab left behind)
    vi.resetModules();
    // dynamic on purpose: a window is a graph of modules of its own
    const { startDevice } = await import("~/app/start-device.ts");
    const behind = await import("~/app/query-client.ts");
    await startDevice();
    expect(await savedOutcomes()).toContain("open");

    // the app checks the plan off; the server takes it and the app reads it back, and the device's copy says so
    const { user } = await openApp(DAY);
    // the month was looked at in this window too, and the tab was left: what it read is read again once the write is applied
    await user.click(screen.getByRole("link", { name: m.common_tab_calendar() }));
    await todayCell();
    await user.click(screen.getByRole("link", { name: m.common_tab_day() }));
    await completePlan(user, TITLE);
    await writeIsRead();
    await waitFor(async () => expect(await savedOutcomes()).not.toContain("open"), {
      timeout: 4000,
    });
    const before = await savedAt();

    // the connection comes back for the window left behind: it asks who is signed in, and saves what it holds with that
    await behind.queryClient.refetchQueries({ queryKey: ["whoami"] });
    await waitFor(async () => expect(await savedAt()).toBeGreaterThan(before), { timeout: 4000 });
    expect(await savedOutcomes()).not.toContain("open");

    cutConnection();
    await openApp(DAY);
    const day = await theDay();
    expect(await within(day).findByLabelText(m.day_row_done({ title: TITLE }))).toBeTruthy();
  });

  describe("the copy a save keeps", () => {
    const NOW = Date.UTC(2026, 10, 27);
    const read = (hash: string, readAt: number, data: string) => ({
      queryHash: hash,
      queryKey: [hash],
      state: { data, dataUpdatedAt: readAt, status: "success" },
    });
    const copy = (reads: ReadonlyArray<object>, buster = "7") =>
      JSON.stringify({ timestamp: NOW, buster, clientState: { mutations: [], queries: reads } });

    test("app.offline.32: of each read the one made last is kept whichever window saved it, a read only one window has is kept, and what is not looked at is kept as written", () => {
      const held = copy([read("day", NOW - 10, "after"), read("month", NOW - 50, "old month")]);
      const mine = copy([read("day", NOW - 90, "before"), read("someday", NOW - 20, "only mine")]);
      const merged: unknown = JSON.parse(mergeReads(held, mine, NOW));
      expect(merged).toEqual({
        timestamp: NOW,
        buster: "7",
        clientState: {
          mutations: [],
          queries: [
            read("day", NOW - 10, "after"),
            read("month", NOW - 50, "old month"),
            read("someday", NOW - 20, "only mine"),
          ],
        },
      });
      // made at the same moment: the one being saved
      expect(
        JSON.parse(
          mergeReads(copy([read("day", NOW, "held")]), copy([read("day", NOW, "mine")]), NOW),
        ),
      ).toMatchObject({ clientState: { queries: [read("day", NOW, "mine")] } });
    });

    test("app.offline.32: a read older than the time reads are kept for is let go, and a copy that cannot be read or is of another version is not merged", () => {
      const stale = read("old", NOW - KEEP_FOR - 1, "gone");
      const held = read("month", NOW - 5, "held month");
      const fresh = read("day", NOW, "kept");
      expect(JSON.parse(mergeReads(copy([stale, held]), copy([fresh]), NOW))).toMatchObject({
        clientState: { queries: [held, fresh] },
      });
      const mine = copy([fresh]);
      expect(mergeReads(undefined, mine, NOW)).toBe(mine);
      expect(mergeReads("not a copy", mine, NOW)).toBe(mine);
      expect(mergeReads(copy([read("day", NOW + 1, "other")], "6"), mine, NOW)).toBe(mine);
    });
  });
});

describe("app.offline.33: the app goes to the back or away", () => {
  const goesToTheBack = (how: "pagehide" | "hidden"): void => {
    if (how === "pagehide") {
      window.dispatchEvent(new Event("pagehide"));
      return;
    }
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => how });
    onTestFinished(() => {
      Reflect.deleteProperty(document, "visibilityState");
    });
    document.dispatchEvent(new Event("visibilitychange"));
  };

  test.each(["pagehide", "hidden"] as const)(
    "app.offline.33: a read that landed a moment after the last save is saved at once when the app goes away (%s), not a second later",
    async (how) => {
      await seenOnce();
      await openApp(DAY);
      // dynamic on purpose, as `openApp`'s are: the query client is the open launch's own
      const { queryClient } = await import("~/app/query-client.ts");
      // the last save has just been made: the wait before the next one has begun
      queryClient.setQueryData(["last-save"], "one");
      await waitUntilSaved("one");
      // a read lands now; the app goes away before the wait is over
      queryClient.setQueryData(["last-read"], "two");
      goesToTheBack(how);
      await waitFor(async () => expect(await savedText()).toContain("two"), { timeout: 500 });
    },
  );
});
