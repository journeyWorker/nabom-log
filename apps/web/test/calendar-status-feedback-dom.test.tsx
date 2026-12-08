// @vitest-environment jsdom
/**
 * The design review of ds-base, round 2 (the private `2-critic.json`): what each finding asks of the
 * screen, asked of the app opened as a person opens it. What only a browser can measure (the width of the tightest
 * head at 360px, the place of the first field, the pieces of a burst leaving the sticker) was measured in the real
 * app and is in the report; here is what the markup and the behaviour hold. The scenarios are `app.design.31` and after.
 */
import { render } from "@testing-library/react";
import { describe, expect, onTestFinished, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  formatMonthHead,
  formatMonthTitle,
  monthOf,
  shiftMonth,
  todayOf,
} from "~/shared/lib/dates.ts";
import { Burst, StickerStick } from "~/shared/ui/motion/index.ts";
import {
  goOffline,
  openApp,
  screen,
  serverTakesTime,
  settle,
  useApp,
  waitFor,
  within,
  theDay,
  theDayAsDrawn,
  pageOfPlan,
} from "./support/dom.tsx";
import { said, slotButton } from "./support/status.ts";
import { deviceOf } from "./support/device-store.ts";
import { newId } from "~/shared/lib/ids.ts";

useApp();

const today = todayOf();
const thisYear = Number(today.slice(0, 4));

describe("app.design.31: C-417: the head of a month says this year's month by its number and another year's with the year", () => {
  test("app.design.31: a month of this year is `10월`, a month of another year is `2025년 10월`, and a reader is told the whole", async () => {
    const same = `${thisYear}-10`;
    await openApp(`/calendar?m=${same}`);
    const title = await screen.findByRole("heading", { level: 1 });
    expect(title.textContent).toBe(m.common_month_short({ month: 10 }));
    expect(title.getAttribute("aria-label")).toBe(formatMonthTitle(same));
    expect(screen.getByRole("heading", { name: `${thisYear}년 10월` })).toBe(title);

    const other = `${thisYear - 1}-10`;
    await openApp(`/calendar?m=${other}`);
    const older = await screen.findByRole("heading", { level: 1 });
    expect(older.textContent).toBe(`${thisYear - 1}년 10월`);
    expect(older.getAttribute("aria-label")).toBe(`${thisYear - 1}년 10월`);

    await openApp(`/growth?m=${same}`);
    const growth = await screen.findByRole("heading", { level: 1 });
    expect(growth.textContent).toBe(m.common_month_short({ month: 10 }));
    expect(growth.getAttribute("aria-label")).toBe(formatMonthTitle(same));
  });

  test("app.design.31: the rule is one function of the month and today", () => {
    expect(formatMonthHead("2026-10", "2026-11-27")).toBe("10월");
    expect(formatMonthHead("2025-10", "2026-11-27")).toBe("2025년 10월");
  });
});

/** What a place looked like at each change of the page; a repeat of the look before is left out. */
const watchLooks = (look: () => string): (() => ReadonlyArray<string>) => {
  const looks: Array<string> = [];
  const sample = (): void => {
    const now = look();
    if (looks[looks.length - 1] !== now) looks.push(now);
  };
  const observer = new MutationObserver(sample);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    characterData: true,
  });
  sample();
  onTestFinished(() => observer.disconnect());
  return () => [...looks];
};

describe("app.design.32: C-418: the place of a card is held while it is read, and a cell is drawn once with all it holds", () => {
  test("app.design.32: on a slow server the growth tab never loses a card it has drawn: the titles only grow", async () => {
    serverTakesTime(150);
    const titles = (): string =>
      [...document.querySelectorAll("main section h2")]
        .map((h) => h.textContent)
        .filter((title) => title === m.growth_card_routines())
        .join("|");
    const looks = watchLooks(titles);
    await openApp(`/growth?m=${shiftMonth(monthOf(today), -1)}`);
    await waitFor(
      () => {
        expect(document.querySelector("[data-slot=skeleton]:not(.invisible)")).toBeNull();
        expect(document.querySelector("[aria-busy=true]")).toBeNull();
      },
      { timeout: 8000, interval: 10 },
    );
    const seen = looks();
    // the routines' card is drawn from its first look to the last: it is never absent and then back
    expect(seen.slice(seen.findIndex((look) => look !== ""))).toEqual([m.growth_card_routines()]);
  });

  test("app.design.32: a month of another time is drawn once: its cells hold their numbers until the plans, the routine dots and the holidays are read together", async () => {
    serverTakesTime(150);
    const month = shiftMonth(monthOf(today), -1);
    const labels = (): string =>
      [
        ...document.querySelectorAll(
          `[role=group][aria-label='${m.calendar_grid_label({ year: Number(month.slice(0, 4)), month: Number(month.slice(5)) })}'] button`,
        ),
      ]
        .map((cell) => cell.getAttribute("aria-label"))
        .join("|");
    const looks = watchLooks(labels);
    await openApp(`/calendar?m=${month}`);
    await waitFor(() => expect(document.querySelector("[role=group][aria-busy=true]")).toBeNull(), {
      timeout: 8000,
      interval: 10,
    });
    await settle(600);
    // the numbers while it is read, then the whole month: no look between them with only a part of what the month holds
    const seen = looks().filter((look) => look !== "");
    expect(seen.length, seen.join("\n")).toBeLessThanOrEqual(2);
  });
});

describe("app.design.33: C-419: the status slot looks pressable and the moment the connection goes says one line over the head", () => {
  test("app.design.33: the disc has an edge and is pressed down; the bubble is out of the flow, takes no press, is a status and goes after 3s", async () => {
    await openApp("/settings");
    await screen.findByRole("heading", { level: 1 });
    expect(document.querySelector("[data-slot=status-bubble]")).toBeNull();
    goOffline();
    const button = await slotButton(said(m.sync_offline()));
    // the pill (Avara live-pulse-pill) around the disc has the edge and sinks when pressed
    const pill = button.querySelector("[data-slot=status-pill]");
    expect(pill?.className).toContain("border");
    expect(pill?.className).toContain("group-active/slot:scale-95");
    expect(button.closest("[data-slot=status-slot]")?.className).toContain("size-target");
    const words = await screen.findByText(m.sync_offline_moment());
    const bubble = words.closest("[data-slot=status-bubble]") as HTMLElement;
    expect(bubble.getAttribute("role")).toBe("status");
    // out of the flow of the head (`absolute`), not over the screen, and it takes no press
    expect(bubble.className).toContain("absolute");
    expect(bubble.className).toContain("pointer-events-none");
    expect(bubble.className).not.toContain("fixed");
    // the slot's own place holds no words: the line has its own place in the head, left of the slot
    expect(
      within(button.parentElement as HTMLElement).queryByText(m.sync_offline_moment()),
    ).toBeNull();
    await waitFor(() => expect(screen.queryByText(m.sync_offline_moment())).toBeNull(), {
      timeout: 5000,
    });
    // the slot stays: the status is still true
    expect(await slotButton(said(m.sync_offline()))).toBeTruthy();
  });

  test("app.design.33: an app opened with no connection says nothing at the moment: the bubble is for the change", async () => {
    goOffline();
    await openApp("/settings");
    await slotButton(said(m.sync_offline()));
    await settle(500);
    expect(screen.queryByText(m.sync_offline_moment())).toBeNull();
  });
});

describe("app.design.34: C-420: the burst of a landing sticker flies out of the sticker", () => {
  test("app.design.34: three pieces over the sticker, free to overflow, that reach 12px past its 28px edge", async () => {
    const { container, unmount } = render(
      <StickerStick tilt={2} play>
        <i />
      </StickerStick>,
    );
    const burst = container.querySelector("[data-slot=burst]") as HTMLElement;
    expect(burst.className).toContain("overflow-visible");
    expect(burst.className).toContain("z-10");
    expect(burst.className).toContain("pointer-events-none");
    expect(burst.children).toHaveLength(3);
    unmount();
    const gallery = render(<Burst />);
    expect(gallery.container.querySelector("[data-slot=burst]")?.children).toHaveLength(12);
  });
});

describe("app.design.35: C-421: what the form says of the first field's words is in the label's line", () => {
  const FORMS: ReadonlyArray<readonly [string, () => string, string, RegExp]> = [
    ["a new routine", () => "/routines/new", m.routine_name_label(), /./],
    ["a new access key", () => "/settings/tokens/new", m.tokens_form_name(), /./],
  ];
  for (const [name, pathOf, label] of FORMS)
    test(`app.design.35: ${name}: the restored-draft words and 되돌리기 stand at the end of the label, and nothing stands above the label`, async () => {
      const path = pathOf();
      const first = await openApp(path);
      const field = await screen.findByRole("textbox", { name: label });
      await first.user.type(field, "쓰다 만");
      await settle(700);
      const { user } = await openApp(path);
      await screen.findByRole("textbox", { name: label });
      void user;
      const note = await screen.findByText(m.common_draft_restored());
      // the label's line is the div that holds the label and the note (a form may put a count beside the note, in a span)
      const row = note.closest("div") as HTMLElement;
      // the label and the note are one line; the note is as tall as the label (14px) so the line does not grow with it
      expect(within(row).getByText(label)).toBeTruthy();
      expect(note.parentElement?.className).toContain("h-3.5");
      expect(note.parentElement?.className).toContain("justify-end");
      // nothing is drawn above the first field's line in the form but what the form's own first line is
      const form = row.closest("form") as HTMLElement;
      const own = [...form.children].find((child) => child.contains(row)) as HTMLElement;
      const above = [...form.children].slice(0, [...form.children].indexOf(own));
      // at most the form's own line of words (the date of a new plan) is above the first field
      expect(above.every((each) => each.tagName === "P")).toBe(true);
      expect(above.length).toBeLessThanOrEqual(1);
    });

  test("app.design.35: a page opened on nothing typed has the label alone: no line is held above the field", async () => {
    await openApp("/routines/new");
    const field = await screen.findByRole("textbox", { name: m.routine_name_label() });
    const form = field.closest("form") as HTMLElement;
    expect(screen.queryByText(m.common_draft_restored())).toBeNull();
    expect(form.firstElementChild?.contains(field)).toBe(true);
  });

  test("app.design.35: a plan: the title is the tile's own words with no label above it, and the restored-draft words and 되돌리기 stand under the tile", async () => {
    const path = pageOfPlan();
    const first = await openApp(path);
    await first.user.type(
      await screen.findByRole("textbox", { name: m.day_title_label() }),
      "쓰다 만",
    );
    await settle(700);
    await openApp(path);
    const field = await screen.findByRole("textbox", { name: m.day_title_label() });
    const note = await screen.findByText(m.common_draft_restored());
    expect(
      within(note.closest("form") as HTMLElement).getByRole("button", { name: m.common_undo() }),
    ).toBeTruthy();
    // the field has no label line of its own: nothing but the tile is above the note
    expect(field.closest("label")).toBeNull();
    expect(note.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });
});

describe("app.design.36: C-422: the day's page has the holiday's name in its own line, there before the read ends", () => {
  test("app.design.36: 한글날 has its name in the holiday colour in a line that stands from the first frame; a day that is none has the line empty", async () => {
    serverTakesTime(200);
    const year = thisYear;
    await openApp(`/day/${year}-10-09`);
    const layer = await theDayAsDrawn();
    const line = layer.querySelector("[data-slot=holiday-name]") as HTMLElement;
    expect(line).not.toBeNull();
    expect(line.textContent).toBe("");
    await waitFor(() => expect(line.textContent).toBe("한글날"), { timeout: 6000 });
    // the same element all along: the read of the holidays moved nothing
    expect(layer.querySelector("[data-slot=holiday-name]")).toBe(line);
    expect(line.className).toContain("text-holiday");
    // the cell of the calendar says it for a reader, as before
    expect(screen.getByRole("heading", { level: 2, name: new RegExp(`10월 9일`) })).toBeTruthy();
  });

  test("app.design.36: an ordinary day has the line and no words", async () => {
    await openApp(`/day/${today}`);
    const layer = await theDay();
    await settle(600);
    const line = layer.querySelector("[data-slot=holiday-name]") as HTMLElement;
    expect(line).not.toBeNull();
    expect(line.textContent).toBe("");
  });
});

describe("app.design.37: C-423: a record the server refused has the mark of an error, not of information", () => {
  test("app.design.37: the refusal's mark is the exclamation (a triangle) and the unsent one is the circle of information", async () => {
    await deviceOf("usr_seed001").rejected.add({
      owner: "usr_seed001",
      operation: "plan-items.complete",
      input: { id: newId("itm"), today },
      code: "PLAN_ITEM_NOT_FOUND",
      message: "x",
      createdAt: Date.now(),
    });
    await openApp("/settings");
    const button = await slotButton(said(m.sync_rejected({ count: 1 })));
    const marks = button.querySelectorAll("svg path");
    const shapes = [...marks].map((path) => path.getAttribute("d"));
    expect(shapes.some((d) => d?.startsWith("M12 4L21"))).toBe(true);
    expect(button.querySelector("svg circle")).toBeNull();
    // and the words carry no exclamation: the mark does
    expect(button.getAttribute("aria-label")).not.toContain("!");
  });
});
