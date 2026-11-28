// @vitest-environment jsdom
/**
 * The to-dos with no day, the ones that hang on a plan, a place and the time a plan really took, as a person meets them
 * with no connection and again when it is back (briefs todo-tab, plan-todos, plan-place, actual-time). The screens of the
 * new design are not built yet: a probe of the app's own hooks (`useScheduleActions`, the someday list, a stretch of the
 * calendar, the to-dos of a plan) is drawn inside the app's sync, over the mock server that runs the server's own rules.
 * What it draws while the writes wait on the device is what it draws after the server has them.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, onTestFinished, test } from "vite-plus/test";
import {
  cutConnection,
  mockState,
  refusedWrites,
  restoreConnection,
  screen,
  serverDoes,
  serverIs,
  settle,
  useApp,
  waitFor,
  waitingWrites,
  within,
} from "./support/dom.tsx";
import { SEED_OWNER } from "./support/device-store.ts";
import { itemView } from "../mocks/schedule.ts";
import {
  bonusOn,
  childKeyOf,
  datedEntries,
  summarize,
  useChildren,
  usePlanSnapshot,
  useScheduleActions,
  countedOn,
  rowsOn,
  type Entry,
} from "~/entities/plan-item/index.ts";
import { useSomedayItems } from "~/pages/someday/model/use-someday-items.ts";
import { viewerQuery } from "~/shared/auth/index.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import { closeDeviceStore, openDeviceStore } from "~/shared/outbox/db.ts";
import { reasonOf } from "~/shared/outbox/rejections.ts";
import { m } from "~/shared/i18n/index.ts";
import { SyncProvider } from "~/shared/sync/index.ts";
import { Button, Toasts } from "~/shared/ui/index.ts";
import type { MockState } from "../mocks/store.ts";
import type { PlanItemState } from "@nabom/domain";

useApp();

const today = todayOf();
const later = addDays(today, 3);

/** The ids of the plans of a test: a name for each, made as the device makes an id. */
const ids = new Map<string, string>();
const idOf = (name: string): string => {
  const known = ids.get(name);
  if (known !== undefined) return known;
  const made = newId("itm");
  ids.set(name, made);
  return made;
};
beforeEach(() => ids.clear());
// the probe's sync stops sending before the device's store closes under it
afterEach(() => {
  cleanup();
  closeDeviceStore();
});

const todo = (name: string, title: string, extra: Partial<PlanItemState> = {}): PlanItemState => ({
  id: idOf(name),
  title,
  category: "todo",
  placement: { kind: "someday" },
  outcome: "open",
  chainRoot: idOf(name),
  ...extra,
});
const eventOn = (name: string, title: string, on: string): PlanItemState => ({
  id: idOf(name),
  title,
  category: "anniversary",
  placement: { kind: "date", on },
  outcome: "open",
  chainRoot: idOf(name),
  chainRootOn: on,
});

/** What an entry is as a person reads it. */
const lineOf = (entry: Entry): string =>
  [
    entry.title,
    entry.state,
    entry.early ? "bonus" : "",
    entry.place === undefined ? "" : `@${entry.place.text}`,
    entry.outdoor === true ? "outdoor" : "",
    entry.actual === undefined ? "" : `${entry.actual.start}-${entry.actual.end}`,
    entry.parentKey === undefined ? "" : `hangs:${entry.parentKey}`,
  ]
    .filter((part) => part !== "")
    .join(" | ");

/** The plans of the shown days from the server's own rows, as the same function reads them. */
const serverLines = (state: MockState): ReadonlyArray<string> =>
  datedEntries({ items: state.items.map(itemView), occurrences: [], series: [] })
    .filter((entry) => entry.on >= addDays(today, -1) && entry.on <= addDays(today, 10))
    .map(lineOf)
    .toSorted();

interface Opened {
  readonly press: (name: string) => Promise<void>;
  /** The words of one list, line by line. */
  readonly list: (id: string) => ReadonlyArray<string>;
  /** Every look the list had since `reset`, as lines. */
  readonly watch: (id: string) => ReadonlyArray<string>;
  /** From here on `watch` has the looks that follow. */
  readonly reset: () => void;
}

/** The app's hooks, as a screen reads them: the list of the to-dos with no day, today and the days after it, and the to-dos of one plan. */
function Probe({
  planKey,
  plans,
}: {
  readonly planKey: string;
  readonly plans: ReadonlyArray<string>;
}) {
  const actions = useScheduleActions();
  const waiting = useSomedayItems();
  const { snapshot, status } = usePlanSnapshot(addDays(today, -1), addDays(today, 10));
  const hung = useChildren(planKey);
  const entries = datedEntries(snapshot).filter((entry) => entry.on >= addDays(today, -1));
  const day = rowsOn(entries, today);
  const summary = summarize(countedOn(day, today), bonusOn(entries, today));
  return (
    <div>
      <ul data-testid="waiting">
        {(waiting.items ?? []).map((item) => (
          <li key={item.id}>
            <span>{item.title}</span>
            <Button aria-label={`check ${item.id}`} onClick={() => void actions.checkSomeday(item)}>
              check
            </Button>
            {plans.map((plan) => (
              <Button
                key={plan}
                aria-label={`hang ${item.id} on ${plan}`}
                onClick={() => void actions.attach(item, { kind: "item", id: plan })}
              >
                hang
              </Button>
            ))}
          </li>
        ))}
      </ul>
      <ul data-testid="hung">
        {(hung.items ?? []).map((item) => (
          <li key={item.id}>
            <span>{item.title}</span>
            <Button aria-label={`let go ${item.id}`} onClick={() => void actions.detach(item)}>
              let go
            </Button>
          </li>
        ))}
      </ul>
      <ul data-testid="days">
        {entries.map((entry) => (
          <li key={entry.key}>
            <span>{lineOf(entry)}</span>
          </li>
        ))}
      </ul>
      <ul data-testid="plans">
        {entries.map((entry) => (
          <li key={entry.key}>
            <Button
              aria-label={`postpone ${entry.key}`}
              onClick={() =>
                void actions.postpone(entry, { kind: "date", on: addDays(entry.on, 2) })
              }
            >
              postpone
            </Button>
          </li>
        ))}
      </ul>
      <Toasts />
      <p data-testid="status">{status}</p>
      <p data-testid="numbers">{JSON.stringify(summary)}</p>
      <div data-testid="made">
        <Button
          aria-label="add with a place"
          onClick={() =>
            void actions.add({
              title: "한강 산책",
              category: "appointment",
              on: today,
              when: { kind: "timed", start: "19:30", end: "21:30" },
              place: { text: " 뚝섬 한강공원 ", region: "11200" },
              outdoor: true,
            })
          }
        >
          add
        </Button>
        {entries
          .filter((entry) => entry.when?.kind === "timed")
          .map((entry) => (
            <span key={entry.key}>
              <Button aria-label={`check ${entry.key}`} onClick={() => void actions.toggle(entry)}>
                toggle
              </Button>
              <Button
                aria-label={`took ${entry.key}`}
                onClick={() => void actions.recordTime(entry, { start: "19:40", end: "22:10" })}
              >
                took
              </Button>
            </span>
          ))}
      </div>
    </div>
  );
}

/** The probe inside the app's sync, for the person the mock server says is signed in. */
const open = async (planKey = "", plans: ReadonlyArray<string> = []): Promise<Opened> => {
  openDeviceStore(SEED_OWNER);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(viewerQuery.queryKey, { id: SEED_OWNER, name: "또뚱", operator: false });
  const looks = new Map<string, Array<string>>();
  render(
    <QueryClientProvider client={client}>
      <SyncProvider
        onChange={() => client.invalidateQueries()}
        onWrite={() => client.cancelQueries()}
      >
        <Probe planKey={planKey} plans={plans} />
      </SyncProvider>
    </QueryClientProvider>,
  );
  const textOf = (id: string): ReadonlyArray<string> =>
    [
      ...(document
        .querySelector(`[data-testid=${id}]`)
        ?.querySelectorAll("li > span:first-child") ?? []),
    ].map((span) => span.textContent ?? "");
  const observer = new MutationObserver(() => {
    for (const id of ["waiting", "hung", "days"]) {
      const now = textOf(id).join("\n");
      const seen = looks.get(id) ?? [];
      if (seen.at(-1) !== now) looks.set(id, [...seen, now]);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  onTestFinished(() => observer.disconnect());
  return {
    press: async (name) => {
      const button = await screen.findByRole("button", { name });
      await act(async () => button.click());
    },
    list: textOf,
    watch: (id) => looks.get(id) ?? [],
    reset: () => {
      for (const id of ["waiting", "hung", "days"]) looks.set(id, [textOf(id).join("\n")]);
    },
  };
};

const untilTheServerHasIt = async (): Promise<void> => {
  await waitFor(async () => expect(await waitingWrites()).toEqual([]), {
    timeout: 8000,
    interval: 20,
  });
  await settle(700);
};

const linesOfDays = (screenList: ReadonlyArray<string>): ReadonlyArray<string> =>
  screenList.filter((line) => line !== "").toSorted();

describe("schedule.todo-web.06: a to-do with no day is checked with no connection", () => {
  test("schedule.todo-web.06: it leaves the list and is on today as a bonus at once, and when the connection is back it is the plan the server has", async () => {
    serverIs({
      empty: true,
      seed: (state) => state.items.push(todo("t1", "빨래"), todo("t2", "장보기")),
    });
    const probe = await open();
    await waitFor(() => expect(probe.list("waiting").toSorted()).toEqual(["빨래", "장보기"]));
    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("success"));
    cutConnection();

    await probe.press(`check ${idOf("t1")}`);
    // the list has the other one; today has the to-do as done, an acorn, and it is in none of the plan's numbers
    await waitFor(() => expect(probe.list("waiting")).toEqual(["장보기"]));
    expect(probe.list("days")).toContain("빨래 | done | bonus");
    expect(JSON.parse(screen.getByTestId("numbers").textContent ?? "{}")).toEqual({
      total: 0,
      done: 0,
      postponed: 0,
      bonus: 1,
    });
    const waiting = await waitingWrites();
    expect(waiting.map((row) => row.operation)).toEqual(["plan-items.complete"]);
    // the id of the plan that is made is the device's, so that a retry is the same plan, and what the screen knew stays on the device only
    const written = waiting[0]?.input as { newId?: string } | undefined;
    expect(written?.newId).toMatch(/^itm_/);
    const asDrawn = linesOfDays(probe.list("days"));
    probe.reset();

    restoreConnection();
    await untilTheServerHasIt();
    // the server has the plan the screen drew, field by field, and the screen never lost the plan on the way to it
    expect(
      mockState().items.find((each) => each.title === "빨래" && each.outcome === "done"),
    ).toBeDefined();
    expect(linesOfDays(probe.list("days"))).toEqual(asDrawn);
    expect(linesOfDays(probe.list("days"))).toEqual(
      serverLines(mockState()).filter((line) => line.startsWith("빨래")),
    );
    expect(probe.list("waiting")).toEqual(["장보기"]);
    for (const look of probe.watch("days")) expect(look).toContain("빨래 | done | bonus");
    for (const look of probe.watch("waiting")) expect(look).toBe("장보기");
  });
});

describe("schedule.todo-web.07: a checked to-do that the server refuses", () => {
  test("schedule.todo-web.07: it is on the list again and is not on today, and the refused write is kept with its sentence", async () => {
    serverIs({
      scenario: "reject",
      empty: true,
      seed: (state) => state.items.push(todo("t1", "빨래")),
    });
    const probe = await open();
    await waitFor(() => expect(probe.list("waiting")).toEqual(["빨래"]));

    await probe.press(`check ${idOf("t1")}`);
    await waitFor(async () => expect(await refusedWrites()).toHaveLength(1), {
      timeout: 8000,
      interval: 20,
    });
    await waitFor(() => expect(probe.list("waiting")).toEqual(["빨래"]));
    expect(probe.list("days")).toEqual([]);
    const [refused] = await refusedWrites();
    expect(refused?.operation).toBe("plan-items.complete");
    expect(reasonOf(refused as never).length).toBeGreaterThan(0);
    expect(mockState().items.map((each) => each.outcome)).toEqual(["open"]);
  });
});

describe("schedule.todo-web.08: a checked to-do given back with 되돌리기", () => {
  test("schedule.todo-web.08: it is on the list again and today has nothing, with no connection, and the server has what the screen drew", async () => {
    serverIs({ empty: true, seed: (state) => state.items.push(todo("t1", "빨래")) });
    const probe = await open();
    await waitFor(() => expect(probe.list("waiting")).toEqual(["빨래"]));
    cutConnection();
    await probe.press(`check ${idOf("t1")}`);
    await waitFor(() => expect(probe.list("days")).toContain("빨래 | done | bonus"));

    // the toast says what was done, in the voice of the place, and the button gives it back
    const toast = await screen.findByRole("status");
    expect(within(toast).getByText(m.someday_checked_toast())).toBeDefined();
    await act(async () => within(toast).getByRole("button", { name: m.common_undo() }).click());
    await waitFor(() => expect(probe.list("waiting")).toEqual(["빨래"]));
    expect(probe.list("days")).toEqual([]);
    expect((await waitingWrites()).map((row) => row.operation)).toEqual([
      "plan-items.complete",
      "plan-items.revert-move",
    ]);

    restoreConnection();
    await untilTheServerHasIt();
    expect(mockState().items.map((each) => each.id)).toEqual([idOf("t1")]);
    expect(mockState().items[0]?.movedTo).toBeUndefined();
    expect(probe.list("waiting")).toEqual(["빨래"]);
    expect(probe.list("days")).toEqual([]);
  });
});

describe("schedule.child-web.07: a to-do hung on a plan with no connection", () => {
  test("schedule.child-web.07: it leaves the list and is in its plan's group at once, and the server has it hung when the connection is back", async () => {
    serverIs({
      empty: true,
      seed: (state) =>
        state.items.push(
          eventOn("e1", "똥구리 생일", later),
          todo("t1", "선물 고르기"),
          todo("t2", "카드 쓰기"),
        ),
    });
    const probe = await open(idOf("e1"), [idOf("e1")]);
    await waitFor(() =>
      expect(probe.list("waiting").toSorted()).toEqual(["선물 고르기", "카드 쓰기"]),
    );
    cutConnection();

    await probe.press(`hang ${idOf("t1")} on ${idOf("e1")}`);
    await waitFor(() => expect(probe.list("waiting")).toEqual(["카드 쓰기"]));
    expect(probe.list("hung")).toEqual(["선물 고르기"]);
    probe.reset();

    restoreConnection();
    await untilTheServerHasIt();
    expect(mockState().items.find((each) => each.id === idOf("t1"))?.parent).toEqual({
      kind: "item",
      id: idOf("e1"),
    });
    expect(probe.list("waiting")).toEqual(["카드 쓰기"]);
    expect(probe.list("hung")).toEqual(["선물 고르기"]);
    for (const look of probe.watch("hung")) expect(look).toContain("선물 고르기");
  });
});

describe("schedule.child-web.08: a to-do let go of its plan with no connection", () => {
  test("schedule.child-web.08: let go of its plan with no connection, it is out of the group at once and is on the list when the connection is back", async () => {
    serverIs({
      empty: true,
      seed: (state) =>
        state.items.push(
          eventOn("e1", "똥구리 생일", later),
          todo("t1", "선물 고르기", { parent: { kind: "item", id: idOf("e1") } }),
        ),
    });
    const probe = await open(idOf("e1"), []);
    await waitFor(() => expect(probe.list("hung")).toEqual(["선물 고르기"]));
    cutConnection();

    await probe.press(`let go ${idOf("t1")}`);
    await waitFor(() => expect(probe.list("hung")).toEqual([]));
    // it is drawn on the list of the to-dos with no day at the same moment: it is in neither place for no time
    expect(probe.list("waiting")).toEqual(["선물 고르기"]);

    restoreConnection();
    await untilTheServerHasIt();
    expect(mockState().items.find((each) => each.id === idOf("t1"))?.parent).toBeUndefined();
    expect(probe.list("waiting")).toEqual(["선물 고르기"]);
    expect(probe.list("hung")).toEqual([]);
  });
});

describe("schedule.child-web.09: a plan postponed with no connection", () => {
  test("schedule.child-web.09: the plan postponed, its to-dos are still in its group, with no connection and after it", async () => {
    serverIs({
      empty: true,
      seed: (state) =>
        state.items.push(
          eventOn("e1", "똥구리 생일", later),
          todo("t1", "선물", { parent: { kind: "item", id: idOf("e1") } }),
        ),
    });
    const probe = await open(idOf("e1"), []);
    await waitFor(() => expect(probe.list("hung")).toEqual(["선물"]));
    await waitFor(() =>
      expect(probe.list("days").some((line) => line.startsWith("똥구리 생일"))).toBe(true),
    );
    cutConnection();

    await probe.press(`postpone ${idOf("e1")}`);
    await waitFor(() =>
      expect(
        probe
          .list("days")
          .filter((line) => line.startsWith("똥구리 생일"))
          .toSorted(),
      ).toEqual(["똥구리 생일 | open", "똥구리 생일 | postponed"]),
    );
    expect(probe.list("hung")).toEqual(["선물"]);
    probe.reset();

    restoreConnection();
    await untilTheServerHasIt();
    const second = mockState().items.find((each) => each.movedFrom?.id === idOf("e1"));
    expect(second?.chainRoot).toBe(idOf("e1"));
    expect(childKeyOf(itemView(second as PlanItemState))).toBe(idOf("e1"));
    expect(probe.list("hung")).toEqual(["선물"]);
    for (const look of probe.watch("hung")) expect(look).toContain("선물");
  });
});

describe("schedule.actual-web.05: a plan with a place and the time it really took, with no connection", () => {
  test("schedule.actual-web.05: written with its place, done, and the time it took written, it is what the server has when the connection is back", async () => {
    serverIs({ empty: true });
    const probe = await open();
    // the days were read: the device has them when the connection goes
    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("success"));
    cutConnection();

    await probe.press("add with a place");
    await waitFor(() =>
      expect(probe.list("days")).toEqual(["한강 산책 | open | @뚝섬 한강공원 | outdoor"]),
    );
    const key = (await waitingWrites())[0]?.input as { id: string };
    await probe.press(`check ${key.id}`);
    await waitFor(() =>
      expect(probe.list("days")).toEqual([
        "한강 산책 | done | @뚝섬 한강공원 | outdoor | 19:30-21:30",
      ]),
    );
    await probe.press(`took ${key.id}`);
    await waitFor(() =>
      expect(probe.list("days")).toEqual([
        "한강 산책 | done | @뚝섬 한강공원 | outdoor | 19:40-22:10",
      ]),
    );
    const asDrawn = linesOfDays(probe.list("days"));

    restoreConnection();
    await untilTheServerHasIt();
    expect(linesOfDays(probe.list("days"))).toEqual(asDrawn);
    expect(serverLines(mockState())).toEqual(asDrawn);
    const kept = mockState().items.find((each) => each.id === key.id);
    expect(kept?.when).toEqual({ kind: "timed", start: "19:30", end: "21:30" });
    expect(kept?.actual).toEqual({ start: "19:40", end: "22:10" });
    expect(kept?.place).toEqual({ text: "뚝섬 한강공원", region: "11200" });
  });
});

describe("schedule.actual-web.04: the time a plan took that the server refuses", () => {
  test("schedule.actual-web.04: the time it took is refused for a plan that is not done, and the screen is back at what the server says", async () => {
    serverIs({ empty: true });
    const probe = await open();
    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("success"));
    await probe.press("add with a place");
    await untilTheServerHasIt();
    const id = mockState().items[0]?.id ?? "";
    serverDoes("default");
    await probe.press(`took ${id}`);
    await waitFor(async () => expect(await refusedWrites()).toHaveLength(1), {
      timeout: 8000,
      interval: 20,
    });
    expect(probe.list("days")).toEqual(["한강 산책 | open | @뚝섬 한강공원 | outdoor"]);
    const [refused] = await refusedWrites();
    expect(refused?.field).toBe("/id");
    expect(reasonOf(refused as never)).toContain("걸린 시간");
    // no sentence of the new voice names the server, the device or the sync
    expect(reasonOf(refused as never)).not.toMatch(/서버|기기|동기화/);
  });
});
