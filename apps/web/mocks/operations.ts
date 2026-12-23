/**
 * What each operation of the contract does on the mock server, by name. The handlers (`handlers.ts`) take the route,
 * the input's decoding and the answer's encoding from the contract; this table is the plugins' part: the schedule's
 * commands (`schedule.ts`), the invites, and who is asking; the other plugins' tables are in their own folders.
 */
import {
  type CompleteOccurrence,
  type CompletePlanItem,
  type EndPlanSeries,
  type ExpandInput,
  type NewInvite,
  type AttachPlanItem,
  type NewPlanItem,
  type NewPlanSeries,
  type PlanItemChange,
  type PlanItemRef,
  type RepeatPlanItem,
  type QueryRequest,
  type RecordOccurrenceTime,
  type RecordTime,
  type RevertMove,
  type RevertOccurrenceMove,
  type InviteRef,
  type MoveOccurrence,
  type MovePlanItem,
  type OccurrenceRef,
  type ReorderList,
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
import { tokenImplementations } from "./account/index.ts";
import { dataImplementations } from "./data/index.ts";
import { feedbackImplementations } from "./feedback/index.ts";
import { holidayImplementations } from "./holiday/index.ts";
import { weatherImplementations } from "./weather/index.ts";
import { insightImplementations } from "./insight/index.ts";
import { listOf } from "./query.ts";
import { recordImplementations } from "./record/index.ts";
import { routineImplementations } from "./routine/index.ts";
import { Failed, itemView, occurrenceView, run, seriesView, type Written } from "./schedule.ts";
import type { Implementation, Outcome } from "./outcome.ts";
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

const impl =
  <Input>(fn: (state: MockState, input: Input) => Outcome): Implementation =>
  (state, input) =>
    fn(state, input);

const operator = (state: MockState): void => {
  if (state.session !== "operator")
    throw new Failed({ code: "ACCESS_DENIED", message: "only an operator may do this" });
};

export const implementations: Readonly<Record<string, Implementation>> = {
  ...tokenImplementations,
  ...dataImplementations,
  ...routineImplementations,
  ...holidayImplementations,
  ...weatherImplementations,
  ...recordImplementations,
  ...insightImplementations,
  ...feedbackImplementations,
  whoami: impl((state) => ({
    data: { id: "usr_seed001", name: "사용자 A", operator: state.session === "operator" },
  })),

  "plan-items.list": impl((state, input: QueryRequest) => {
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
  "plan-items.create": impl((state, input: NewPlanItem) =>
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
  "plan-items.record-time": impl((state, input: RecordTime) =>
    itemAnswer(
      run(
        state,
        { kind: "record-time", id: input.id, start: input.start, end: input.end },
        input.id,
      ),
      input.id,
    ),
  ),
  "plan-items.attach": impl((state, input: AttachPlanItem) =>
    itemAnswer(
      run(state, { kind: "attach", id: input.id, parent: input.parent }, input.id),
      input.id,
    ),
  ),
  "plan-items.detach": impl((state, input: PlanItemRef) =>
    itemAnswer(run(state, { kind: "detach", id: input.id }, input.id), input.id),
  ),
  "plan-items.update": impl((state, input: PlanItemChange) =>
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
  "plan-items.delete": impl((state, input: PlanItemRef) => ({
    data: { id: input.id },
    scopes: run(state, { kind: "discard", id: input.id }, input.id).scopes,
  })),
  "plan-items.complete": impl((state, input: CompletePlanItem) => {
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
  "plan-items.reopen": impl((state, input: PlanItemRef) =>
    itemAnswer(run(state, { kind: "reopen", id: input.id }, input.id), input.id),
  ),
  "plan-items.move": impl((state, input: MovePlanItem) =>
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
  "plan-items.revert-move": impl((state, input: RevertMove) => ({
    data: { id: input.id },
    scopes: run(
      state,
      { kind: "revert-move", id: input.id, correction: input.correction === true },
      input.id,
    ).scopes,
  })),

  "plan-items.repeat": impl((state, input: RepeatPlanItem) =>
    seriesAnswer(
      run(
        state,
        { kind: "repeat-item", id: input.id, seriesId: input.seriesId, rrule: input.rrule },
        input.id,
      ),
      input.seriesId,
    ),
  ),

  "plan-series.list": impl((state, input: QueryRequest) => {
    const page = listOf(
      state.series,
      (series) => ({ id: series.id, start: series.start }),
      parsed(seriesRegistry, input),
    );
    return { data: { ...page, items: page.items.map(seriesView) } };
  }),
  "plan-series.create": impl((state, input: NewPlanSeries) =>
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
  "plan-series.delete": impl((state, input: EndPlanSeries) =>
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
  "plan-series.expand": impl((state, input: ExpandInput) => {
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

  "list-orders.list": impl((state, input: QueryRequest) => {
    const fieldsOf = (each: { readonly list: string }) => {
      const ref = listRefOf(each.list);
      return { id: each.list, list: each.list, ...(ref?.kind === "day" ? { on: ref.day } : {}) };
    };
    return { data: listOf(state.orders, fieldsOf, parsed(orderRegistry, input)) };
  }),
  "list-orders.reorder": impl((state, input: ReorderList) => ({
    data: { list: input.list, order: input.order },
    scopes: run(
      state,
      { kind: "reorder-list", list: input.list, order: input.order, today: input.today },
      input.list,
    ).scopes,
  })),

  "occurrences.complete": impl((state, input: CompleteOccurrence) =>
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
  "occurrences.reopen": impl((state, input: OccurrenceRef) =>
    occurrenceAnswer(
      run(
        state,
        { kind: "occurrence-reopen", seriesId: input.seriesId, date: input.date },
        input.seriesId,
      ),
      input,
    ),
  ),
  "occurrences.exclude": impl((state, input: OccurrenceRef) => ({
    data: { seriesId: input.seriesId, date: input.date },
    scopes: run(
      state,
      { kind: "occurrence-exclude", seriesId: input.seriesId, date: input.date },
      input.seriesId,
    ).scopes,
  })),
  "occurrences.record-time": impl((state, input: RecordOccurrenceTime) =>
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
  "occurrences.move": impl((state, input: MoveOccurrence) =>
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
  "occurrences.revert-move": impl((state, input: RevertOccurrenceMove) =>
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

  "invites.list": impl((state, input: QueryRequest) => {
    operator(state);
    return {
      data: listOf(
        state.invites,
        (invite) => ({ id: invite.id, email: invite.email }),
        parsed(inviteRegistry, input),
      ),
    };
  }),
  "invites.create": impl((state, input: NewInvite) => {
    operator(state);
    if (state.invites.some((each) => each.id === input.id || each.email === input.email))
      throw new Failed(
        failureParts(new InviteConflict({ message: "the email is already invited" })),
      );
    state.invites.push({ id: input.id, email: input.email });
    return { data: { id: input.id, email: input.email }, scopes: [] };
  }),
  "invites.delete": impl((state, input: InviteRef) => {
    operator(state);
    if (!state.invites.some((each) => each.id === input.id))
      throw new Failed(failureParts(new InviteNotFound({ message: `no invite ${input.id}` })));
    state.invites = state.invites.filter((each) => each.id !== input.id);
    return { data: { id: input.id }, scopes: [] };
  }),
};
