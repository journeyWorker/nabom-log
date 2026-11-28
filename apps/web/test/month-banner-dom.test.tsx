// @vitest-environment jsdom
import type { PlanItemState } from "@nabom/domain";
import { describe, expect, test } from "vite-plus/test";
import { characters } from "~/shared/brand/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, shiftMonth, todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import { device, openApp, screen, serverIs, useApp, waitFor, within } from "./support/dom.tsx";

useApp();

const thisMonth = monthOf(todayOf());
const lastMonth = shiftMonth(thisMonth, -1);
const earlier = shiftMonth(thisMonth, -2);

/** A plan left open (안함) on a day of `month`. */
const openPlan = (month: YearMonth, day: string): PlanItemState => {
  const id = newId("itm");
  const on = `${month}-${day}`;
  return {
    id,
    title: `안함 ${on}`,
    category: "todo",
    placement: { kind: "date", on },
    outcome: "open",
    chainRoot: id,
    chainRootOn: on,
  } as PlanItemState;
};

/**
 * The server of these tests holds only open plans in `months`. The seed has plans done in the last nine days, which are in
 * the month before this one on the first days of a month (the clock here is the real one), so they are taken out: what
 * the page says must not depend on the day the tests run.
 */
const withOpenPlansIn = (...months: ReadonlyArray<YearMonth>) =>
  serverIs({
    seed: (state) => {
      state.items = state.items.filter(
        (item) =>
          item.outcome !== "done" ||
          item.placement.kind !== "date" ||
          !months.includes(monthOf(item.placement.on)),
      );
      for (const month of months) {
        state.items.push(openPlan(month, "02"), openPlan(month, "03"), openPlan(month, "04"));
      }
    },
  });

/** The second picture of the pair on the page of a month: ttongguri, which jumps. */
const ttongguri = (): HTMLImageElement => {
  const pair = screen.getByRole("img", { name: m.growth_month_page_pair() });
  return pair.querySelectorAll("img")[1] as HTMLImageElement;
};

/**
 * Counts the times a picture on the screen turns into the jumping ttongguri, from now until `stop`. It is started
 * before the page is opened, so no jump of the first moments is missed.
 */
const watchJumps = (): { readonly count: () => number; readonly stop: () => void } => {
  let jumps = 0;
  const watch = new MutationObserver((records) => {
    for (const record of records)
      if (
        record.target instanceof HTMLImageElement &&
        record.target.getAttribute("src") === characters.ttongguri.jump
      )
        jumps += 1;
  });
  watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["src"] });
  return { count: () => jumps, stop: () => watch.disconnect() };
};

/**
 * Lets `ms` pass while the screen moves as it does for a person. Not `settle`: that runs inside `act`, which holds a
 * screen's updates back until it ends, so a jump that starts and ends inside it would never be on the screen.
 */
const watchFor = async (ms: number): Promise<void> => {
  const until = Date.now() + ms;
  await waitFor(() => expect(Date.now()).toBeGreaterThanOrEqual(until), {
    timeout: ms + 2000,
    interval: 25,
  });
};

const openMonthPage = async (
  user: Awaited<ReturnType<typeof openApp>>["user"],
  month: YearMonth,
) => {
  await user.click(await screen.findByRole("button", { name: m.growth_month_page_open() }));
  return screen.findByRole("dialog", {
    name: m.growth_month_page_title({ month: Number(month.slice(5)) }),
  });
};

describe("insight.banner.12: the page of a month", () => {
  test("insight.banner.12: this month has no way into its page, a month that is over opens it, and its last line is there although most was left open", async () => {
    withOpenPlansIn(lastMonth, thisMonth);
    const { user } = await openApp(`/calendar?m=${lastMonth}`);
    // the line under the calendar says that none of the plans was done
    const line = (await screen.findByText(/계획한 일/)).closest("p")?.textContent ?? "";
    expect(line).toMatch(/개 중 0개 해냄/);
    const page = await openMonthPage(user, lastMonth);
    expect(within(page).getByText(m.growth_month_page_green())).toBeTruthy();
    // and the page carries the same line
    expect(page.textContent).toContain(line);
    await user.click(within(page).getByRole("button", { name: m.common_close() }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // the month that is not over yet
    await openApp(`/calendar?m=${thisMonth}`);
    await screen.findByText(/계획한 일/);
    expect(screen.queryByRole("button", { name: m.growth_month_page_open() })).toBeNull();
  });
});

describe("insight.banner.13: ttongguri on the first opening of a month's page", () => {
  test("insight.banner.13: it sits, jumps once when the page of the month opens for the first time, and sits again", async () => {
    withOpenPlansIn(lastMonth);
    const { user } = await openApp(`/calendar?m=${lastMonth}`);
    const watching = watchJumps();
    await openMonthPage(user, lastMonth);
    expect(ttongguri().getAttribute("src")).toBe(characters.ttongguri.sit);
    await waitFor(() => expect(watching.count()).toBe(1), { timeout: 2000 });
    // it is over: ttongguri sits again, and has jumped no second time
    await waitFor(() => expect(ttongguri().getAttribute("src")).toBe(characters.ttongguri.sit), {
      timeout: 2000,
    });
    await watchFor(900);
    watching.stop();
    expect(watching.count()).toBe(1);
  });
});

describe("insight.banner.15: a month's page opened again", () => {
  test("insight.banner.15: ttongguri does not jump when the same month's page is opened again, nor after the app is closed and opened again, and jumps for a month never opened", async () => {
    withOpenPlansIn(lastMonth);
    const first = await openApp(`/calendar?m=${lastMonth}`);
    const page = await openMonthPage(first.user, lastMonth);
    await first.user.click(within(page).getByRole("button", { name: m.common_close() }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const again = watchJumps();
    await openMonthPage(first.user, lastMonth);
    await watchFor(900);
    expect(again.count()).toBe(0);
    again.stop();
    // the month is kept as opened on this device: after the app is closed and opened again it does not jump either
    const reopened = await openApp(`/calendar?m=${lastMonth}`);
    const restarted = watchJumps();
    await openMonthPage(reopened.user, lastMonth);
    await watchFor(900);
    expect(restarted.count()).toBe(0);
    restarted.stop();
    // another month that was never opened on this device still jumps: the stillness above is the month's, not the page's
    withOpenPlansIn(lastMonth, earlier);
    const other = await openApp(`/calendar?m=${earlier}`);
    const fresh = watchJumps();
    await openMonthPage(other.user, earlier);
    await waitFor(() => expect(fresh.count()).toBe(1), { timeout: 2000 });
    fresh.stop();
  });
});

describe("insight.banner.14: the page of a month with motion reduced", () => {
  test("insight.banner.14: with the device set to reduce motion ttongguri does not jump even on the first opening, and the page is the same", async () => {
    withOpenPlansIn(earlier);
    device.reduceMotion(true);
    const { user } = await openApp(`/calendar?m=${earlier}`);
    const watching = watchJumps();
    const page = await openMonthPage(user, earlier);
    expect(within(page).getByText(m.growth_month_page_green())).toBeTruthy();
    expect(ttongguri().getAttribute("src")).toBe(characters.ttongguri.sit);
    await watchFor(1200);
    watching.stop();
    expect(watching.count()).toBe(0);
    expect(ttongguri().getAttribute("src")).toBe(characters.ttongguri.sit);
  });
});
