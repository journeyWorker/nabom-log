import { monthlyRrule } from "@nabom/domain";
import { beforeAll, describe, expect, test } from "vite-plus/test";
import { applyPending } from "~/entities/plan-item/model/overlay.ts";
import { chainEndOf } from "~/entities/plan-item/model/chain.ts";
import { datedEntries, summarize, bonusOn } from "~/entities/plan-item/model/entry.ts";
import { loadRepeatDays } from "~/entities/plan-item/model/repeat-days.ts";
import type { Snapshot } from "~/entities/plan-item/model/snapshot.ts";
import { entryAt, entryIdOf } from "~/pages/calendar/model/address.ts";
import type { PlanItem } from "~/shared/api/index.ts";
import type { OutboxRow } from "~/shared/outbox/index.ts";

/* as the app has it once its first screen is drawn */
beforeAll(loadRepeatDays);

const row = (operation: string, input: object): OutboxRow => ({
  key: "k",
  owner: "u",
  operation,
  input,
  createdAt: 0,
});

const item = (id: string, on: string, extra: Partial<PlanItem> = {}): PlanItem => ({
  id,
  title: id,
  category: "todo",
  placement: { kind: "date", on },
  outcome: "open",
  ...extra,
});

const context = { today: "2026-11-24", from: "2026-11-01", to: "2026-11-30" };
const snapshot = (items: ReadonlyArray<PlanItem>): Snapshot => ({
  items,
  occurrences: [],
  series: [],
});

describe("monthly repeat", () => {
  test("a plan on the 31st is never lost in a short month", () => {
    const on = (byMonthDay: number, from: string, to: string) =>
      applyPending(
        snapshot([]),
        [
          row("plan-series.create", {
            id: "s",
            title: "t",
            category: "fixed",
            rrule: monthlyRrule(byMonthDay),
            start: "2026-01-01",
          }),
        ],
        { today: from, from, to },
      ).occurrences.map((each) => each.originalDate);
    expect(on(31, "2026-04-01", "2026-04-30")).toEqual(["2026-04-30"]);
    expect(on(30, "2026-05-01", "2026-05-31")).toEqual(["2026-05-30"]);
    expect(on(-1, "2026-05-01", "2026-05-31")).toEqual(["2026-05-31"]);
  });

  test("there is no occurrence before the start", () => {
    const shown = applyPending(
      snapshot([]),
      [
        row("plan-series.create", {
          id: "s",
          title: "t",
          category: "fixed",
          rrule: monthlyRrule(15),
          start: "2026-03-01",
        }),
      ],
      { today: "2026-02-01", from: "2026-02-01", to: "2026-02-28" },
    );
    expect(shown.occurrences).toEqual([]);
  });
});

describe("what the screen shows while writes wait on the device", () => {
  test("postponing leaves a trace on the old day and a plan on the new one", () => {
    const shown = applyPending(
      snapshot([item("a", "2026-11-24")]),
      [row("plan-items.move", { id: "a", newId: "b", to: { kind: "date", on: "2026-11-25" } })],
      context,
    );
    const entries = datedEntries(shown);
    expect(entries.find((entry) => entry.key === "a")?.state).toBe("postponed");
    expect(entries.find((entry) => entry.key === "b")).toMatchObject({
      on: "2026-11-25",
      state: "open",
    });
  });

  test("when a refused write leaves the outbox the screen returns to the server's answer", () => {
    const base = snapshot([item("a", "2026-11-24")]);
    const withWrite = applyPending(
      base,
      [row("plan-items.complete", { id: "a", today: "2026-11-24" })],
      context,
    );
    expect(datedEntries(withWrite)[0]?.state).toBe("done");
    expect(datedEntries(applyPending(base, [], context))[0]?.state).toBe("open");
  });

  test("cancelling a postponement removes the whole chain", () => {
    const moved = applyPending(
      snapshot([item("a", "2026-11-24")]),
      [
        row("plan-items.move", { id: "a", newId: "b", to: { kind: "date", on: "2026-11-25" } }),
        row("plan-items.move", { id: "b", newId: "c", to: { kind: "someday" } }),
        row("plan-items.revert-move", { id: "a" }),
      ],
      context,
    );
    expect(moved.items.map((entry) => entry.id)).toEqual(["a"]);
    expect(datedEntries(moved)[0]?.state).toBe("open");
  });

  test("a postponed plan that was then done cannot be cancelled: the chain's end is done", () => {
    const shown = applyPending(
      snapshot([item("a", "2026-11-24")]),
      [
        row("plan-items.move", { id: "a", newId: "b", to: { kind: "date", on: "2026-11-25" } }),
        row("plan-items.complete", { id: "b", today: "2026-11-25" }),
      ],
      context,
    );
    const origin = datedEntries(shown).find((entry) => entry.key === "a");
    expect(origin && chainEndOf(shown, origin)?.outcome).toBe("done");
  });

  test("doing a future plan today makes it early and gives today a bonus sticker, outside the count", () => {
    const shown = applyPending(
      snapshot([item("a", "2026-11-24"), item("later", "2026-11-28")]),
      [row("plan-items.complete", { id: "later", today: "2026-11-24" })],
      context,
    );
    const entries = datedEntries(shown);
    const bonus = bonusOn(entries, "2026-11-24");
    expect(bonus.map((entry) => entry.key)).toEqual(["later"]);
    const today = entries.filter((entry) => entry.on === "2026-11-24");
    expect(summarize(today, bonus)).toEqual({ total: 1, done: 0, postponed: 0, bonus: 1 });
  });

  test("postponed plans are not in the count of the day they left", () => {
    const shown = applyPending(
      snapshot([item("a", "2026-11-24"), item("b", "2026-11-24"), item("c", "2026-11-24")]),
      [
        row("plan-items.complete", { id: "a", today: "2026-11-24" }),
        row("plan-items.move", { id: "b", newId: "b2", to: { kind: "someday" } }),
      ],
      context,
    );
    const today = datedEntries(shown).filter((entry) => entry.on === "2026-11-24");
    expect(summarize(today, [])).toEqual({ total: 2, done: 1, postponed: 1, bonus: 0 });
  });

  test("a write the server already has is drawn once: one id, one row", () => {
    const base = snapshot([item("a", "2026-11-24"), item("b2", "2026-11-25")]);
    const shown = applyPending(
      base,
      [
        row("plan-items.create", {
          id: "a",
          title: "a",
          category: "todo",
          placement: { kind: "date", on: "2026-11-24" },
        }),
        row("plan-items.move", { id: "a", newId: "b2", to: { kind: "date", on: "2026-11-25" } }),
      ],
      context,
    );
    expect(shown.items.map((entry) => entry.id).sort()).toEqual(["a", "b2"]);
  });
});

describe("what the contract's writes do on the screen", () => {
  const occurrence = {
    seriesId: "ser",
    originalDate: "2026-11-28",
    title: "월세",
    category: "fixed" as const,
    rrule: "FREQ=MONTHLY;BYMONTHDAY=28",
  };

  test("doing a repeat's occurrence before its day dates it today and makes it early", () => {
    const shown = applyPending(
      { items: [], occurrences: [{ ...occurrence, outcome: "open" }], series: [] },
      [row("occurrences.complete", { seriesId: "ser", date: "2026-11-28", today: "2026-11-24" })],
      context,
    );
    expect(shown.occurrences[0]).toMatchObject({
      outcome: "done",
      doneOn: "2026-11-24",
      early: true,
    });
  });

  test("deleting a repeat keeps what was done or postponed from today on", () => {
    const open = (date: string) => ({
      ...occurrence,
      originalDate: date,
      outcome: "open" as const,
    });
    const shown = applyPending(
      {
        items: [],
        occurrences: [
          open("2026-11-20"),
          { ...open("2026-11-24"), outcome: "done" as const, doneOn: "2026-11-24" },
          open("2026-11-25"),
        ],
        series: [],
      },
      [row("plan-series.delete", { id: "ser", today: "2026-11-24" })],
      context,
    );
    expect(shown.occurrences.map((each) => each.originalDate)).toEqual([
      "2026-11-20",
      "2026-11-24",
    ]);
  });

  test("a new rule shows its short-month day, and a short month never loses the plan", () => {
    const february = { today: "2026-02-10", from: "2026-02-01", to: "2026-02-28" };
    const shown = applyPending(
      snapshot([]),
      [
        row("plan-series.create", {
          id: "ser",
          title: "월세",
          category: "fixed",
          rrule: monthlyRrule(31),
          start: "2026-01-01",
        }),
      ],
      february,
    );
    expect(shown.occurrences.map((each) => each.originalDate)).toEqual(["2026-02-28"]);
  });

  test("giving back a postponement from the middle of a chain gives back the whole chain", () => {
    const shown = applyPending(
      snapshot([item("a", "2026-11-24", { chainRootOn: "2026-11-24" })]),
      [
        row("plan-items.move", { id: "a", newId: "b", to: { kind: "date", on: "2026-11-25" } }),
        row("plan-items.move", { id: "b", newId: "c", to: { kind: "date", on: "2026-11-26" } }),
        row("plan-items.revert-move", { id: "b" }),
      ],
      context,
    );
    expect(shown.items.map((each) => each.id)).toEqual(["a"]);
    expect(shown.items[0]?.movedTo).toBeUndefined();
  });

  test("a plan that was never moved is not 다시 챙긴 일 when done; the end of a postponed one is", () => {
    const shown = applyPending(
      snapshot([item("a", "2026-11-24", { chainRootOn: "2026-11-24" })]),
      [
        row("plan-items.move", { id: "a", newId: "b", to: { kind: "date", on: "2026-11-25" } }),
        row("plan-items.complete", { id: "b", today: "2026-11-25" }),
      ],
      context,
    );
    const entries = datedEntries(shown);
    expect(entries.find((entry) => entry.key === "a")?.recovered).toBe(false);
    expect(entries.find((entry) => entry.key === "b")?.recovered).toBe(true);
  });
});

describe("the address of a row", () => {
  test("a plan and an occurrence of a rule are found again from the day and the id in the address", () => {
    const shown = applyPending(
      snapshot([item("a", "2026-11-24")]),
      [
        row("plan-series.create", {
          id: "s",
          title: "t",
          category: "fixed",
          rrule: monthlyRrule(24),
          start: "2026-11-01",
        }),
      ],
      context,
    );
    const entries = datedEntries(shown);
    for (const entry of entries) expect(entryAt(entries, entry.on, entryIdOf(entry))).toBe(entry);
    expect(entries.map(entryIdOf)).toEqual(["a", "s"]);
    expect(entryAt(entries, "2026-11-25", "a")).toBeUndefined();
  });
});
