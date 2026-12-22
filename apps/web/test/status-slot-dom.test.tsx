// @vitest-environment jsdom
import { act } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import {
  goOffline,
  goOnline,
  openApp,
  screen,
  serverDoes,
  serverUses,
  settle,
  useApp,
  waitFor,
  waitingWrites,
  within,
  theDay,
} from "./support/dom.tsx";
import { watchPlace } from "./support/flicker.ts";
import { openStatus, said, slotButton, slotIsEmpty, slotPlace } from "./support/status.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf } from "~/shared/lib/dates.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";
import { deviceOf } from "./support/device-store.ts";
import { seedFeedback } from "../mocks/feedback/index.ts";

useApp();

import { distinctDay } from "./support/distinct-day.ts";

const today = todayOf();
const OWNER = "usr_seed001";

/** Writes of the signed-in person (the mock's) that have not gone: they wait on the device. */
const waiting = (count: number, from = 0): Promise<unknown> =>
  deviceOf().outbox.bulkAdd(
    Array.from({ length: count }, (_, index) => ({
      key: `key-${from + index}`,
      owner: OWNER,
      operation: "days.line",
      input: { id: distinctDay(`줄 ${from + index}`), text: `줄 ${from + index}` },
      createdAt: Date.now() + from + index,
    })),
  );

/** A write the server refused, kept on the device. */
const refused = (): Promise<unknown> =>
  deviceOf(OWNER).rejected.add({
    owner: OWNER,
    operation: "plan-items.complete",
    input: { id: newId("itm"), today },
    code: "PLAN_ITEM_NOT_FOUND",
    message: "x",
    createdAt: Date.now(),
  });

const pending = (count: number): string => m.sync_pending({ count });
const rejected = (count: number): string => m.sync_rejected({ count });
const offline = m.sync_offline();

const discOf = (button: HTMLElement): string =>
  button.querySelector("[data-slot=status-disc]")?.className ?? "";

describe("app.design.30: the status slot says the most important status, with its sentence for a name", () => {
  test("app.design.30: no connection and waiting records: the sentence has both, the mark has the count of the records, in the colour of no connection", async () => {
    await waiting(3);
    goOffline();
    await openApp("/settings");
    const button = await slotButton(said(offline, pending(3)));
    // no connection is the warning role and its mark; the number is the count of the records that wait
    expect(discOf(button)).toContain("bg-warning");
    expect(within(button).getByText("3")).toBeTruthy();
    // the slot is the only place that says it: no band, no link on the screen
    expect(screen.queryByRole("link", { name: new RegExp(pending(3)) })).toBeNull();
    expect(screen.queryByText(offline)).toBeNull();
    // with no connection the writes wait: the pill stands still (app.design.73)
    expect(button.querySelector("[data-slot=status-pulse]")).toBeNull();
  });

  test("app.design.30: a refused record is the most important: error colour, its own count, and a dot that says there is more", async () => {
    await waiting(2);
    await refused();
    goOffline();
    await openApp("/settings");
    const button = await slotButton(said(rejected(1), offline, pending(2)));
    expect(discOf(button)).toContain("bg-error");
    expect(within(button).getByText("1")).toBeTruthy();
    expect(button.querySelector("[data-slot=status-more]")).not.toBeNull();
  });

  test("app.design.30: waiting records alone with a connection are the info colour, and one status alone has no dot", async () => {
    // the server cannot take a report now (503): it stays on the device with a connection, and is a status once it has waited
    serverDoes("tracker-unset");
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"], shouldAdvanceTime: true });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const [first] = seedFeedback(today);
    if (first === undefined) throw new Error("the mock seeds no report to take a context from");
    await deviceOf().outbox.add({
      key: uuidv7(),
      owner: OWNER,
      operation: "feedback-reports.create",
      input: { id: newId("fbk"), kind: "bug", text: "서버가 못 받는 제보", context: first.context },
      createdAt: Date.now(),
    });
    // the clock of the two seconds starts as the app opens: the launch is not waited for
    await openApp("/settings", { frame: true });
    await act(() => vi.advanceTimersByTimeAsync(1500));
    expect(await waitingWrites()).toHaveLength(1);
    slotIsEmpty();
    await act(() => vi.advanceTimersByTimeAsync(1000));
    const button = await slotButton(pending(1));
    expect(discOf(button)).toContain("bg-notice");
    expect(button.querySelector("[data-slot=status-more]")).toBeNull();
    // with a connection they are going up: the pill pulses (app.design.73)
    expect(button.querySelector("[data-slot=status-pulse]")).not.toBeNull();
  });

  test("app.design.30: with a connection a write that goes up as it is pressed never makes a status", async () => {
    // the slot's button is watched from before the app opens: a status that shows for an instant is a status
    const seen: Array<string> = [];
    const watch = new MutationObserver(() => {
      const button = document.querySelector("[data-slot=status-slot] button");
      const label = button?.getAttribute("aria-label") ?? "";
      if (label.includes(m.sync_pending({ count: 2 }))) seen.push(label);
    });
    watch.observe(document.body, { childList: true, subtree: true });
    onTestFinished(() => watch.disconnect());
    await waiting(2);
    await openApp("/settings");
    await waitFor(async () => expect(await waitingWrites()).toEqual([]), { timeout: 4000 });
    await settle(300);
    expect(seen).toEqual([]);
    // (the mock refuses these two lines: the refused records are a status of their own, and that is not what is asked here)
    expect(slotPlace().querySelector("button")?.getAttribute("aria-label") ?? "").not.toContain(
      "아직 올리지 못한",
    );
  });

  test("app.design.30: the place is there and holds nothing when there is no status, and the connection coming back takes the status away", async () => {
    goOffline();
    await openApp("/settings");
    await slotButton(offline);
    goOnline();
    await waitFor(() => slotIsEmpty());
    expect(slotPlace().className).toContain("size-target");
  });
});

describe("app.design.30: pressed, the slot opens a sheet with a line for each status", () => {
  test("app.design.30: the sheet has the connection, the waiting records and the refused ones, and the two counts lead to the list", async () => {
    await waiting(3);
    await refused();
    goOffline();
    const { user } = await openApp("/settings");
    const sheet = await openStatus(user, said(rejected(1), offline, pending(3)));
    expect(within(sheet).getByText(offline)).toBeTruthy();
    const waitingLink = within(sheet).getByRole("link", { name: new RegExp(pending(3)) });
    expect(waitingLink.getAttribute("href")).toBe("/rejected");
    const refusedLink = within(sheet).getByRole("link", { name: new RegExp(rejected(1)) });
    expect(refusedLink.getAttribute("href")).toBe("/rejected");
    expect(within(sheet).getAllByText(m.sync_open_list())).toHaveLength(2);
    // the way to the list: the sheet closes and the list is there; on the list it is the list that says them
    await user.click(refusedLink);
    await screen.findByRole("heading", { name: rejected(1) });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: m.sync_status_title() })).toBeNull(),
    );
    await slotButton(offline);
    expect(screen.queryByRole("button", { name: new RegExp(rejected(1)) })).toBeNull();
  });

  test("app.design.30: a screen that draws what was last seen says it in the sheet, once", async () => {
    goOffline();
    const { user } = await openApp(`/calendar?m=${monthOf(today)}`);
    const sheet = await openStatus(user, offline);
    expect(within(sheet).getAllByText(m.sync_last_seen())).toHaveLength(1);
    expect(screen.queryByText(m.sync_last_seen(), { selector: "[role=status]" })).toBeNull();
  });

  test("app.design.30: a sign-out the server has not heard is a line with 다시 시도, and it is gone when the server has heard it", async () => {
    goOffline();
    const { user } = await openApp("/settings");
    // the launch's own module: a closed app keeps nothing in memory, and the test reads the one that is open
    const device = await import("~/shared/auth/device.ts");
    await act(async () => {
      await device.startLogout();
    });
    const sheet = await openStatus(user, said(offline, m.sync_logout_waiting()));
    expect(within(sheet).getByText(m.sync_logout_waiting())).toBeTruthy();
    expect(within(sheet).getByText(m.sync_logout_waiting_detail())).toBeTruthy();
    goOnline();
    await user.click(within(sheet).getByRole("button", { name: m.common_retry() }));
    await waitFor(() => expect(device.logoutWaiting()).toBe(false), { timeout: 5000 });
  });

  test("app.design.30: a sign-out the server is hearing is not said to wait: with a connection nothing of it is drawn while the answer is on its way", async () => {
    let answer = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    let heard = false;
    serverUses(
      http.post("*/api/auth/sign-out", async () => {
        heard = true;
        await held;
        return HttpResponse.json({ success: true });
      }),
    );
    await openApp("/settings");
    await screen.findByRole("button", { name: m.auth_logout() });
    const device = await import("~/shared/auth/device.ts");
    // any place that would say it: the row of the settings, the slot of the head
    const saying = watchPlace(
      () => document.body,
      (body) =>
        String(
          (body.textContent ?? "").includes(m.sync_logout_waiting()) ||
            body.querySelector(`[aria-label*="${m.sync_logout_waiting()}"]`) !== null,
        ),
    );
    // an act of its own for the press: what it changes is drawn when it ends, while the answer is still held
    let leaving: Promise<"done" | "pending"> | undefined;
    await act(async () => {
      leaving = device.startLogout();
    });
    await waitFor(() => expect(heard).toBe(true));
    await settle(50);
    // no other request may leave meanwhile, whatever the screens say
    expect(device.logoutWaiting()).toBe(true);
    answer();
    await act(async () => {
      expect(await leaving).toBe("done");
    });
    expect(device.logoutWaiting()).toBe(false);
    expect(saying.looks()).toEqual(["false"]);
  });

  test("app.design.30: an app out of date is a line with 새로 열기", async () => {
    await waiting(1);
    serverDoes("unsupported");
    const { user } = await openApp("/settings");
    const sheet = await openStatus(user, new RegExp(m.errors_unsupported_title()));
    expect(within(sheet).getByText(m.errors_unsupported_detail())).toBeTruthy();
    expect(within(sheet).getByRole("button", { name: m.errors_reload() })).toBeTruthy();
  });

  test("app.design.30: the slot is a press target of 44px at least, a button that opens a dialog", async () => {
    goOffline();
    await openApp("/settings");
    const button = await slotButton(offline);
    expect(button.className).toContain("size-11");
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
  });
});

describe("app.design.30: a reader is told once when the status changes, and not again while it stays", () => {
  test("app.design.30: no connection is said politely once, more waiting records are not said again, a refused one is an alert", async () => {
    const polite: Array<string> = [];
    const alerts: Array<string> = [];
    const watch = new MutationObserver(() => {
      for (const region of document.querySelectorAll("[data-slot=status-live]")) {
        const text = region.textContent ?? "";
        const list = region.getAttribute("role") === "alert" ? alerts : polite;
        if (text !== "" && list.at(-1) !== text) list.push(text);
      }
    });
    watch.observe(document.body, { childList: true, subtree: true, characterData: true });
    onTestFinished(() => watch.disconnect());
    goOffline();
    await openApp("/settings");
    await slotButton(offline);
    expect(polite).toEqual([offline]);
    // records pile up while it is offline: the status changes (a new line), the count only grows after that
    await waiting(1);
    await slotButton(said(offline, pending(1)));
    await waiting(2, 1);
    await slotButton(said(offline, pending(3)));
    await settle(300);
    expect(polite).toEqual([offline, said(offline, pending(1))]);
    expect(alerts).toEqual([]);
    await refused();
    await slotButton(said(rejected(1), offline, pending(3)));
    await waitFor(() => expect(alerts).toEqual([said(rejected(1), offline, pending(3))]));
    // the polite region says nothing of it: one place says it
    expect(document.querySelector("[role=status][data-slot=status-live]")?.textContent).toBe("");
  });
});

describe("app.design.29: no band is left: nothing says a status in the flow of a screen", () => {
  const noBands = (): void => {
    expect(document.querySelector("[data-slot=band-slot]")).toBeNull();
    expect(document.querySelector("[data-band-stack]")).toBeNull();
    expect(document.querySelector("[data-slot=alert]")).toBeNull();
  };

  test("app.design.29: the shell, the growth tab, the day's page and a page shell with no connection and records waiting have a slot in each head and no band", async () => {
    await waiting(2);
    goOffline();
    await openApp(`/growth?m=${monthOf(today)}`);
    await slotButton(said(offline, pending(2)));
    await settle(300);
    noBands();
    expect(document.querySelectorAll("[data-slot=app-bar] [data-slot=status-slot]")).toHaveLength(
      document.querySelectorAll("[data-slot=app-bar]").length,
    );
    // the growth tab's own words of "last seen" are not drawn on the screen: they are a line of the sheet
    expect(screen.queryByText(m.sync_last_seen())).toBeNull();
  });

  test("app.design.29: the day's page, in the day tab, has its own slot that says what the shell's says", async () => {
    await waiting(2);
    goOffline();
    const { user } = await openApp(`/day/${today}`);
    const day = await theDay();
    const button = await slotButton(said(offline, pending(2)), day);
    expect(button.closest("main")).toBe(day);
    noBands();
    const sheet = await openStatus(user, said(offline, pending(2)), day);
    expect(within(sheet).getAllByText(m.sync_last_seen())).toHaveLength(1);
  });

  test("app.design.29: a page shell has a slot in its own head, once, over the shell's", async () => {
    await waiting(2);
    goOffline();
    await openApp("/routines/new");
    const page = (await screen.findByRole("heading", { name: m.routine_add() })).closest(
      "[data-scroll-restoration-id=page]",
    ) as HTMLElement;
    await slotButton(said(offline, pending(2)), page);
    expect(page.querySelectorAll("[data-slot=status-slot]")).toHaveLength(1);
    noBands();
  });
});
