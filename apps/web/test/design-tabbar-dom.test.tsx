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
    expect(classesOf(lit[0] as HTMLElement)).toContain("bg-selected");
    expect(classesOf(lit[0] as HTMLElement)).toContain("font-extrabold");
    expect(classesOf(lit[0] as HTMLElement)).toContain("rounded-full");
    for (const other of links.filter((link) => link !== lit[0]))
      expect(classesOf(other)).not.toContain("bg-selected");
    expect(bar.innerHTML).not.toContain("bg-primary");
  });
});
