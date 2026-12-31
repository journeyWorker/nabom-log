import {
  encodeCursor,
  type PlanItem,
  type PlanSeries,
  parseQuery,
  type Scalar,
  ScheduleSpec,
} from "@nabom/contract";
import { type Command, decide, faceOf, occurrencesBetween, spanDays } from "@nabom/domain";
import { InputInvalid, type Plugin } from "@nabom/kernel";
import { Duration, Effect, Layer } from "effect";
import { AckSink } from "../ports/ack.ts";
import { keyOf, viaOf } from "../ports/key.ts";
import { Schedule } from "../ports/schedule.ts";
import { ScheduleStore, type Written } from "../ports/schedule-store.ts";
import { DayStarts } from "../ports/day-starts.ts";
import { checkToday } from "../today.ts";
import { loadFor } from "./load.ts";
import { failureOf } from "./refusals.ts";
import { itemView, occurrenceView, overrideOf, seriesView } from "./views.ts";

const itemRegistry = ScheduleSpec.collections["plan-items"].query;
const seriesRegistry = ScheduleSpec.collections["plan-series"].query;
const orderRegistry = ScheduleSpec.collections["list-orders"].query;

/** The most days one expansion covers: a month and its edges, with room; not a way to ask for the calendar's whole history. */
const MAX_EXPAND = Duration.days(400);

/** The `schedule` plugin: plan items and their chains, someday, monthly repeats and their occurrences. */
export const schedule = (): Plugin<"schedule", Schedule, ScheduleStore | DayStarts> => ({
  id: "schedule",
  ports: [{ spec: ScheduleSpec, tag: Schedule }],
  layer: Layer.effect(
    Schedule,
    Effect.gen(function* () {
      const store = yield* ScheduleStore;
      const days = yield* DayStarts;

      /** One command: the rule decides on the rows it loaded, the store writes it once, the acknowledgement is recorded. */
      const run = Effect.fn("Schedule.run")(function* (
        call: Parameters<typeof keyOf>[0],
        method: string,
        input: unknown,
        subject: string,
        command: Command,
      ) {
        const sink = yield* AckSink;
        const key = yield* keyOf(call);
        const written: Written = yield* store
          .write(viaOf(call, { owner: call.principal.id, method, key, input }), (reader) =>
            Effect.gen(function* () {
              // checked where the command is run, after the store has looked for its key: a command already taken is
              // answered as it was, however late it is sent again (docs/design: the offline outbox)
              if ("today" in command) yield* checkToday(days, call.principal.id, command.today);
              yield* loadFor(reader, command);
              return decide(reader.snapshot(), command);
            }),
          )
          .pipe(
            Effect.catchTag("ScheduleRefused", (refused) =>
              Effect.fail(failureOf(refused.reason, subject)),
            ),
          );
        sink.record({ head: written.head, scopes: written.scopes });
        return written;
      });

      const itemOf = (written: Written, id: string): Effect.Effect<PlanItem> => {
        const state = written.items.find((each) => each.id === id);
        return state === undefined
          ? Effect.die(new Error(`the write left no plan item ${id} to answer with`))
          : Effect.succeed(itemView(state));
      };

      const seriesOf = (written: Written, id: string): Effect.Effect<PlanSeries> => {
        const state = written.series.find((each) => each.id === id);
        return state === undefined
          ? Effect.die(new Error(`the write left no repeat ${id} to answer with`))
          : Effect.succeed(seriesView(state));
      };

      const occurrenceOf = (written: Written, seriesId: string, date: string) => {
        const series = written.series.find((each) => each.id === seriesId);
        if (series === undefined)
          return Effect.die(new Error(`the write left no repeat ${seriesId} to answer with`));
        const override = overrideOf(written.overrides, seriesId, date);
        return Effect.succeed(
          occurrenceView({
            series,
            originalDate: date,
            override,
            face: faceOf(series, date, override),
          }),
        );
      };

      return Schedule.of({
        "plan-items.list": Effect.fn("Schedule.list")(function* (call, input) {
          const parsed = yield* Effect.fromResult(
            parseQuery(itemRegistry, {
              ...input,
              sort: input.sort ?? [{ field: "on", dir: "asc" }],
            }),
          );
          const rows = yield* store.list(call.principal.id, parsed, parsed.limit + 1);
          const items = rows.slice(0, parsed.limit);
          const last = items.at(-1);
          if (rows.length <= parsed.limit || last === undefined)
            return { items: items.map(itemView) };
          const values: ReadonlyArray<Scalar> = [
            ...parsed.sort.map(() => (last.placement.kind === "date" ? last.placement.on : "")),
            last.id,
          ];
          return { items: items.map(itemView), nextCursor: encodeCursor(parsed.digest, values) };
        }),
        "plan-items.create": Effect.fn("Schedule.create")(function* (call, input) {
          const written = yield* run(call, "plan-items.create", input, input.id, {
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
          });
          return yield* itemOf(written, input.id);
        }),
        "plan-items.update": Effect.fn("Schedule.update")(function* (call, input) {
          const written = yield* run(call, "plan-items.update", input, input.id, {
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
          });
          return yield* itemOf(written, input.id);
        }),
        "plan-items.delete": Effect.fn("Schedule.delete")(function* (call, input) {
          yield* run(call, "plan-items.delete", input, input.id, { kind: "discard", id: input.id });
          return { id: input.id };
        }),
        "plan-items.complete": Effect.fn("Schedule.complete")(function* (call, input) {
          const written = yield* run(call, "plan-items.complete", input, input.id, {
            kind: "complete",
            id: input.id,
            today: input.today,
          });
          return yield* itemOf(written, input.id);
        }),
        "plan-items.reopen": Effect.fn("Schedule.reopen")(function* (call, input) {
          const written = yield* run(call, "plan-items.reopen", input, input.id, {
            kind: "reopen",
            id: input.id,
          });
          return yield* itemOf(written, input.id);
        }),
        "plan-items.move": Effect.fn("Schedule.move")(function* (call, input) {
          const written = yield* run(call, "plan-items.move", input, input.id, {
            kind: "move",
            id: input.id,
            newId: input.newId,
            to: input.to,
            ...(input.when === undefined ? {} : { when: input.when }),
            today: input.today,
          });
          return yield* itemOf(written, input.newId);
        }),
        "plan-items.revert-move": Effect.fn("Schedule.revertMove")(function* (call, input) {
          yield* run(call, "plan-items.revert-move", input, input.id, {
            kind: "revert-move",
            id: input.id,
            correction: input.correction === true,
          });
          return { id: input.id };
        }),
        "plan-items.record-time": Effect.fn("Schedule.recordTime")(function* (call, input) {
          const written = yield* run(call, "plan-items.record-time", input, input.id, {
            kind: "record-time",
            id: input.id,
            start: input.start,
            end: input.end,
          });
          return yield* itemOf(written, input.id);
        }),
        "plan-items.attach": Effect.fn("Schedule.attach")(function* (call, input) {
          const written = yield* run(call, "plan-items.attach", input, input.id, {
            kind: "attach",
            id: input.id,
            parent: input.parent,
          });
          return yield* itemOf(written, input.id);
        }),
        "plan-items.detach": Effect.fn("Schedule.detach")(function* (call, input) {
          const written = yield* run(call, "plan-items.detach", input, input.id, {
            kind: "detach",
            id: input.id,
          });
          return yield* itemOf(written, input.id);
        }),
        "plan-series.list": Effect.fn("Schedule.listSeries")(function* (call, input) {
          const parsed = yield* Effect.fromResult(parseQuery(seriesRegistry, input));
          const rows = yield* store.listSeries(call.principal.id, parsed, parsed.limit + 1);
          const items = rows.slice(0, parsed.limit);
          const last = items.at(-1);
          if (rows.length <= parsed.limit || last === undefined)
            return { items: items.map(seriesView) };
          const values: ReadonlyArray<Scalar> = [...parsed.sort.map(() => last.start), last.id];
          return { items: items.map(seriesView), nextCursor: encodeCursor(parsed.digest, values) };
        }),
        "plan-series.create": Effect.fn("Schedule.createSeries")(function* (call, input) {
          const written = yield* run(call, "plan-series.create", input, input.id, {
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
          });
          return yield* seriesOf(written, input.id);
        }),
        "plan-series.update": Effect.fn("Schedule.updateSeries")(function* (call, input) {
          const written = yield* run(call, "plan-series.update", input, input.id, {
            kind: "revise-series",
            id: input.id,
            scope: input.scope,
            ...(input.from === undefined ? {} : { from: input.from }),
            ...(input.title === undefined ? {} : { title: input.title }),
            ...(input.category === undefined ? {} : { category: input.category }),
            ...(input.rrule === undefined ? {} : { rrule: input.rrule }),
            ...(input.when === undefined ? {} : { when: input.when }),
            ...(input.memo === undefined ? {} : { memo: input.memo }),
            ...(input.place === undefined ? {} : { place: input.place }),
            ...(input.outdoor === undefined ? {} : { outdoor: input.outdoor }),
          });
          return yield* seriesOf(written, input.id);
        }),
        "plan-items.repeat": Effect.fn("Schedule.repeat")(function* (call, input) {
          const written = yield* run(call, "plan-items.repeat", input, input.id, {
            kind: "repeat-item",
            id: input.id,
            seriesId: input.seriesId,
            rrule: input.rrule,
          });
          return yield* seriesOf(written, input.seriesId);
        }),
        "occurrences.update": Effect.fn("Schedule.updateOccurrence")(function* (call, input) {
          const written = yield* run(call, "occurrences.update", input, input.seriesId, {
            kind: "occurrence-revise",
            seriesId: input.seriesId,
            date: input.date,
            ...(input.title === undefined ? {} : { title: input.title }),
            ...(input.category === undefined ? {} : { category: input.category }),
            ...(input.when === undefined ? {} : { when: input.when }),
            ...(input.memo === undefined ? {} : { memo: input.memo }),
            ...(input.place === undefined ? {} : { place: input.place }),
            ...(input.outdoor === undefined ? {} : { outdoor: input.outdoor }),
          });
          return yield* occurrenceOf(written, input.seriesId, input.date);
        }),
        "plan-series.delete": Effect.fn("Schedule.endSeries")(function* (call, input) {
          const written = yield* run(call, "plan-series.delete", input, input.id, {
            kind: "end-series",
            id: input.id,
            today: input.today,
            ...(input.scope === undefined ? {} : { scope: input.scope }),
            ...(input.from === undefined ? {} : { from: input.from }),
          });
          return yield* seriesOf(written, input.id);
        }),
        "plan-series.expand": Effect.fn("Schedule.expand")(function* (call, input) {
          const days = spanDays(input.from, input.to);
          const most = Duration.toDays(MAX_EXPAND);
          if (days < 0 || days > most)
            return yield* new InputInvalid({
              message: `from is not after to, and they are at most ${most} days apart`,
              field: "/to",
            });
          const { series, overrides } = yield* store.repeatsBetween(
            call.principal.id,
            input.from,
            input.to,
          );
          return {
            items: occurrencesBetween(series, overrides, input.from, input.to).map(occurrenceView),
          };
        }),
        "occurrences.complete": Effect.fn("Schedule.completeOccurrence")(function* (call, input) {
          const written = yield* run(call, "occurrences.complete", input, input.seriesId, {
            kind: "occurrence-complete",
            seriesId: input.seriesId,
            date: input.date,
            today: input.today,
          });
          return yield* occurrenceOf(written, input.seriesId, input.date);
        }),
        "occurrences.reopen": Effect.fn("Schedule.reopenOccurrence")(function* (call, input) {
          const written = yield* run(call, "occurrences.reopen", input, input.seriesId, {
            kind: "occurrence-reopen",
            seriesId: input.seriesId,
            date: input.date,
          });
          return yield* occurrenceOf(written, input.seriesId, input.date);
        }),
        "occurrences.exclude": Effect.fn("Schedule.excludeOccurrence")(function* (call, input) {
          yield* run(call, "occurrences.exclude", input, input.seriesId, {
            kind: "occurrence-exclude",
            seriesId: input.seriesId,
            date: input.date,
          });
          return { seriesId: input.seriesId, date: input.date };
        }),
        "occurrences.record-time": Effect.fn("Schedule.recordOccurrenceTime")(
          function* (call, input) {
            const written = yield* run(call, "occurrences.record-time", input, input.seriesId, {
              kind: "occurrence-record-time",
              seriesId: input.seriesId,
              date: input.date,
              start: input.start,
              end: input.end,
            });
            return yield* occurrenceOf(written, input.seriesId, input.date);
          },
        ),
        "occurrences.move": Effect.fn("Schedule.moveOccurrence")(function* (call, input) {
          const written = yield* run(call, "occurrences.move", input, input.seriesId, {
            kind: "occurrence-move",
            seriesId: input.seriesId,
            date: input.date,
            newId: input.newId,
            to: input.to,
            today: input.today,
          });
          return yield* occurrenceOf(written, input.seriesId, input.date);
        }),
        "occurrences.revert-move": Effect.fn("Schedule.revertOccurrenceMove")(
          function* (call, input) {
            const written = yield* run(call, "occurrences.revert-move", input, input.seriesId, {
              kind: "occurrence-revert-move",
              seriesId: input.seriesId,
              date: input.date,
              correction: input.correction === true,
            });
            return yield* occurrenceOf(written, input.seriesId, input.date);
          },
        ),
        "list-orders.list": Effect.fn("Schedule.listOrders")(function* (call, input) {
          const parsed = yield* Effect.fromResult(parseQuery(orderRegistry, input));
          const rows = yield* store.listOrders(call.principal.id, parsed, parsed.limit + 1);
          const items = rows.slice(0, parsed.limit);
          const last = items.at(-1);
          if (rows.length <= parsed.limit || last === undefined) return { items };
          const values: ReadonlyArray<Scalar> = [...parsed.sort.map(() => last.list), last.list];
          return { items, nextCursor: encodeCursor(parsed.digest, values) };
        }),
        "list-orders.reorder": Effect.fn("Schedule.reorderList")(function* (call, input) {
          yield* run(call, "list-orders.reorder", input, input.list, {
            kind: "reorder-list",
            list: input.list,
            order: input.order,
            today: input.today,
          });
          return { list: input.list, order: input.order };
        }),
      });
    }),
  ),
});
