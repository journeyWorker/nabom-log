// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { openApp, screen, useApp } from "./support/dom.tsx";

useApp();

const classesOf = (element: Element): ReadonlyArray<string> =>
  (element.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

describe("app.design.20: C-405: the chosen tab is the selected face, not the filled green", () => {
  test("app.design.20: the lit tab is a pill with the selected face and the heaviest name, the other four are not, and no tab is filled with primary", async () => {
    await openApp("/someday");
    const bar = await screen.findByRole("navigation", { name: m.common_tab_bar() });
    const links = [...bar.querySelectorAll("a")];
    expect(links.map((link) => link.textContent)).toEqual([
      m.common_tab_calendar(),
      m.common_tab_day(),
      m.common_tab_todo(),
      m.common_tab_growth(),
      m.common_tab_album(),
    ]);
    const lit = links.filter((link) => link.getAttribute("aria-current") === "page");
    expect(lit.map((link) => link.textContent)).toEqual([m.common_tab_todo()]);
    // the pill is the one mark of the bar that glides to the lit tab (D86), drawn under the five names
    const pills = [...bar.querySelectorAll("span[aria-hidden]")].filter((each) =>
      classesOf(each).includes("bg-selected"),
    );
    expect(pills).toHaveLength(1);
    expect(classesOf(pills[0] as Element)).toContain("rounded-full");
    expect((pills[0] as HTMLElement).hidden).toBe(false);
    expect(classesOf(lit[0] as HTMLElement)).toContain("font-extrabold");
    for (const other of links) expect(classesOf(other)).not.toContain("bg-selected");
    expect(bar.innerHTML).not.toContain("bg-primary");
  });
});
