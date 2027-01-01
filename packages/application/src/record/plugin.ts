import { encodeCursor, parseQuery, type Scalar, RecordSpec } from "@nabom/contract";
import {
  Day,
  decideRecord,
  type EmotionState,
  PHOTO_ORDER_AHEAD,
  type RecordCommand,
  summaryOfDay,
} from "@nabom/domain";
import { InputInvalid, type Plugin } from "@nabom/kernel";
import { Clock, Duration, Effect, Layer, Result, Schema } from "effect";
import { AckSink } from "../ports/ack.ts";
import { keyOf, viaOf } from "../ports/key.ts";
import { Record } from "../ports/record.ts";
import { RecordStore, type RecordWritten } from "../ports/record-store.ts";
import { DayStarts } from "../ports/day-starts.ts";
import { checkToday } from "../today.ts";
import { loadRecordFor } from "./load.ts";
import { dayFailureOf, emotionFailureOf, photoFailureOf } from "./refusals.ts";

const decodeDay = Schema.decodeUnknownResult(Day);
const dayRegistry = RecordSpec.collections.days.query;
const emotionRegistry = RecordSpec.collections.emotions.query;
const photoRegistry = RecordSpec.collections.photos.query;

/** The emotions after a position of the order: `after` is the order and the id of the last one the page before showed. */
const emotionsAfter = (
  rows: ReadonlyArray<EmotionState>,
  after: ReadonlyArray<Scalar> | undefined,
  descending: boolean,
) => {
  const sorted = rows.toSorted((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
  const ordered = descending ? sorted.toReversed() : sorted;
  if (after === undefined) return ordered;
  const [order, id] = after;
  const later = (row: EmotionState): boolean => {
    if (typeof order !== "number" || typeof id !== "string") return true;
    const ahead = descending ? row.order < order : row.order > order;
    const same = row.order === order && (descending ? row.id < id : row.id > id);
    return ahead || same;
  };
  return ordered.filter(later);
};

/** The `record` plugin: what a day holds, the emotion list, and the photos on days. */
export const record = (): Plugin<"record", Record, RecordStore | DayStarts> => ({
  id: "record",
  ports: [{ spec: RecordSpec, tag: Record }],
  layer: Layer.effect(
    Record,
    Effect.gen(function* () {
      const store = yield* RecordStore;
      const days = yield* DayStarts;

      /** One command: the rule decides on the rows it loaded, the store writes it once, the acknowledgement is recorded. */
      const run = Effect.fn("Record.run")(function* (
        call: Parameters<typeof keyOf>[0],
        method: string,
        input: unknown,
        command: RecordCommand,
      ) {
        const sink = yield* AckSink;
        const key = yield* keyOf(call);
        const written: RecordWritten = yield* store.write(
          viaOf(call, { owner: call.principal.id, method, key, input }),
          (reader) =>
            Effect.gen(function* () {
              // see `schedule/plugin.ts`: after the store has looked for the key
              yield* checkToday(days, call.principal.id, command.today);
              yield* loadRecordFor(reader, command);
              return decideRecord(reader.snapshot(), command);
            }),
        );
        sink.record({ head: written.head, scopes: written.scopes });
        return written;
      });

      const dayOf = (written: RecordWritten, day: string) =>
        written.days.find((each) => each.day === day) ?? { day };
      const emotionOf = (written: RecordWritten, id: string) => {
        const found = written.emotions.find((each) => each.id === id);
        return found === undefined
          ? Effect.die(new Error(`the write left no emotion ${id} to answer with`))
          : Effect.succeed(found);
      };

      const page = <Row>(
        rows: ReadonlyArray<Row>,
        limit: number,
        digest: string,
        cursorOf: (last: Row) => ReadonlyArray<Scalar>,
      ) => {
        const items = rows.slice(0, limit);
        const last = items.at(-1);
        if (rows.length <= limit || last === undefined) return { items };
        return { items, nextCursor: encodeCursor(digest, cursorOf(last)) };
      };

      return Record.of({
        "days.list": Effect.fn("Record.listDays")(function* (call, input) {
          const parsed = yield* Effect.fromResult(
            parseQuery(dayRegistry, {
              ...input,
              sort: input.sort ?? [{ field: "day", dir: "asc" }],
            }),
          );
          const rows = yield* store.listDays(call.principal.id, parsed, parsed.limit + 1);
          const summaries = rows.map(summaryOfDay);
          return page(summaries, parsed.limit, parsed.digest, (last) => [
            ...parsed.sort.map(() => last.day),
            last.day,
          ]);
        }),
        "days.get": Effect.fn("Record.getDay")(function* (call, input) {
          const day = yield* Effect.fromResult(
            Result.mapError(
              decodeDay(input.id),
              () => new InputInvalid({ message: "the day is YYYY-MM-DD", field: "/id" }),
            ),
          );
          return (yield* store.findDay(call.principal.id, day)) ?? { day };
        }),
        "days.mood": Effect.fn("Record.mood")(function* (call, input) {
          const written = yield* run(call, "days.mood", input, {
            kind: "set-mood",
            day: input.id,
            emotionId: input.emotionId,
            today: input.today,
          }).pipe(
            Effect.catchTag("RecordRefused", (refused) =>
              Effect.fail(dayFailureOf(refused.reason, input.emotionId)),
            ),
          );
          return dayOf(written, input.id);
        }),
        "days.clear-mood": Effect.fn("Record.clearMood")(function* (call, input) {
          const written = yield* run(call, "days.clear-mood", input, {
            kind: "clear-mood",
            day: input.id,
            today: input.today,
          }).pipe(
            Effect.catchTag("RecordRefused", (refused) =>
              Effect.fail(dayFailureOf(refused.reason, input.id)),
            ),
          );
          return dayOf(written, input.id);
        }),
        "days.line": Effect.fn("Record.line")(function* (call, input) {
          const written = yield* run(call, "days.line", input, {
            kind: "set-line",
            day: input.id,
            text: input.text,
            today: input.today,
          }).pipe(
            Effect.catchTag("RecordRefused", (refused) =>
              Effect.fail(dayFailureOf(refused.reason, input.id)),
            ),
          );
          return dayOf(written, input.id);
        }),
        "days.diary": Effect.fn("Record.diary")(function* (call, input) {
          const written = yield* run(call, "days.diary", input, {
            kind: "save-diary",
            day: input.id,
            text: input.text,
            today: input.today,
          }).pipe(
            Effect.catchTag("RecordRefused", (refused) =>
              Effect.fail(dayFailureOf(refused.reason, input.id)),
            ),
          );
          return dayOf(written, input.id);
        }),
        "days.memo": Effect.fn("Record.memo")(function* (call, input) {
          const written = yield* run(call, "days.memo", input, {
            kind: "save-memo",
            day: input.id,
            text: input.text,
            today: input.today,
          }).pipe(
            Effect.catchTag("RecordRefused", (refused) =>
              Effect.fail(dayFailureOf(refused.reason, input.id)),
            ),
          );
          return dayOf(written, input.id);
        }),
        "emotions.list": Effect.fn("Record.listEmotions")(function* (call, input) {
          const parsed = yield* Effect.fromResult(
            parseQuery(emotionRegistry, {
              ...input,
              sort: input.sort ?? [{ field: "order", dir: "asc" }],
            }),
          );
          const all = yield* store.listEmotions(call.principal.id);
          const rows = emotionsAfter(all, parsed.after, parsed.sort[0]?.direction === "desc");
          return page(rows.slice(0, parsed.limit + 1), parsed.limit, parsed.digest, (last) => [
            ...parsed.sort.map(() => last.order),
            last.id,
          ]);
        }),
        "emotions.create": Effect.fn("Record.createEmotion")(function* (call, input) {
          const written = yield* run(call, "emotions.create", input, {
            kind: "add-emotion",
            id: input.id,
            name: input.name,
            emoji: input.emoji,
            today: input.today,
          }).pipe(
            Effect.catchTag("RecordRefused", (refused) =>
              Effect.fail(emotionFailureOf(refused.reason, input.id)),
            ),
          );
          return yield* emotionOf(written, input.id);
        }),
        "emotions.update": Effect.fn("Record.updateEmotion")(function* (call, input) {
          const written = yield* run(call, "emotions.update", input, {
            kind: "revise-emotion",
            id: input.id,
            ...(input.name === undefined ? {} : { name: input.name }),
            ...(input.emoji === undefined ? {} : { emoji: input.emoji }),
            today: input.today,
          }).pipe(
            Effect.catchTag("RecordRefused", (refused) =>
              Effect.fail(emotionFailureOf(refused.reason, input.id)),
            ),
          );
          return yield* emotionOf(written, input.id);
        }),
        "emotions.hide": Effect.fn("Record.hideEmotion")(function* (call, input) {
          const written = yield* run(call, "emotions.hide", input, {
            kind: "hide-emotion",
            id: input.id,
            today: input.today,
          }).pipe(
            Effect.catchTag("RecordRefused", (refused) =>
              Effect.fail(emotionFailureOf(refused.reason, input.id)),
            ),
          );
          return yield* emotionOf(written, input.id);
        }),
        "emotions.show": Effect.fn("Record.showEmotion")(function* (call, input) {
          const written = yield* run(call, "emotions.show", input, {
            kind: "show-emotion",
            id: input.id,
            today: input.today,
          }).pipe(
            Effect.catchTag("RecordRefused", (refused) =>
              Effect.fail(emotionFailureOf(refused.reason, input.id)),
            ),
          );
          return yield* emotionOf(written, input.id);
        }),
        "emotions.delete": Effect.fn("Record.deleteEmotion")(function* (call, input) {
          const written = yield* run(call, "emotions.delete", input, {
            kind: "delete-emotion",
            id: input.id,
            today: input.today,
          }).pipe(
            Effect.catchTag("RecordRefused", (refused) =>
              Effect.fail(emotionFailureOf(refused.reason, input.id)),
            ),
          );
          return yield* emotionOf(written, input.id);
        }),
        "emotions.reorder": Effect.fn("Record.reorderEmotions")(function* (call, input) {
          const written = yield* run(call, "emotions.reorder", input, {
            kind: "reorder-emotions",
            order: input.order,
            today: input.today,
          }).pipe(
            Effect.catchTag("RecordRefused", (refused) =>
              Effect.fail(emotionFailureOf(refused.reason, "order")),
            ),
          );
          // the order kept: the one sent, with the emotions it left out after them
          return {
            order: written.emotions.toSorted((a, b) => a.order - b.order).map((each) => each.id),
          };
        }),
        "photos.list": Effect.fn("Record.listPhotos")(function* (call, input) {
          const parsed = yield* Effect.fromResult(
            parseQuery(photoRegistry, {
              ...input,
              sort: input.sort ?? [{ field: "day", dir: "asc" }],
            }),
          );
          const rows = yield* store.listPhotos(call.principal.id, parsed, parsed.limit + 1);
          return page(rows, parsed.limit, parsed.digest, (last) => [
            ...parsed.sort.map(() => last.day),
            last.id,
          ]);
        }),
        "photos.attach": Effect.fn("Record.attachPhoto")(function* (call, input) {
          const now = yield* Clock.currentTimeMillis;
          // an order past the reach of the clock is taken as none, never refused: the photo is not lost to it
          const placed =
            input.order !== undefined && input.order <= now + Duration.toMillis(PHOTO_ORDER_AHEAD);
          const written = yield* run(call, "photos.attach", input, {
            kind: "attach-photo",
            id: input.id,
            day: input.day,
            today: input.today,
            ...(placed ? { order: input.order } : {}),
          }).pipe(
            Effect.catchTag("RecordRefused", (refused) =>
              Effect.fail(photoFailureOf(refused.reason, input.id)),
            ),
          );
          const found = written.photos.find((each) => each.id === input.id);
          return found === undefined
            ? yield* Effect.die(new Error(`the write left no photo ${input.id} to answer with`))
            : found;
        }),
        "photos.detach": Effect.fn("Record.detachPhoto")(function* (call, input) {
          yield* run(call, "photos.detach", input, {
            kind: "detach-photo",
            id: input.id,
            today: input.today,
          }).pipe(
            Effect.catchTag("RecordRefused", (refused) =>
              Effect.fail(photoFailureOf(refused.reason, input.id)),
            ),
          );
          return { id: input.id };
        }),
      });
    }),
  ),
});
