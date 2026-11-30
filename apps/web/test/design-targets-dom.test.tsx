// @vitest-environment jsdom
/**
 * The place a finger presses is 44px or more (brief ds-base F5), asked of the parts that take a press and of what the
 * screens draw with them. jsdom has no layout, so it is the height the part is written with that is read: the classes
 * `h-11` and `size-11` (44px), `min-h-target` (44px, the token) and the taller ones the app has a name for.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { Button, IconButton, Item, Pressable } from "~/shared/ui/index.ts";
import { SCREENS, openScreen } from "./support/design-screens.tsx";
import { useApp } from "./support/dom.tsx";

useApp();

/** Heights, as classes, that are 44px or more: the number is the pixels (`h-11` is 2.75rem), the names are the app's tokens. */
const TALL =
  /^(?:\[:where\(&\)\]:)?(?:min-h|h|size)-(?:11|12|14|16|20|28|target|target-large|target-primary|row|hour|tabbar)$/;

const classesOf = (element: Element): ReadonlyArray<string> =>
  (element.getAttribute("class") ?? "").split(/\s+/);

/**
 * A press target is 44px or taller by its own height, or it is as tall as what is inside it (`h-auto`) and holds a part
 * that is (the picker's round marks: a 44px disc over its name, the whole being the press), or a label that is 44px
 * presses it (a switch, a check: the line of its name is the target).
 */
/** A 28px part (a switch, `h-7`) whose press area reaches 8px past it above and below (`after:-inset-2`): 44px. */
const HALOED = (names: ReadonlyArray<string>): boolean =>
  names.includes("h-7") && (names.includes("after:-inset-2") || names.includes("after:-inset-y-2"));

const tall = (element: Element): boolean =>
  classesOf(element).some((name) => TALL.test(name)) ||
  HALOED(classesOf(element)) ||
  /* a switch or a check is pressed through its label too: the label is the target that is 44px */
  (element.id !== "" &&
    [...document.querySelectorAll(`label[for="${CSS.escape(element.id)}"]`)].some((label) =>
      classesOf(label).some((name) => TALL.test(name)),
    )) ||
  (classesOf(element).includes("h-auto") &&
    [...element.querySelectorAll("*")].some((inner) =>
      classesOf(inner).some((name) => TALL.test(name)),
    ));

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

  for (const each of SCREENS)
    test(`app.design.10: ${each.name}: every button, link and radio a person can press is written 44px or taller`, async () => {
      await openScreen(each.path());
      const small = [
        ...document.querySelectorAll("button, a, [role=button], [role=radio], [role=tab]"),
      ]
        .filter((element) => element.closest("[aria-hidden=true], [inert]") === null)
        .filter((element) => !tall(element))
        .map(
          (element) =>
            `${element.tagName} ${element.textContent?.trim() || element.getAttribute("aria-label")}: ${element.getAttribute("class")}`,
        );
      expect(small).toEqual([]);
    });
});

/** The widths and heights as classes: a part is 44px wide by `w-target`, `min-w-target` or `size-target`. */
const WIDE = /^(?:min-w|w|size)-(?:target|target-large|target-primary)$/;

describe("app.design.10: the places the review found under 44px are 44px (review ds-base round 1, C-414)", () => {
  test("app.design.10: every weekday chip of a new routine is 44 wide and 44 high", async () => {
    await openScreen("/routines/new");
    const group = await screen.findByRole("toolbar", { name: m.routine_days_label() });
    const chips = [...group.querySelectorAll("button")];
    expect(chips).toHaveLength(7);
    for (const chip of chips) {
      expect(classesOf(chip).some((name) => /^(?:min-h|h|size)-(?:target)$/.test(name))).toBe(true);
      expect(classesOf(chip).some((name) => WIDE.test(name))).toBe(true);
      expect(classesOf(chip)).not.toContain("h-9");
    }
  });

  test("app.design.10: 오늘 in the head of another month, on the calendar and on the growth tab, is at least 44 wide", async () => {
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
