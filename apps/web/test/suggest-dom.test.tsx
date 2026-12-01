// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf, weekStartOf } from "~/shared/lib/dates.ts";
import {
  mockState,
  openApp,
  screen,
  serverBackToMock,
  serverFailsReadsOf,
  serverIs,
  settle,
  useApp,
  waitFor,
  waitingWrites,
} from "./support/dom.tsx";

useApp();

const today = todayOf();
const [year, month] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
/* the disclosure is named by its words and what pressing it does (보기, 접기) */
const row = (count: number) => new RegExp(`^${m.suggest_row({ count })}`);
const card = () => screen.queryByRole("button", { name: row(4) });
/* the card's sentence with any count: the list's own name (`언젠가`) is also the mark a plan moved there leaves on its day */
const sentence = new RegExp(m.suggest_row({ count: 0 }).replace("0", "\\d+"));
const calendar = () => screen.findByRole("group", { name: m.calendar_grid_label({ year, month }) });
/* the card is drawn with the calendar, never slid in by a read that lands after it (D40): it is there when the plans were already read, as a device that has opened the calendar before has them */
const openWithPlansKept = async (): Promise<Awaited<ReturnType<typeof openApp>>> => {
  await openApp("/calendar");
  await calendar();
  await settle();
  return openApp("/calendar");
};
const shownPeriods = (): ReadonlyArray<string> =>
  (
    JSON.parse(localStorage.getItem("nabom.prefs.v1") ?? "{}") as {
      state?: { suggestShown?: string[] };
    }
  ).state?.suggestShown ?? [];

describe("schedule.suggest.03: the card of what waits in 언젠가", () => {
  test("schedule.suggest.03: the first open of a new week shows the card with the plans that wait, and each can be chosen", async () => {
    const { user } = await openWithPlansKept();
    const open = await screen.findByRole("button", { name: row(4) });
    expect(open.getAttribute("aria-expanded")).toBe("false");
    await user.click(open);
    const group = await screen.findByRole("group", { name: m.suggest_title() });
    expect(group.textContent).toContain("사진 앨범 만들기");
    expect(group.textContent).toContain("옷장 정리");
    expect((await screen.findAllByRole("checkbox")).length).toBe(4);
    // each plan is its own choice: with none chosen there is no date to pick, with one chosen there is
    const pickDate = () => screen.getByRole("button", { name: m.suggest_pick_date() });
    expect(pickDate().hasAttribute("disabled")).toBe(true);
    expect(screen.getByText(m.suggest_pick_reason())).toBeTruthy();
    const wanted = screen.getByRole("checkbox", { name: "옷장 정리" });
    await user.click(wanted);
    expect(wanted.getAttribute("aria-checked")).toBe("true");
    expect(pickDate().hasAttribute("disabled")).toBe(false);
    expect(screen.queryByText(m.suggest_pick_reason())).toBeNull();
    expect(
      screen.getByRole("checkbox", { name: "사진 앨범 만들기" }).getAttribute("aria-checked"),
    ).toBe("false");
    // the week and the month are written on this device
    expect(shownPeriods()).toEqual([`w:${weekStartOf(today)}`, `m:${monthOf(today)}`]);
  });
});

describe("schedule.suggest.04: the same week opened again", () => {
  test("schedule.suggest.04: a card that was shown and closed does not come back on the next open of the same week, and comes back where nothing was kept", async () => {
    const first = await openWithPlansKept();
    await first.user.click(await screen.findByRole("button", { name: row(4) }));
    await first.user.click(await screen.findByRole("button", { name: m.suggest_close() }));
    await waitFor(() => expect(card()).toBeNull());
    await openApp("/calendar");
    await calendar();
    await settle();
    expect(card()).toBeNull();
    // the same open on a device that kept nothing of the week does show it: the card was not missing for being slow
    localStorage.removeItem("nabom.prefs.v1");
    await openApp("/calendar");
    expect(await screen.findByRole("button", { name: row(4) })).toBeTruthy();
  });
});

describe("schedule.suggest.05: closing the card", () => {
  test("schedule.suggest.05: 닫기 takes the card away and nothing changes: no write waits on the device, the server has none, 언젠가 is as it was", async () => {
    const before = mockState().items.length;
    const { user } = await openWithPlansKept();
    await user.click(await screen.findByRole("button", { name: row(4) }));
    await user.click(await screen.findByRole("button", { name: m.suggest_close() }));
    await waitFor(() => expect(card()).toBeNull());
    expect(await waitingWrites()).toEqual([]);
    expect(mockState().head).toBe(0);
    expect(mockState().items.length).toBe(before);
    const somedays = mockState().items.filter((item) => item.placement.kind === "someday");
    expect(somedays.length).toBe(4);
  });
});

describe("schedule.suggest.06: a card that was only looked at", () => {
  test("schedule.suggest.06: seeing the card and closing the app, the same week's next open has no card and nothing was written", async () => {
    await openWithPlansKept();
    await screen.findByRole("button", { name: row(4) });
    expect(shownPeriods()).toContain(`w:${weekStartOf(today)}`);
    await openApp("/calendar");
    await calendar();
    await settle();
    expect(card()).toBeNull();
    expect(await waitingWrites()).toEqual([]);
    expect(mockState().head).toBe(0);
  });
});

describe("schedule.suggest.07: nothing waits in 언젠가", () => {
  test("schedule.suggest.07: no card and no sentence, and the period is not used up", async () => {
    serverIs({
      seed: (state) => {
        state.items = state.items.filter((item) => item.placement.kind !== "someday");
      },
    });
    await openApp("/calendar");
    await calendar();
    await settle();
    expect(screen.queryByRole("region", { name: m.suggest_title() })).toBeNull();
    expect(document.body.textContent).not.toMatch(sentence);
    expect(shownPeriods()).toEqual([]);
  });
});

describe("schedule.suggest.08: a plan moved out of a day", () => {
  test("schedule.suggest.08: the plan that was moved to 언젠가 is on the card like one written there", async () => {
    serverIs({
      seed: (state) => {
        state.items = state.items.filter(
          (item) => item.placement.kind !== "someday" || item.movedFrom !== undefined,
        );
      },
    });
    const { user } = await openWithPlansKept();
    await user.click(await screen.findByRole("button", { name: row(1) }));
    const group = await screen.findByRole("group", { name: m.suggest_title() });
    expect(group.textContent).toContain("옷장 정리");
  });
});

describe("schedule.suggest.09: the plans that wait cannot be read", () => {
  test("schedule.suggest.09: the calendar opens without a card, nothing is written, and the period is not used up: the next open with the server back shows the card", async () => {
    const refusing = serverFailsReadsOf(`"placement":"someday"`);
    await openApp("/calendar");
    await calendar();
    await waitFor(() => expect(refusing.failed()).toBeGreaterThan(0), { timeout: 4000 });
    await settle(1500);
    // the calendar is the calendar: today's cell is there, and no card or sentence of the card
    expect(
      await screen.findByRole("button", { name: new RegExp(`^${m.calendar_cell_today()}, `) }),
    ).toBeTruthy();
    expect(card()).toBeNull();
    expect(document.body.textContent).not.toMatch(sentence);
    expect(shownPeriods()).toEqual([]);
    expect(await waitingWrites()).toEqual([]);
    expect(mockState().head).toBe(0);
    // the week was not marked as shown: with the read answering again the card is there
    serverBackToMock();
    await openWithPlansKept();
    expect(await screen.findByRole("button", { name: row(4) })).toBeTruthy();
  });
});

describe("schedule.suggest.10: the calendar is not moved by a read that lands late", () => {
  test("schedule.suggest.10: a calendar opened before the plans that wait were read gets no card when they land, and the week is not used up", async () => {
    await openApp("/calendar");
    await calendar();
    await settle(1200);
    expect(card()).toBeNull();
    expect(shownPeriods()).toEqual([]);
  });
});
