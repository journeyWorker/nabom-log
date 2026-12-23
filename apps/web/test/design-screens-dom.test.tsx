// @vitest-environment jsdom
/**
 * The design system on the app's screens (brief ds-base F1, F3, F4, F5): every screen is opened with `openApp` once and
 * asked all that is read of it; a problem is written with the screen's name, so a failure says which screen and what.
 * The questions of the head and the green are in `support/design-screens.tsx`; the failure scenarios ask them of a head
 * and a row of buttons made wrong on purpose, so a question that cannot fail would show here. The place a finger presses
 * is 44px or more: jsdom has no layout, so it is the height the part is written with that is read (`h-11` and `size-11`,
 * `min-h-target`, and the taller ones the app has a name for). The scroll itself is asked in a real browser
 * (`design-appbar-browser.test.ts`).
 */
import { render } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, partsOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { AppBar, Button, IconButton, Item, Pressable } from "~/shared/ui/index.ts";
import { goOffline, screen, useApp } from "./support/dom.tsx";
import {
  SCREENS,
  filledGreen,
  headProblems,
  openScreen,
  openSignedOut,
} from "./support/design-screens.tsx";
import { slotButton } from "./support/status.ts";

useApp();

const classesOf = (element: Element): ReadonlyArray<string> =>
  (element.getAttribute("class") ?? "").split(/\s+/);

/** Heights, as classes, that are 44px or more: the number is the pixels (`h-11` is 2.75rem), the names are the app's tokens. */
const TALL =
  /^(?:\[:where\(&\)\]:)?(?:min-h|h|size)-(?:11|12|14|16|20|28|target|target-large|target-primary|row|hour|tabbar)$/;
/** The widths as classes: a part is 44px wide by `w-target`, `min-w-target` or `size-target`. */
const WIDE = /^(?:min-w|w|size)-(?:target|target-large|target-primary)$/;

/** A 28px part (a switch, `h-7`) whose press area reaches 8px past it above and below (`after:-inset-2`): 44px. */
const HALOED = (names: ReadonlyArray<string>): boolean =>
  names.includes("h-7") && (names.includes("after:-inset-2") || names.includes("after:-inset-y-2"));

/**
 * A press target is 44px or taller by its own height, or it is as tall as what is inside it (`h-auto`) and holds a part
 * that is (the picker's round marks: a 44px disc over its name, the whole being the press), or a label that is 44px
 * presses it (a switch, a check: the line of its name is the target).
 */
const tall = (element: Element): boolean =>
  classesOf(element).some((name) => TALL.test(name)) ||
  HALOED(classesOf(element)) ||
  (element.id !== "" &&
    [...document.querySelectorAll(`label[for="${CSS.escape(element.id)}"]`)].some((label) =>
      classesOf(label).some((name) => TALL.test(name)),
    )) ||
  (classesOf(element).includes("h-auto") &&
    [...element.querySelectorAll("*")].some((inner) =>
      classesOf(inner).some((name) => TALL.test(name)),
    ));

/** What a person cannot reach: behind a layer, or out. */
const OUT = "[aria-hidden=true], [inert]";

/** The screens that are a form: a page over the tabs, whose bar is out of reach. Every other screen has the bar. */
const FORMS: Readonly<Record<string, true>> = {
  "a plan's detail": true,
  "a someday plan": true,
  "a new routine": true,
  "a routine": true,
  rests: true,
  "a new access key": true,
  export: true,
  import: true,
  feedback: true,
};

describe("app.design.01: the head of every screen is a fixed, square bar with a title and nothing drawn on it", () => {
  test("app.design.01: every screen has that head, the way back only when it is entered, the tab bar unless it is a form, one filled green button at most and no press under 44px", async () => {
    const wrong: Array<string> = [];
    for (const each of SCREENS) {
      const say = (what: string): number => wrong.push(`${each.name}: ${what}`);
      try {
        await openScreen(each.path());
      } catch {
        say("no head was drawn");
        continue;
      }
      headProblems(document.body).forEach(say);

      const heads = [...document.querySelectorAll("[data-slot=app-bar]")].filter(
        (each) => each.closest(OUT) === null,
      );
      if (heads.length !== 1) say(`${heads.length} heads`);
      const [head] = heads;
      if ((head?.querySelector("h1")?.textContent?.trim() ?? "") === "")
        say("the title says nothing");
      const wayBack = (head?.querySelector(`[aria-label="${m.common_back()}"]`) ?? null) !== null;
      if (wayBack !== (each.head === "entered")) say(wayBack ? "a way back" : "no way back");
      // from 600px every tab's head has the same room over it, so changing tabs does not move the head (C-16)
      if (
        each.head === "tab" &&
        !head?.closest("[class*=pb-above-bar]")?.className.includes("two:pt-head-room")
      )
        say("the room over the tab's head is not the shell's");

      const form = each.name in FORMS;
      if ((document.querySelector("[data-scroll-restoration-id=page]") !== null) !== form)
        say(form ? "not a page over the tabs" : "a page over the tabs");
      const tabs = screen.queryByRole("navigation", { name: m.common_tab_bar(), hidden: true });
      if (tabs === null) say("no tab bar at all");
      else if ((tabs.closest("[inert]") !== null) !== form)
        say(form ? "the tab bar can be reached" : "the tab bar cannot be reached");

      const green = filledGreen(document.body);
      if (green.length > 1) say(`${green.length} filled green buttons (${green.join(", ")})`);
      for (const press of document.querySelectorAll(
        "button, a, [role=button], [role=radio], [role=tab]",
      ))
        if (press.closest(OUT) === null && !tall(press))
          say(
            `under 44px: ${press.tagName} ${press.textContent?.trim() || press.getAttribute("aria-label")}: ${press.getAttribute("class")}`,
          );
    }
    // the status slot holds a press only while there is a status, which no screen above has
    goOffline();
    await openScreen("/settings");
    const status = await slotButton(m.sync_offline());
    if (!tall(status)) wrong.push(`the status slot: under 44px: ${status.getAttribute("class")}`);
    expect(wrong).toEqual([]);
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
});

describe("app.design.06: one filled green button at most on a screen", () => {
  test("app.design.06: the door of a signed-out device, the one screen with no head of the app, has one", async () => {
    await openSignedOut();
    await screen.findByRole("button", { name: m.auth_google() });
    expect(document.querySelector("[data-slot=app-bar]")).toBeNull();
    expect(filledGreen(document.body)).toEqual([m.auth_google()]);
  });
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

describe("app.design.10: what takes a press is 44px or more in both themes", () => {
  test("app.design.10: Button in the sizes a screen uses (touch, primary), IconButton, Pressable and a pressed Item are written 44px or taller", () => {
    const { container } = render(
      <div>
        <Button size="touch">누르기</Button>
        <Button size="primary">주 동작</Button>
        <IconButton label="더 보기">
          <svg />
        </IconButton>
        <IconButton label="뒤로" variant="ghost">
          <svg />
        </IconButton>
        <Pressable>칸</Pressable>
        <Item title="줄" onClick={() => {}} />
      </div>,
    );
    const names = ["누르기", "주 동작", "더 보기", "뒤로", "칸", "줄"];
    const parts = [...container.querySelectorAll("button")];
    expect(parts.map((part) => part.textContent || part.getAttribute("aria-label"))).toEqual(names);
    for (const part of parts)
      expect(
        tall(part),
        `${part.textContent || part.getAttribute("aria-label")}: ${part.className}`,
      ).toBe(true);
  });

  test("app.design.10: a button of the smaller sizes is not 44px, so the question can tell", () => {
    const { container } = render(
      <div>
        <Button size="sm">작게</Button>
        <Button size="xs">더 작게</Button>
      </div>,
    );
    for (const part of container.querySelectorAll("button")) expect(tall(part)).toBe(false);
  });

  test("app.design.10: 오늘 in the head of another month, on the calendar and on the growth tab, is at least 44 wide (C-414)", async () => {
    const other = shiftMonth(monthOf(todayOf()), -1);
    for (const path of [`/calendar?m=${other}`, `/growth?m=${other}`]) {
      await openScreen(path);
      const today = await screen.findByRole("button", { name: m.common_today() });
      expect(
        classesOf(today).some((name) => WIDE.test(name)),
        path,
      ).toBe(true);
      expect(tall(today), path).toBe(true);
    }
  });
});
