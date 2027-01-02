/**
 * What each operation of the contract does on the mock server, by name. The handlers (`handlers.ts`) take the route,
 * the input's decoding and the answer's encoding from the contract; this table is the plugins' part: the schedule's
 * commands (`schedule.ts`), the invites, and who is asking; the other plugins' tables are in their own folders.
 */
import {
  type OccurrenceRef,
  type QueryRequest,
  InviteConflict,
  InviteNotFound,
  ScheduleSpec,
  AccountSpec,
  failureParts,
  parseQuery,
} from "@nabom/contract";
import {
  faceOf,
  lastDayOf,
  listOf as listRefOf,
  occurrencesBetween,
  overrideKey,
  parentKey,
  spanDays,
} from "@nabom/domain";
import { Result } from "effect";
import { loginImplementations, tokenImplementations } from "./account/index.ts";
import { dataImplementations } from "./data/index.ts";
import { feedbackImplementations } from "./feedback/index.ts";
import { holidayImplementations } from "./holiday/index.ts";
import { weatherImplementations } from "./weather/index.ts";
import { insightImplementations } from "./insight/index.ts";
import { listOf } from "./query.ts";
import { recordImplementations } from "./record/index.ts";
import { routineImplementations } from "./routine/index.ts";
import { Failed, itemView, occurrenceView, run, seriesView, type Written } from "./schedule.ts";
import { implement, type Implementation, type Outcome } from "./outcome.ts";
import type { MockState } from "./types.ts";

const MAX_EXPAND_DAYS = 400;

const parsed = (registry: Parameters<typeof parseQuery>[0], input: QueryRequest) => {
  const result = parseQuery(registry, input);
  if (Result.isFailure(result)) throw new Failed(failureParts(result.failure));
  return result.success;
};

const itemRegistry = ScheduleSpec.collections["plan-items"].query;
const seriesRegistry = ScheduleSpec.collections["plan-series"].query;
const orderRegistry = ScheduleSpec.collections["list-orders"].query;
const inviteRegistry = AccountSpec.collections.invites.query;
const itemOps = ScheduleSpec.collections["plan-items"].operations;
const seriesOps = ScheduleSpec.collections["plan-series"].operations;
const orderOps = ScheduleSpec.collections["list-orders"].operations;
const occurrenceOps = ScheduleSpec.collections.occurrences.operations;
const inviteOps = AccountSpec.collections.invites.operations;

const itemAnswer = ({ world, scopes }: Written, id: string): Outcome => {
  const item = world.items.get(id);
  if (item === undefined) throw new Error(`the write left no plan item ${id}`);
  return { data: itemView(item), scopes };
};

const seriesAnswer = ({ world, scopes }: Written, id: string): Outcome => {
  const series = world.series.get(id);
  if (series === undefined) throw new Error(`the write left no repeat ${id}`);
  return { data: seriesView(series), scopes };
};

const occurrenceAnswer = ({ world, scopes }: Written, ref: OccurrenceRef): Outcome => {
  const series = world.series.get(ref.seriesId);
  if (series === undefined) throw new Error(`the write left no repeat ${ref.seriesId}`);
  const override = world.overrides.get(overrideKey(ref.seriesId, ref.date));
  return {
    data: occurrenceView({
      series,
      originalDate: ref.date,
      override,
      face: faceOf(series, ref.date, override),
    }),
    scopes,
  };
};

const operator = (state: MockState): void => {
  if (state.session !== "operator")
    throw new Failed({ code: "ACCESS_DENIED", message: "only an operator may do this" });
};

export const implementations: Readonly<Record<string, Implementation>> = {
  ...tokenImplementations,
  ...loginImplementations,
  ...dataImplementations,
  ...routineImplementations,
  ...holidayImplementations,
  ...weatherImplementations,
  ...recordImplementations,
  ...insightImplementations,
  ...feedbackImplementations,
  whoami: (state) => ({
    data: { id: "usr_seed001", name: "사용자 A", operator: state.session === "operator" },
  }),

  "plan-items.list": implement(itemOps.list, (state, input) => {
    const page = listOf(
      state.items,
      (item) => ({
        id: item.id,
        on: item.placement.kind === "date" ? item.placement.on : undefined,
        placement: item.placement.kind,
        moved: item.movedTo !== undefined,
        outcome: item.outcome,
        doneOn: item.doneOn,
        category: item.category,
        endOn: lastDayOf(item),
        parent: item.parent === undefined ? undefined : parentKey(item.parent),
      }),
      parsed(itemRegistry, input),
    );
    return { data: { ...page, items: page.items.map(itemView) } };
  }),
  "plan-items.create": implement(itemOps.create, (state, input) =>
    itemAnswer(
      run(
        state,
        {
          kind: "add",
          id: input.id,
          title: input.title,
          category: input.category ?? "todo",
          placement: input.placement,
          ...(input.when === undefined ? {} : { when: input.when }),
          ...(input.memo === undefined ? {} : { memo: input.memo }),
          ...(input.place === undefined ? {} : { place: input.place }),
          ...(input.outdoor === undefined ? {} : { outdoor: input.outdoor }),
          ...(input.parent === undefined ? {} : { parent: input.parent }),
        },
        input.id,
      ),
      input.id,
    ),
  ),
  "plan-items.record-time": implement(itemOps["record-time"], (state, input) =>
    itemAnswer(
      run(
        state,
        { kind: "record-time", id: input.id, start: input.start, end: input.end },
        input.id,
      ),
      input.id,
    ),
  ),
  "plan-items.attach": implement(itemOps.attach, (state, input) =>
    itemAnswer(
      run(state, { kind: "attach", id: input.id, parent: input.parent }, input.id),
      input.id,
    ),
  ),
  "plan-items.detach": implement(itemOps.detach, (state, input) =>
    itemAnswer(run(state, { kind: "detach", id: input.id }, input.id), input.id),
  ),
  "plan-items.update": implement(itemOps.update, (state, input) =>
    itemAnswer(
      run(
        state,
        {
          kind: "revise",
          id: input.id,
          ...(input.title === undefined ? {} : { title: input.title }),
          ...(input.category === undefined ? {} : { category: input.category }),
          ...(input.placement === undefined ? {} : { placement: input.placement }),
          ...(input.when === undefined ? {} : { when: input.when }),
          ...(input.memo === undefined ? {} : { memo: input.memo }),
          ...(input.place === undefined ? {} : { place: input.place }),
          ...(input.outdoor === undefined ? {} : { outdoor: input.outdoor }),
          ...(input.today === undefined ? {} : { today: input.today }),
        },
        input.id,
      ),
      input.id,
    ),
  ),
  "plan-items.delete": implement(itemOps.delete, (state, input) => ({
    data: { id: input.id },
    scopes: run(state, { kind: "discard", id: input.id }, input.id).scopes,
  })),
  "plan-items.complete": implement(itemOps.complete, (state, input) => {
    const written = run(
      state,
      {
        kind: "complete",
        id: input.id,
        today: input.today,
      },
      input.id,
    );
    return itemAnswer(written, input.id);
  }),
  "plan-items.reopen": implement(itemOps.reopen, (state, input) =>
    itemAnswer(run(state, { kind: "reopen", id: input.id }, input.id), input.id),
  ),
  "plan-items.move": implement(itemOps.move, (state, input) =>
    itemAnswer(
      run(
        state,
        {
          kind: "move",
          id: input.id,
          newId: input.newId,
          to: input.to,
          ...(input.when === undefined ? {} : { when: input.when }),
          today: input.today,
        },
        input.id,
      ),
      input.newId,
    ),
  ),
  "plan-items.revert-move": implement(itemOps["revert-move"], (state, input) => ({
    data: { id: input.id },
    scopes: run(
      state,
      { kind: "revert-move", id: input.id, correction: input.correction === true },
      input.id,
    ).scopes,
  })),

  "plan-items.repeat": implement(itemOps.repeat, (state, input) =>
    seriesAnswer(
      run(
        state,
        { kind: "repeat-item", id: input.id, seriesId: input.seriesId, rrule: input.rrule },
        input.id,
      ),
      input.seriesId,
    ),
  ),

  "plan-series.list": implement(seriesOps.list, (state, input) => {
    const page = listOf(
      state.series,
      (series) => ({ id: series.id, start: series.start }),
      parsed(seriesRegistry, input),
    );
    return { data: { ...page, items: page.items.map(seriesView) } };
  }),
  "plan-series.create": implement(seriesOps.create, (state, input) =>
    seriesAnswer(
      run(
        state,
        {
          kind: "start-series",
          id: input.id,
          title: input.title,
          category: input.category ?? "todo",
          rrule: input.rrule,
          start: input.start,
          ...(input.when === undefined ? {} : { when: input.when }),
          ...(input.memo === undefined ? {} : { memo: input.memo }),
          ...(input.place === undefined ? {} : { place: input.place }),
          ...(input.outdoor === undefined ? {} : { outdoor: input.outdoor }),
        },
        input.id,
      ),
      input.id,
    ),
  ),
  "plan-series.delete": implement(seriesOps.delete, (state, input) =>
    seriesAnswer(
      run(
        state,
        {
          kind: "end-series",
          id: input.id,
          today: input.today,
          ...(input.scope === undefined ? {} : { scope: input.scope }),
          ...(input.from === undefined ? {} : { from: input.from }),
        },
        input.id,
      ),
      input.id,
    ),
  ),
  "plan-series.expand": implement(seriesOps.expand, (state, input) => {
    const days = spanDays(input.from, input.to);
    if (days < 0 || days > MAX_EXPAND_DAYS)
      throw new Failed({
        code: "INPUT_INVALID",
        message: `from is not after to, and they are at most ${MAX_EXPAND_DAYS} days apart`,
        field: "/to",
      });
    return {
      data: {
        items: occurrencesBetween(state.series, state.overrides, input.from, input.to).map(
          occurrenceView,
        ),
      },
    };
  }),

  "list-orders.list": implement(orderOps.list, (state, input) => {
    const fieldsOf = (each: { readonly list: string }) => {
      const ref = listRefOf(each.list);
      return { id: each.list, list: each.list, ...(ref?.kind === "day" ? { on: ref.day } : {}) };
    };
    return { data: listOf(state.orders, fieldsOf, parsed(orderRegistry, input)) };
  }),
  "list-orders.reorder": implement(orderOps.reorder, (state, input) => ({
    data: { list: input.list, order: input.order },
    scopes: run(
      state,
      { kind: "reorder-list", list: input.list, order: input.order, today: input.today },
      input.list,
    ).scopes,
  })),

  "occurrences.complete": implement(occurrenceOps.complete, (state, input) =>
    occurrenceAnswer(
      run(
        state,
        {
          kind: "occurrence-complete",
          seriesId: input.seriesId,
          date: input.date,
          today: input.today,
        },
        input.seriesId,
      ),
      input,
    ),
  ),
  "occurrences.reopen": implement(occurrenceOps.reopen, (state, input) =>
    occurrenceAnswer(
      run(
        state,
        { kind: "occurrence-reopen", seriesId: input.seriesId, date: input.date },
        input.seriesId,
      ),
      input,
    ),
  ),
  "occurrences.exclude": implement(occurrenceOps.exclude, (state, input) => ({
    data: { seriesId: input.seriesId, date: input.date },
    scopes: run(
      state,
      { kind: "occurrence-exclude", seriesId: input.seriesId, date: input.date },
      input.seriesId,
    ).scopes,
  })),
  "occurrences.record-time": implement(occurrenceOps["record-time"], (state, input) =>
    occurrenceAnswer(
      run(
        state,
        {
          kind: "occurrence-record-time",
          seriesId: input.seriesId,
          date: input.date,
          start: input.start,
          end: input.end,
        },
        input.seriesId,
      ),
      input,
    ),
  ),
  "occurrences.move": implement(occurrenceOps.move, (state, input) =>
    occurrenceAnswer(
      run(
        state,
        {
          kind: "occurrence-move",
          seriesId: input.seriesId,
          date: input.date,
          newId: input.newId,
          to: input.to,
          today: input.today,
        },
        input.seriesId,
      ),
      input,
    ),
  ),
  "occurrences.revert-move": implement(occurrenceOps["revert-move"], (state, input) =>
    occurrenceAnswer(
      run(
        state,
        {
          kind: "occurrence-revert-move",
          seriesId: input.seriesId,
          date: input.date,
          correction: input.correction === true,
        },
        input.seriesId,
      ),
      input,
    ),
  ),

  "invites.list": implement(inviteOps.list, (state, input) => {
    operator(state);
    return {
      data: listOf(
        state.invites,
        (invite) => ({ id: invite.id, email: invite.email }),
        parsed(inviteRegistry, input),
      ),
    };
  }),
  "invites.create": implement(inviteOps.create, (state, input) => {
    operator(state);
    if (state.invites.some((each) => each.id === input.id || each.email === input.email))
      throw new Failed(
        failureParts(new InviteConflict({ message: "the email is already invited" })),
      );
    state.invites.push({ id: input.id, email: input.email });
    return { data: { id: input.id, email: input.email }, scopes: [] };
  }),
  "invites.delete": implement(inviteOps.delete, (state, input) => {
    operator(state);
    if (!state.invites.some((each) => each.id === input.id))
      throw new Failed(failureParts(new InviteNotFound({ message: `no invite ${input.id}` })));
    state.invites = state.invites.filter((each) => each.id !== input.id);
    return { data: { id: input.id }, scopes: [] };
  }),
};
