// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { placeBeside, type Box } from "~/shared/lib/window/index.ts";
import { useWindowClass, type WindowClass } from "~/shared/lib/window/index.ts";
import { Columns } from "~/shared/ui/index.ts";
import {
  device,
  mockState,
  openApp,
  screen,
  settle,
  theDay,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { watchPlace } from "./support/flicker.ts";

useApp();

const today = todayOf();

/** The one test of a scenario, under a describe of the same id: evidence binds a scenario to the tests that start with its id. */
const scenario = (id: string, title: string, run: () => Promise<void>): void => {
  describe(`${id}: ${title}`, () => {
    test(`${id}: ${title}`, run, 20_000);
  });
};

/** What a window of `width` by `height` is, read by the hook the shell reads it with. */
const windowOf = (width: number, height: number): WindowClass => {
  device.viewport(width, height);
  let seen: WindowClass | undefined;
  function Probe() {
    seen = useWindowClass();
    return null;
  }
  render(<Probe />);
  if (seen === undefined) throw new Error("the window was not read");
  return seen;
};

const nav = (): HTMLElement =>
  screen.getByRole("navigation", { name: m.common_tab_bar(), hidden: true });
const litTabs = (): ReadonlyArray<string | null> =>
  [...nav().querySelectorAll<HTMLElement>("a[aria-current=page]")].map((link) => link.textContent);
const slot = (name: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(`[data-slot=${name}]`);
  if (found === null) throw new Error(`no ${name}`);
  return found;
};

scenario("app.layout.01", "a window 412px wide is one column with the tabs under it", async () => {
  expect(windowOf(412, 915)).toEqual({ size: "compact", columns: 1, nav: "bar" });
  await openApp("/someday");
  expect(nav().className).toContain("fixed");
  expect(nav().className).not.toContain("w-rail");
  expect(nav().firstElementChild?.className).toContain("max-w-tabbar-max");
});

scenario(
  "app.layout.02",
  "a phone on its side is one column and the tabs stand beside the screen",
  async () => {
    expect(windowOf(915, 412)).toEqual({ size: "expanded", columns: 1, nav: "rail" });
    device.viewport(915, 412);
    await openApp("/someday");
    expect(nav().className).toContain("w-rail");
    expect(litTabs()).toEqual([m.common_tab_todo()]);
  },
);

scenario(
  "app.layout.03",
  "a window 802px wide is two columns of one half each, 24px from the edge and from each other, and the tabs stay under",
  async () => {
    expect(windowOf(802, 1000)).toEqual({ size: "medium", columns: 2, nav: "bar" });
    render(
      <Columns side="side">
        <p>main</p>
      </Columns>,
    );
    const frame = slot("columns");
    for (const name of ["two:flex-row", "two:gap-6", "two:px-6", "two:overflow-hidden"])
      expect(frame.className, name).toContain(name);
    const main = slot("column-main");
    const side = slot("column-side");
    expect(main.className).toContain("flex-1");
    for (const name of ["two:flex-1", "two:basis-0", "two:overflow-y-auto"])
      expect(side.className, name).toContain(name);
    expect(main.className).toContain("two:overflow-y-auto");
    // a column is not stretched past 560px: its lines, fields and buttons stop there
    expect(main.firstElementChild?.className).toContain("two:max-w-[560px]");
    expect(side.firstElementChild?.className).toContain("two:max-w-[560px]");
  },
);

test("from 600px a 560px main column stands against the one beside it, the pair in the middle of the window, within the room the shell keeps over the heads (C-16)", () => {
  render(
    <Columns side="side">
      <p>main</p>
    </Columns>,
  );
  const frame = slot("columns");
  expect(frame.className).toContain("two:justify-center");
  // the columns take the window less the room over the heads, so the window does not scroll
  expect(frame.className).toContain("-var(--spacing-head-room))");
  // the main column itself stops at 560px: no empty band between its lines and the side column
  expect(slot("column-main").className).toContain("two:max-w-[560px]");
});

test("from 600px every tab's head has the same room over it, so changing tabs does not move the head (C-16)", async () => {
  device.viewport(1440, 900);
  for (const path of ["/day", "/calendar", "/someday", "/growth", "/album"]) {
    await openApp(path);
    const head = await waitFor(() => {
      const found = document.querySelector<HTMLElement>("main [data-slot=app-bar]");
      expect(found, path).not.toBeNull();
      return found as HTMLElement;
    });
    expect(head.closest("[class*=pb-above-bar]")?.className, path).toContain("two:pt-head-room");
  }
});

test("a main column that is a month grid is not held to 560px", () => {
  render(
    <Columns wide side="side">
      <p>main</p>
    </Columns>,
  );
  expect(slot("column-main").className).not.toContain("max-w-[560px]");
});

scenario(
  "app.layout.04",
  "a window under 480px tall is one column whatever its width",
  async () => {
    expect(windowOf(700, 400)).toEqual({ size: "medium", columns: 1, nav: "rail" });
    expect(windowOf(1300, 470)).toEqual({ size: "expanded", columns: 1, nav: "rail" });
  },
);

test("the soft keyboard over a phone held upright leaves the tabs under the screen: a window made low by it is not short (D81, QA P2-3 of 2026.12.01-1)", async () => {
  // a 1080x1920 phone at 420dpi: 411 by 731, and 311 high over the keyboard
  device.viewport(411, 731);
  const { user } = await openApp(`/day/${today}`);
  const day = await theDay();
  const field = within(day).getByRole("textbox", { name: m.day_add() });
  await user.click(field);
  await act(async () => device.viewport(411, 311));
  expect(document.activeElement).toBe(field);
  expect(nav().hasAttribute("data-side-nav")).toBe(false);
  expect(document.querySelector(".pl-rail")).toBeNull();
  // the keyboard goes with the field, and a window that is made low with nothing typed in (a split screen) is short
  await act(async () => {
    field.blur();
    device.viewport(411, 731);
  });
  await act(async () => device.viewport(411, 400));
  expect(nav().hasAttribute("data-side-nav")).toBe(true);
  expect(document.querySelector(".pl-rail")).not.toBeNull();
});

scenario(
  "app.layout.05",
  "from 840px the side column is 360 to 400px and from 1200px there are three columns, the first 320px",
  async () => {
    expect(windowOf(1100, 800)).toEqual({ size: "expanded", columns: 2, nav: "rail" });
    expect(windowOf(1280, 800)).toEqual({ size: "expanded", columns: 3, nav: "rail" });
    render(
      <Columns lead="lead" side="side">
        <p>main</p>
      </Columns>,
    );
    expect(slot("column-lead").className).toContain("three:w-80");
    expect(slot("column-lead").className).toContain("hidden");
    expect(slot("column-side").className).toContain("expanded:w-[clamp(360px,32vw,400px)]");
    expect(slot("column-side").className).toContain("expanded:flex-none");
  },
);

scenario(
  "app.layout.06",
  "from 840px the tabs are a column beside the screen and there is no bar, the screen starts at its edge",
  async () => {
    device.viewport(1024, 768);
    await openApp("/growth");
    await screen.findByRole("navigation", { name: m.common_tab_bar() });
    expect(nav().className).toContain("w-rail");
    expect(document.querySelectorAll("nav[aria-label]")).toHaveLength(1);
    expect(document.querySelector(".pl-rail")).not.toBeNull();
  },
);

scenario(
  "app.layout.07",
  "turning the window from 1024px to 768px changes where the tabs stand and not which one is lit, and the change is played",
  async () => {
    device.viewport(1024, 768);
    await openApp("/someday");
    await screen.findByRole("navigation", { name: m.common_tab_bar() });
    expect(litTabs()).toEqual([m.common_tab_todo()]);
    expect(nav().style.opacity).toBe("1");
    // watched from before the turn: a starved process can be past the 200ms by the time it is asked how clear the bar is
    const bar = watchPlace(
      () => document.querySelector("nav:not([data-side-nav])"),
      (element) => (element as HTMLElement).style.opacity,
    );
    await act(async () => device.viewport(768, 1024));
    expect(nav().className).toContain("fixed inset-x-0 bottom-0");
    await waitFor(() => expect(nav().style.opacity).toBe("1"));
    expect(bar.looks().slice(0, 2)).toEqual([null, "0"]);
    expect(litTabs()).toEqual([m.common_tab_todo()]);
    expect(window.location.pathname).toBe("/someday");
  },
);

scenario(
  "app.layout.08",
  "the gear stands at the foot of the side navigation, and the growth head does not draw it a second time",
  async () => {
    await openApp("/growth");
    const head = await screen.findByRole("link", { name: m.settings_title() });
    expect(head.closest("nav")).toBeNull();
    await act(async () => device.viewport(1024, 768));
    await waitFor(() => expect(nav().className).toContain("w-rail"));
    const gears = screen.getAllByRole("link", { name: m.settings_title() });
    expect(gears).toHaveLength(1);
    expect(gears[0]?.closest("nav")).toBe(nav());
  },
);

scenario(
  "app.layout.09",
  "a sheet is a small window 360px wide from 600px, not the width of the window, and has no handle",
  async () => {
    device.viewport(1280, 800);
    const plan = mockState().items.find((item) => item.title === "방 정리");
    const { user } = await openApp(`/day/${today}/items/${plan?.id}`);
    await user.click(
      await screen.findByRole("button", { name: m.day_postpone() }, { timeout: 4000 }),
    );
    const sheet = await screen.findByRole("dialog", { name: /./ });
    for (const name of ["two:w-90", "two:max-w-90", "two:rounded-sheet", "two:absolute"])
      expect(sheet.className, name).toContain(name);
    expect(sheet.className).toContain("two:max-h-(--sheet-max)!");
    expect(sheet.firstElementChild?.className).toContain("two:hidden");
    // where it stands is told to the style: nothing was pressed that has a size here, so it is in the middle, standing on the foot
    const viewport = sheet.parentElement as HTMLElement;
    expect(viewport.className).toContain("two:block");
    expect(viewport.style.getPropertyValue("--sheet-left")).toBe(`${(1280 - 360) / 2}px`);
  },
);

describe("app.layout.10: where a small window stands", () => {
  const view = { width: 1280, height: 800 };
  const box = (left: number, top: number, width = 120, height = 44): Box => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
  });
  test("app.layout.10: beside what was pressed, to its right when there is room, else to its left, else in the middle, and never nearer the edge than 24px", () => {
    const right = placeBeside(box(300, 200), view, 360);
    expect(right.left).toBe(300 + 120 + 12);
    expect(right.top).toBe(200);
    const left = placeBeside(box(1000, 200), view, 360);
    expect(left.left).toBe(1000 - 12 - 360);
    const middle = placeBeside(box(300, 200, 300), { width: 700, height: 800 }, 360);
    expect(middle.left).toBe((700 - 360) / 2);
    for (const spot of [right, left, middle]) {
      expect(spot.left).toBeGreaterThanOrEqual(24);
      expect(spot.maxHeight).toBeGreaterThan(0);
    }
  });

  test("app.layout.10: from the pressed thing's top down in the upper half, from its bottom up in the lower, and in the middle on the foot when nothing was pressed", () => {
    const upper = placeBeside(box(300, 100), view, 360);
    expect(upper.top).toBe(100);
    expect(upper.bottom).toBeUndefined();
    expect(upper.maxHeight).toBe(800 - 100 - 24);
    const lower = placeBeside(box(300, 700), view, 360);
    expect(lower.bottom).toBe(800 - 744);
    expect(lower.top).toBeUndefined();
    expect(lower.maxHeight).toBe(800 - 56 - 24);
    const none = placeBeside(undefined, view, 360);
    expect(none).toEqual({ left: 460, top: undefined, bottom: 24, maxHeight: 752 });
    expect(placeBeside(box(0, 0, 0, 0), view, 360).bottom).toBe(24);
  });
});

scenario(
  "app.layout.11",
  "from 600px the settings opened from the growth tab is a dialog in the middle, 560px wide and at most 80% tall, over a scrim that starts at the side navigation from 840px, and the side navigation beside it is pressed",
  async () => {
    device.viewport(1280, 800);
    const { user } = await openApp("/growth");
    await user.click(await screen.findByRole("link", { name: m.settings_title() }));
    const title = await screen.findByRole("heading", { level: 1, name: m.settings_title() });
    const panel = title.closest("[class*='two:w-[560px]']") as HTMLElement;
    expect(panel).not.toBeNull();
    for (const name of ["two:max-h-[80dvh]", "two:rounded-sheet", "two:overflow-y-auto"])
      expect(panel.className, name).toContain(name);
    const backdrop = panel.parentElement as HTMLElement;
    for (const name of [
      "two:fixed",
      "two:inset-0",
      "expanded:left-rail",
      "two:pl-0",
      "two:bg-stage-overlay",
      "two:items-start",
      "two:pt-[10dvh]",
      "two:justify-center",
    ])
      expect(backdrop.className, name).toContain(name);
    // the side navigation is beside the dialog and is pressed, as it is beside a form (app.tabs.31; J-3 of the design review of 2026.12.02-7)
    expect(nav().closest("[inert]")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(title));
  },
);

scenario("app.layout.12", "Esc closes the dialog and the focus goes back to the gear", async () => {
  device.viewport(1280, 800);
  const { user } = await openApp("/growth");
  const gear = await screen.findByRole("link", { name: m.settings_title() });
  await user.click(gear);
  await screen.findByRole("heading", { level: 1, name: m.settings_title() });
  await user.keyboard("{Escape}");
  await waitFor(() => expect(window.location.pathname).toBe("/growth"));
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole("link", { name: m.settings_title() })),
  );
  expect(nav().hasAttribute("inert")).toBe(false);
});

scenario(
  "app.layout.13",
  "under 600px the same screen is a page, and Esc does not close it",
  async () => {
    const { user } = await openApp("/settings");
    await screen.findByRole("heading", { level: 1, name: m.settings_title() });
    await user.keyboard("{Escape}");
    expect(window.location.pathname).toBe("/settings");
    expect(nav().hasAttribute("inert")).toBe(false);
  },
);

scenario(
  "app.layout.14",
  "a form that was a whole screen is a dialog from 600px: the same page element with a style for it",
  async () => {
    const { user } = await openApp("/routines/new");
    const title = await screen.findByRole("heading", { level: 1, name: m.routine_add() });
    const page = title.closest("[data-scroll-restoration-id=page]") as HTMLElement;
    expect(page.className).toContain("two:bg-stage-overlay");
    expect(page.className).toContain("two:items-center");
    const main = title.closest("main") as HTMLElement;
    for (const name of ["two:max-w-[560px]", "two:max-h-[80dvh]", "two:rounded-sheet"])
      expect(main.className, name).toContain(name);
    expect(user).toBeTruthy();
  },
);

scenario(
  "app.layout.15",
  "unfolding while a form is being written keeps the words and the cursor: the field is the same element",
  async () => {
    const { user } = await openApp("/routines/new");
    const field = (await screen.findByRole("textbox", {
      name: m.routine_name_label(),
    })) as HTMLInputElement;
    await user.type(field, "스트레칭");
    field.setSelectionRange(2, 2);
    field.focus();
    await act(async () => device.viewport(1280, 800));
    const unfolded = screen.getByRole("textbox", {
      name: m.routine_name_label(),
    }) as HTMLInputElement;
    expect(unfolded).toBe(field);
    expect(unfolded.value).toBe("스트레칭");
    expect(unfolded.selectionStart).toBe(2);
    expect(document.activeElement).toBe(field);
    await act(async () => device.viewport(390, 844));
    expect(screen.getByRole("textbox", { name: m.routine_name_label() })).toBe(field);
    expect(field.value).toBe("스트레칭");
  },
);

scenario(
  "app.layout.16",
  "what was opened on the side is the whole screen when folded, and the side column is not drawn when nothing is open",
  async () => {
    render(
      <Columns side={<p>opened</p>} sideOpen sideAlways={false}>
        <p>main</p>
      </Columns>,
    );
    expect(slot("column-main").className).toContain("hidden two:flex");
    expect(slot("column-side").className).toMatch(/(^|\s)flex(\s|$)/);
    expect(slot("column-side").className).toContain("two:flex");
    expect(slot("columns").getAttribute("data-side")).toBe("open");
    document.body.innerHTML = "";
    render(
      <Columns side={<p>list</p>} sideAlways={false}>
        <p>main</p>
      </Columns>,
    );
    expect(slot("column-main").className).not.toContain("hidden");
    expect(slot("column-side").className).toMatch(/(^|\s)hidden(\s|$)/);
    expect(slot("column-side").className).toContain("two:hidden");
  },
);

scenario(
  "app.layout.17",
  "folding and unfolding keeps the chosen day: the day's screen is the same element and the tab the same",
  async () => {
    const other = addDays(today, 3);
    await openApp(`/day/${other}`);
    const day = await theDay(other);
    await act(async () => device.viewport(1280, 800));
    expect(await theDay(other)).toBe(day);
    await act(async () => device.viewport(390, 844));
    expect(await theDay(other)).toBe(day);
    expect(window.location.pathname).toBe(`/day/${other}`);
  },
);

scenario(
  "app.layout.18",
  "the home screen is offered on the first screen, the day tab, and not on the calendar",
  async () => {
    const was = Object.getOwnPropertyDescriptor(navigator, "userAgent");
    Object.defineProperty(navigator, "userAgent", {
      value:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      configurable: true,
    });
    Object.defineProperty(navigator, "maxTouchPoints", { value: 5, configurable: true });
    try {
      await openApp("/calendar");
      await screen.findByRole("heading", { level: 1 });
      await settle(300);
      expect(screen.queryByRole("button", { name: m.install_ios_open() })).toBeNull();
      await openApp("/");
      await theDay();
      expect(await screen.findByRole("button", { name: m.install_ios_open() })).toBeTruthy();
    } finally {
      if (was === undefined) Reflect.deleteProperty(navigator, "userAgent");
      else Object.defineProperty(navigator, "userAgent", was);
      Reflect.deleteProperty(navigator, "maxTouchPoints");
    }
  },
);
