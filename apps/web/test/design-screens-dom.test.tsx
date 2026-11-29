// @vitest-environment jsdom
/**
 * The design system on the app's screens (brief ds-base F1, F3, F4): every screen is opened with `openApp` and asked
 * what a person sees of it. The questions are in `support/design-screens.tsx`; the failure scenarios ask the same of a
 * head and a row of buttons made wrong on purpose, so a question that cannot fail would show here. The scroll itself
 * is asked in a real browser (`design-appbar-browser.test.ts`: jsdom has no layout).
 */
import { render } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, partsOf, todayOf } from "~/shared/lib/dates.ts";
import { AppBar, Button } from "~/shared/ui/index.ts";
import { screen, settle, useApp, waitFor } from "./support/dom.tsx";
import {
  SCREENS,
  filledGreen,
  headProblems,
  openScreen,
  openSignedOut,
} from "./support/design-screens.tsx";

useApp();

describe("app.design.01: the head of every screen is a fixed, square bar with a title and nothing drawn on it", () => {
  for (const each of SCREENS)
    test(`app.design.01: ${each.name}: its head is sticky at the top, has square corners, no tilt, tape, grain or underline, and a title of level one in the device's face`, async () => {
      await openScreen(each.path());
      expect(headProblems(document.body)).toEqual([]);
      for (const head of document.querySelectorAll("[data-slot=app-bar]")) {
        const title = head.querySelector("h1");
        expect(title?.textContent?.trim().length ?? 0).toBeGreaterThan(0);
        expect(title?.className).toContain("font-sans");
        expect(title?.className).not.toContain("font-hand");
      }
    });

  test("app.design.01: a screen that opens from a tab has the large title and no way back, and the tab bar stays at the foot; an entered screen has the way back", async () => {
    for (const each of SCREENS) {
      await openScreen(each.path());
      const heads = [...document.querySelectorAll("[data-slot=app-bar]")].filter(
        (head) => head.closest("[aria-hidden=true], [inert]") === null,
      );
      expect(heads, each.name).toHaveLength(1);
      const [head] = heads;
      const way = head?.querySelector(`[aria-label="${m.common_back()}"]`);
      if (each.head === "tab") {
        expect(way, `${each.name} has a way back`).toBeNull();
        // the day's head names the week and has room for the week's steps: it is the tight head (the title size of an entered screen)
        expect(head?.querySelector("h1")?.className, each.name).toContain(
          each.name === "day" ? "text-title" : "text-display",
        );
        const tabs = screen.getByRole("navigation", { name: m.common_tab_bar() });
        expect(tabs.className).toContain("fixed");
        expect(tabs.className).toContain("bottom-0");
      } else if (each.name !== "day layer") {
        expect(way, `${each.name} has no way back`).not.toBeNull();
      }
    }
  }, 60_000);

  test("app.design.01: the door of a signed-out device is the one screen with no head of the app, and nothing on it is tilted", async () => {
    await openSignedOut();
    await screen.findByRole("button", { name: m.auth_google() });
    expect(document.querySelector("[data-slot=app-bar]")).toBeNull();
    expect(document.querySelector("[class*='rotate-'], [class*='tape']")).toBeNull();
  });
});

describe("app.design.03: a head that is tilted, taped or drawn over is reported", () => {
  test("app.design.03: the question names every way a head is wrong: not fixed, not at the top, round, tilted, taped, underlined, in the hand font", () => {
    const { container } = render(
      <header data-slot="app-bar" className="relative rounded-md -rotate-1 bg-card tape underline">
        <h1 className="font-hand">제목</h1>
      </header>,
    );
    expect(headProblems(container)).toEqual([
      "the head is not fixed",
      "the head is not at top-0",
      "the head's corners are not square",
      "the head is tilted (-rotate-1)",
      "the head has a tape, a grain or an underline (tape)",
      "the title is in the hand font",
    ]);
  });

  test("app.design.03: the app's own head given a tilt and a round corner by its screen is reported, and one given none is not", () => {
    const wrong = render(
      <AppBar title="기울어진 머리" className="relative -rotate-2 rounded-lg" />,
    );
    const problems = headProblems(wrong.container);
    expect(problems).toContain("the head is not fixed");
    expect(problems).toContain("the head's corners are not square");
    expect(problems.some((problem) => problem.startsWith("the head is tilted"))).toBe(true);
    wrong.unmount();
    const right = render(<AppBar title="제자리 머리" />);
    expect(headProblems(right.container)).toEqual([]);
  });

  test("app.design.03: no screen is left with a head that is wrong (the screens of app.design.01 are all of them)", async () => {
    const wrong: Array<string> = [];
    for (const each of SCREENS) {
      await openScreen(each.path());
      wrong.push(...headProblems(document.body).map((problem) => `${each.name}: ${problem}`));
    }
    expect(wrong).toEqual([]);
  }, 60_000);
});

describe("app.design.06: one filled green button at most on a screen", () => {
  for (const each of SCREENS)
    test(`app.design.06: ${each.name}: at most one button a person can press is filled with the green`, async () => {
      await openScreen(each.path());
      expect(filledGreen(document.body), each.name).toSatisfy(
        (named: ReadonlyArray<string>) => named.length <= 1,
      );
    });

  test("app.design.06: the door of a signed-out device has one", async () => {
    await openSignedOut();
    await screen.findByRole("button", { name: m.auth_google() });
    expect(filledGreen(document.body)).toEqual([m.auth_google()]);
  });

  test("app.design.06: the question is not empty: the screens that have a main act have it, as the one filled button", async () => {
    const withMainAct: Array<string> = [];
    for (const each of SCREENS) {
      await openScreen(each.path());
      // a screen reads what it shows after its head is drawn (a plan's page, a list): its main act is there when it has
      await waitFor(() => expect(document.body.textContent?.length ?? 0).toBeGreaterThan(0));
      await settle(250);
      if (filledGreen(document.body).length === 1) withMainAct.push(each.name);
    }
    expect(withMainAct).toEqual(
      expect.arrayContaining(["a plan's detail", "feedback", "a new routine", "export"]),
    );
  }, 60_000);
});

describe("app.design.07: a screen with two filled green buttons is reported", () => {
  test("app.design.07: two buttons of the default look are two, a quiet one and a soft one are not, and a button that is hidden behind a layer is not counted", () => {
    const { container } = render(
      <div>
        <Button>저장</Button>
        <Button>추가</Button>
        <Button variant="secondary">보조</Button>
        <Button variant="ghost">조용히</Button>
        <Button variant="outline">테두리</Button>
        <div aria-hidden="true">
          <Button>가려진 것</Button>
        </div>
      </div>,
    );
    expect(filledGreen(container)).toEqual(["저장", "추가"]);
  });
});

describe("app.design.08: the shapes of the screens follow their roles", () => {
  test("app.design.08: the month's days are tiles of the tile face with 12px corners and no line between them (D60), the tab bar and the head are square; the pill and the circle are for what is pressed and what a person puts on", async () => {
    await openScreen("/calendar");
    const { year, month } = partsOf(`${monthOf(todayOf())}-01`);
    const grid = await screen.findByRole("group", {
      name: m.calendar_grid_label({ year, month }),
    });
    const cells = [...grid.querySelectorAll("button")];
    expect(cells.length).toBeGreaterThanOrEqual(28);
    for (const cell of cells) {
      expect(cell.className).toMatch(/(^|\s)rounded-control(\s|$)/);
      expect(cell.className).toMatch(/(^|\s)bg-tile(\s|$)|selected-mark/);
      expect(cell.className).not.toMatch(/border-(r|b|t|l)\b/);
    }
    const tabs = screen.getByRole("navigation", { name: m.common_tab_bar() });
    expect(tabs.className).not.toMatch(/(^|\s)rounded/);
    expect(document.querySelector("[data-slot=app-bar]")?.className).toContain("rounded-none");
  });
});
