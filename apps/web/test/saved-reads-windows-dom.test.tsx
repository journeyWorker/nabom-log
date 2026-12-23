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
  leaveApp,
  untilReadsHaveLanded,
  useApp,
  waitFor,
  waitingWrites,
  waitUntilSaved,
  within,
  theDay,
} from "./support/dom.tsx";
import { completePlan, todayCell } from "./support/flows.tsx";
import { deviceOf } from "./support/device-store.ts";
import { keeps } from "~/shared/auth/persist.ts";

useApp();

const today = todayOf();
const TITLE = "방 정리";
const DAY = `/day/${today}`;
const META_KEY = "nabom-query-meta";

/** The calendar and the day seen with a connection, kept by the device, and the app closed. */
const seenOnce = async (): Promise<void> => {
  const { user } = await openApp(DAY);
  await within(await theDay()).findByText(TITLE);
  await user.click(screen.getByRole("link", { name: m.common_tab_calendar() }));
  await todayCell();
  await waitUntilSaved(TITLE);
};

/** The device's copy of the reads as the text it is; nothing when it keeps none. */
const savedText = async (): Promise<string> => {
  const rows = (await deviceOf().queryCache.toArray()).filter((row) => row.key.startsWith("q:"));
  return rows.length === 0 ? "" : `[${rows.map((row) => row.value).join(",")}]`;
};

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

/** When the device's copy was last saved, by the clock of the window that saved it (every save stamps it). */
const savedAt = async (): Promise<number> => {
  const meta = await deviceOf().queryCache.get(META_KEY);
  return meta === undefined ? 0 : Number((JSON.parse(meta.value) as { openedAt: number }).openedAt);
};

/** The press has gone up and the reads that follow it have landed: nothing the app reads is older than the write. */
const writeIsRead = async (): Promise<void> => {
  // dynamic on purpose, as `openApp`'s are: the outbox and the query client are the open launch's own
  const { queryClient } = await import("~/app/query-client.ts");
  const { behind } = await import("~/shared/sync/touched.ts");
  await waitFor(
    async () => {
      expect(mockState().items.find((item) => item.title === TITLE)?.outcome).toBe("done");
      expect(await waitingWrites()).toEqual([]);
      // a read nobody has open is not read again now (it is when it opens): no read that is open lacks the write
      expect(behind(queryClient)).toBe(false);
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
    // the day's own read was open now: it is read again and saved. (A month nobody has open is read when it opens, so the copy may still hold the old one)
    await waitFor(async () => expect(await savedOutcomes()).toContain("done"), {
      timeout: 4000,
    });
    const before = await savedAt();

    // the window left behind saves what it holds (every read it made is older than the write)
    for (const query of behind.queryClient.getQueryCache().findAll())
      behind.queryClient.setQueryData(query.queryKey, query.state.data, {
        updatedAt: query.state.dataUpdatedAt + 1,
      });
    await waitFor(async () => expect(await savedAt()).toBeGreaterThan(before), { timeout: 4000 });
    expect(await savedOutcomes()).toContain("done");

    cutConnection();
    await openApp(DAY);
    const day = await theDay();
    expect(await within(day).findByLabelText(m.day_row_done({ title: TITLE }))).toBeTruthy();
  });

  describe("the rows a save keeps", () => {
    /* how far the journal had reached when the read was asked; `at` (the device's clock) is the other way round on purpose: it says nothing of the order */
    const row = (head: number | undefined, value: string) => ({
      key: "q:day",
      value,
      ...(head === undefined ? {} : { head }),
      at: Date.UTC(2026, 10, 27) - (head ?? 0),
    });

    test("app.offline.32: of a read the one asked last is kept whichever window saved it, the one being saved when they were asked at the same point of the journal, and a row with no point is replaced", () => {
      // another window read the day after the write this one has not heard of: this one's older read does not go over it
      expect(keeps(row(7, "after"), row(5, "before"))).toBe(false);
      expect(keeps(row(5, "before"), row(7, "after"))).toBe(true);
      expect(keeps(row(7, "held"), row(7, "mine"))).toBe(true);
      expect(keeps(undefined, row(7, "mine"))).toBe(true);
      expect(keeps(row(undefined, "held"), row(0, "mine"))).toBe(true);
    });

    test("app.offline.32: a row older than the time reads are kept for is let go at the next open, and the copy of before (one row) is split into rows", async () => {
      await seenOnce();
      const stale = {
        key: 'q:["old"]',
        value: JSON.stringify({
          queryKey: ["old"],
          queryHash: '["old"]',
          state: { data: "gone", dataUpdatedAt: 1000, dataUpdateCount: 1 },
        }),
        at: 1000,
      };
      const before = {
        key: "nabom-query-cache",
        value: JSON.stringify({
          buster: "x",
          clientState: {
            queries: [
              {
                queryKey: ["split"],
                queryHash: '["split"]',
                state: { data: "from-the-old-copy", dataUpdatedAt: Date.now(), dataUpdateCount: 1 },
              },
            ],
          },
        }),
      };
      await deviceOf().queryCache.bulkPut([stale, before]);
      await openApp(DAY);
      await waitFor(async () =>
        expect(await deviceOf().queryCache.get('q:["old"]')).toBeUndefined(),
      );
      expect(await deviceOf().queryCache.get("nabom-query-cache")).toBeUndefined();
      expect((await deviceOf().queryCache.get('q:["split"]'))?.value).toContain(
        "from-the-old-copy",
      );
    });
  });
});

describe("app.offline.33: the app goes to the back or away", () => {
  test("app.offline.33: a read that landed a moment after the last save is saved at once when the app is hidden and when the page goes, not a second later", async () => {
    await seenOnce();
    await openApp(DAY);
    // dynamic on purpose, as `openApp`'s are: the query client is the open launch's own
    const { queryClient } = await import("~/app/query-client.ts");
    /** The last save has just been made (the wait before the next one has begun), a read lands, and the app `goes`. */
    const savedAtOnce = async (n: number, goes: () => void): Promise<void> => {
      queryClient.setQueryData(["stickers.list", { n }, {}], `before-${n}`);
      await waitUntilSaved(`before-${n}`);
      queryClient.setQueryData(["stickers.list", { n: n + 1 }, {}], `after-${n}`);
      goes();
      await waitFor(async () => expect(await savedText()).toContain(`after-${n}`), {
        timeout: 500,
      });
    };

    onTestFinished(() => {
      Reflect.deleteProperty(document, "visibilityState");
    });
    await savedAtOnce(0, () => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "hidden",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    Reflect.deleteProperty(document, "visibilityState");
    await savedAtOnce(2, () => window.dispatchEvent(new Event("pagehide")));
  });

  test("app.offline.33: a calendar seen and left at once is on the device: the next open with no connection draws the month, not the reason it could not", async () => {
    await openApp("/calendar");
    // the month is drawn with its plans: the reads landed (a day with plans says how many)
    await untilReadsHaveLanded();
    await waitFor(async () =>
      expect((await todayCell()).getAttribute("aria-label")).toMatch(/일정 \d+개/),
    );
    // the app is left at once: the reads landed a moment ago, and the app's own second before a save has not run out
    await leaveApp();
    cutConnection();
    await openApp("/calendar");
    expect((await todayCell()).getAttribute("aria-label")).toMatch(/일정 \d+개/);
    expect(screen.queryByText(m.calendar_load_title())).toBeNull();
  });
});
