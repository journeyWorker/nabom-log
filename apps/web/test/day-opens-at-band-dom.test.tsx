// @vitest-environment jsdom
import { expect } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { openApp, theDayAsDrawn, useApp, within } from "./support/dom.tsx";
import { dayAt, dayHolds, past, plan, scenario } from "./support/day-world.ts";

useApp();

scenario(
  "app.day.87",
  "a day with no plan at a time opens at its head, the band of the routines and what has no time open and the axis under it; with one plan at a time it opens on the axis as before",
  async () => {
    dayHolds(past, [plan(past, "청소", { category: "todo" })]);
    await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    const scroller = day.querySelector("[data-slot=day-scroll]") as HTMLElement;
    await within(day).findByRole("textbox", { name: m.day_add() });
    expect(scroller.scrollTop).toBe(0);
    expect(within(day).getByText("청소")).toBeTruthy();
  },
);
