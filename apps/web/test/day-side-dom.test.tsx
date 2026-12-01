// @vitest-environment jsdom
import { expect } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  device,
  goTo,
  mockState,
  openApp,
  screen,
  settle,
  theDayAsDrawn,
  untilSettled,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import {
  blocks,
  dayAt,
  dayHolds,
  hourButton,
  past,
  plan,
  scenario,
  today,
  daysOpenAsTimetable,
} from "./support/day-world.ts";

useApp();
daysOpenAsTimetable();

scenario(
  "app.day.23",
  "from 600px a block opens the plan in the column at the right with the day still there, another block takes its place, × closes it, and folding makes it the whole screen as the same element",
  async () => {
    dayHolds(past, [
      plan(past, "독서 모임", { when: { kind: "timed", start: "19:30", end: "21:30" } }),
      plan(past, "병원", { when: { kind: "timed", start: "10:00", end: "11:00" } }),
    ]);
    device.viewport(802, 740);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    const scroller = day.querySelector("[data-slot=day-scroll]") as HTMLElement;
    await waitFor(() => expect(blocks(day)).toHaveLength(2));
    const open = (title: string) =>
      user.click(within(day).getByRole("button", { name: m.day_detail({ title }) }));
    await open("독서 모임");
    const heading = await screen.findByRole("heading", {
      level: 1,
      name: m.day_form_title_edit(),
    });
    expect(window.location.pathname).toMatch(new RegExp(`^/day/${past}/items/`));
    // the page stands in the column at the right, in the flow and not over the window
    const side = document.querySelector("[data-slot=column-side]") as HTMLElement;
    const root = heading.closest("[data-scroll-restoration-id=page]") as HTMLElement;
    expect(side.contains(root)).toBe(true);
    expect(root.className).toContain("two:static");
    // the day is still there, the same element, and not held behind the page
    expect(await theDayAsDrawn(past)).toBe(day);
    expect(day.querySelector("[data-slot=day-scroll]")).toBe(scroller);
    expect(day.closest("[inert]")).toBeNull();
    expect(hourButton(day, `${m.time_pm()} 2시`).closest("[inert]")).toBeNull();
    expect(
      ((await screen.findByRole("textbox", { name: m.day_title_label() })) as HTMLInputElement)
        .value,
    ).toBe("독서 모임");
    // a way out that closes
    expect(screen.getByRole("button", { name: m.common_close() })).toBeTruthy();
    // another block takes the place of the page: the way back is still the day
    const entries = window.history.length;
    await open("병원");
    await waitFor(async () =>
      expect(
        ((await screen.findByRole("textbox", { name: m.day_title_label() })) as HTMLInputElement)
          .value,
      ).toBe("병원"),
    );
    expect(window.history.length).toBe(entries);
    // folded: the same page is the whole screen, and its way out is the arrow
    const title = screen.getByRole("textbox", { name: m.day_title_label() });
    device.viewport(390, 844);
    await settle(100);
    expect(screen.getByRole("textbox", { name: m.day_title_label() })).toBe(title);
    expect(screen.getByRole("button", { name: m.common_back() })).toBeTruthy();
    expect(
      (
        screen
          .getByRole("heading", { level: 1, name: m.day_form_title_edit() })
          .closest("[data-scroll-restoration-id=page]") as HTMLElement
      ).className,
    ).toContain("fixed");
    device.viewport(802, 740);
    await settle(100);
    expect(screen.getByRole("textbox", { name: m.day_title_label() })).toBe(title);
    await user.click(screen.getByRole("button", { name: m.common_close() }));
    await waitFor(() => expect(window.location.pathname).toBe(dayAt(past)));
    await waitFor(() => expect(document.querySelector("[data-slot=side-place]")).not.toBeNull());
    expect(day.isConnected).toBe(true);
  },
);

scenario(
  "app.day.24",
  "a plan made with a title alone gets its repeat on its own page: the row waits for what was changed to be saved, opens the sheet, and the one write makes the rule from the plan",
  async () => {
    const made = plan(today, "병원 가기", { category: "todo" });
    dayHolds(today, [made]);
    const { user } = await openApp(`/day/${today}/items/${made.id}`);
    const row = () =>
      screen.findByRole("button", {
        name: new RegExp(`^${m.repeat_label()} ${m.repeat_off()}`),
      });
    // what was changed and is not saved goes with the plan: the row waits and says so
    const title = await screen.findByRole("textbox", { name: m.day_title_label() });
    await user.type(title, " 예약");
    expect(((await row()) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(m.repeat_after_save())).toBeTruthy();
    await user.clear(title);
    await user.type(title, "병원 가기");
    await waitFor(async () => expect(((await row()) as HTMLButtonElement).disabled).toBe(false));
    await user.click(await row());
    const day = m.repeat_day_option({ day: Number(today.slice(8)) });
    expect(await screen.findByText(m.repeat_sheet_detail({ day }))).toBeTruthy();
    await user.click(screen.getByRole("button", { name: m.repeat_make() }));
    await untilSettled();
    // one write, decided whole by the server: the rule from the plan, and the plan is gone
    expect(mockState().series).toHaveLength(1);
    expect(mockState().series[0]).toMatchObject({ title: "병원 가기", start: today });
    expect(mockState().items.some((item) => item.title === "병원 가기")).toBe(false);
    await waitFor(() => expect(window.location.pathname).toBe(dayAt(today)));
  },
);

scenario(
  "app.day.26",
  "the day is the one main of the window and a plan beside it is an aside with its name, as one landmark and not two mains; under 600px the plan alone is the main",
  async () => {
    dayHolds(past, [plan(past, "병원", { when: { kind: "timed", start: "10:00", end: "11:00" } })]);
    device.viewport(802, 740);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    expect(day.tagName).toBe("MAIN");
    expect(screen.getAllByRole("main")).toHaveLength(1);
    await waitFor(() => expect(blocks(day)).toHaveLength(1));
    await user.click(within(day).getByRole("button", { name: m.day_detail({ title: "병원" }) }));
    const side = await screen.findByRole("complementary", { name: m.day_side_label() });
    expect(within(side).getByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.getAllByRole("main")).toHaveLength(1);
  },
);

scenario(
  "app.day.33",
  "a page over the day (the look back, a plan under 600px) holds the day behind it with inert and aria-hidden, so the window has one main, and the day is the same element and open again when the page closes",
  async () => {
    dayHolds(past, [plan(past, "병원", { when: { kind: "timed", start: "10:00", end: "11:00" } })]);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    expect(day.closest("[inert]")).toBeNull();
    // the look back: opened by its address over the day
    await goTo(`/day/${past}/review`);
    await screen.findByRole("heading", { level: 1 });
    await waitFor(() => expect(day.closest("[inert]")).not.toBeNull());
    expect(day.closest("[aria-hidden=true]")).not.toBeNull();
    expect(day.isConnected).toBe(true);
    // one main for a reader: the page over the day
    expect(screen.getAllByRole("main")).toHaveLength(1);
    // closing it gives the day back as it was: the same element, with nothing held
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await waitFor(() => expect(day.closest("[inert]")).toBeNull());
    expect(day.closest("[aria-hidden=true]")).toBeNull();
    expect(await theDayAsDrawn(past)).toBe(day);
    expect(screen.getAllByRole("main")).toHaveLength(1);
  },
);
