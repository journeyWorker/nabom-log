// @vitest-environment jsdom
/**
 * The design review of ds-base, round 3 (the private `3-critic.json`): what each finding asks of the
 * screen, asked of the app opened as a person opens it. What only a browser can measure (the boxes of the head at 360px
 * and 390px) is in `design-appbar-browser.test.ts`. The scenarios are `app.design.39` and after.
 */
import { describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf } from "~/shared/lib/dates.ts";
import {
  goOffline,
  goOnline,
  keptReadsAreOld,
  openApp,
  screen,
  serverFailsReadsOf,
  useApp,
  waitFor,
  waitUntilSaved,
  within,
  theDay,
} from "./support/dom.tsx";
import { slotIsEmpty } from "./support/status.ts";

useApp();

const GROWTH = `/growth?m=${monthOf(todayOf())}`;

/** The launch's reads have all ended (none is on its way). */
const readsHaveEnded = async (): Promise<void> => {
  // dynamic on purpose: `openApp` reads the modules anew for each launch, so a static import would hold the client of a launch that is closed
  const { queryClient } = await import("~/app/query-client.ts");
  expect(queryClient.isFetching()).toBe(0);
};

/** The growth tab seen with a connection, kept by the device, and the app closed: what it kept is old, so the next open asks again. */
const seenOnce = async (): Promise<void> => {
  await openApp(GROWTH);
  await screen.findByText(m.growth_card_plans());
  // the months read so far are an infinite read: its first page's mark (`undefined`) is `null` once the device has kept it
  await waitUntilSaved('"pageParams"');
  await keptReadsAreOld();
};

/** Every address the app asks the server for from now on. */
const watchRequests = (): (() => ReadonlyArray<URL>) => {
  const real = globalThis.fetch;
  const asked: Array<URL> = [];
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    asked.push(
      new URL(
        typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
        location.origin,
      ),
    );
    return real(input, init);
  });
  onTestFinished(() => spy.mockRestore());
  return () => asked;
};

/** Nothing on the screen says there is no connection: not the slot, not the line of the moment. */
const saysNoConnection = (): boolean =>
  screen.queryByRole("button", { name: m.sync_offline() }) !== null ||
  screen.queryByText(m.sync_offline_moment()) !== null;

describe("app.design.39: C-425: no connection is said only when the server could not be reached", () => {
  test("app.design.39: the growth tab opened again with its months kept on the device asks the first page with no cursor and says nothing of the connection", async () => {
    await seenOnce();
    const asked = watchRequests();
    await openApp(GROWTH);
    await screen.findByText(m.growth_card_plans());
    await waitFor(readsHaveEnded, { timeout: 6000 });
    const paged = asked()
      .filter((url) => url.pathname === "/v1/insights")
      .map((url) => url.search);
    expect(paged.length, "the tab asked the server again").toBeGreaterThan(0);
    // the first page has no cursor: `null` is "no page before", not a value that goes out as the word
    expect(
      paged.filter((search) => search.includes("cursor=")),
      "a request carries a cursor",
    ).toEqual([]);
    expect(saysNoConnection(), "the screen says there is no connection").toBe(false);
    slotIsEmpty();
  });

  test("app.design.39: a read the server answers with a refusal (422) is not a missing connection: the slot is empty and the line does not come", async () => {
    await seenOnce();
    const refused = serverFailsReadsOf('"asOf"', "QUERY_INVALID");
    await openApp(GROWTH);
    await screen.findByText(m.growth_card_plans());
    await waitFor(
      async () => {
        expect(refused.failed(), "the server was not asked").toBeGreaterThan(0);
        await readsHaveEnded();
      },
      { timeout: 8000 },
    );
    expect(saysNoConnection(), "the screen says there is no connection").toBe(false);
    slotIsEmpty();
  });
});

describe("app.design.40: C-426: the line of the moment the connection goes is in the head that is on top, left of the status slot", () => {
  test("app.design.40: on the month the line is in the month's head; with a day open it is in the day's head only, once, right before the slot", async () => {
    await openApp(`/calendar?m=${monthOf(todayOf())}`);
    await screen.findByRole("heading", { level: 1 });
    goOffline();
    const onMonth = (await screen.findByText(m.sync_offline_moment())).closest(
      "[data-slot=status-bubble]",
    );
    expect(onMonth?.closest("[data-slot=app-bar]"), "the line is in a head").not.toBeNull();
    expect(
      onMonth
        ?.closest("[data-slot=status-bubble-place]")
        ?.nextElementSibling?.getAttribute("data-slot"),
    ).toBe("status-slot");
    await waitFor(() => expect(screen.queryByText(m.sync_offline_moment())).toBeNull(), {
      timeout: 5000,
    });
    goOnline();
    await openApp(`/day/${todayOf()}`);
    const layer = await theDay();
    await within(layer).findByRole("heading", { level: 1 });
    goOffline();
    const lines = await screen.findAllByText(m.sync_offline_moment());
    expect(lines, "the line is said once").toHaveLength(1);
    const line = lines[0]?.closest("[data-slot=status-bubble]") as HTMLElement;
    const head = line.closest("[data-slot=app-bar]");
    expect(head, "the line is in a head").not.toBeNull();
    expect(layer.contains(head), "the head is the day's").toBe(true);
    expect(
      line
        .closest("[data-slot=status-bubble-place]")
        ?.nextElementSibling?.getAttribute("data-slot"),
    ).toBe("status-slot");
    expect(line.className).toContain("absolute");
  });
});
