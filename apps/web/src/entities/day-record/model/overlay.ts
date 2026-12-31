/**
 * What the screen shows is the server's answer with the writes that have not gone yet applied on top, by the server's
 * own rules in the same order: each waiting write is made a `RecordCommand` and `decideRecord` accepts or refuses it,
 * `evolveRecord` folds what it decided (`@nabom/domain`). A write the rule refuses changes nothing here, as it will
 * change nothing there; one the server refuses leaves the outbox and the view returns to the server's answer.
 */
import {
  byPlace,
  DEFAULT_EMOTION_MAP,
  decideRecord,
  evolveRecord,
  summaryOfDay,
  type DayState,
  type EmotionState,
  type PhotoState,
  type RecordCommand,
  type RecordWorld,
} from "@nabom/domain";
import { Option, Schema } from "effect";
import type { DaySummary } from "~/shared/api/index.ts";
import type { OutboxRow } from "~/shared/outbox/index.ts";

/* a row's input is what the device's store kept: a part its Schema cannot read counts as not written */
const decodeInput = Schema.decodeUnknownOption(Schema.Record(Schema.String, Schema.Unknown));
const decodeOrder = Schema.decodeUnknownOption(Schema.Array(Schema.String));

/** The command a waiting write is, or none when it is not a write of the record. */
export const commandOf = (row: OutboxRow): RecordCommand | undefined => {
  // the rows are the web's own writes: the inputs are the contract's, which `operations-record.ts` types
  const input: Readonly<Record<string, unknown>> = Option.getOrElse(
    decodeInput(row.input),
    () => ({}),
  );
  const text = (key: string): string => String(input[key]);
  const today = text("today");
  switch (row.operation) {
    case "days.mood":
      return { kind: "set-mood", day: text("id"), emotionId: text("emotionId"), today };
    case "days.clear-mood":
      return { kind: "clear-mood", day: text("id"), today };
    case "days.line":
      return { kind: "set-line", day: text("id"), text: text("text"), today };
    case "days.diary":
      return { kind: "save-diary", day: text("id"), text: text("text"), today };
    case "days.memo":
      return { kind: "save-memo", day: text("id"), text: text("text"), today };
    case "emotions.create":
      return {
        kind: "add-emotion",
        id: text("id"),
        name: text("name"),
        emoji: text("emoji"),
        today,
      };
    case "emotions.update":
      return {
        kind: "revise-emotion",
        id: text("id"),
        ...(input["name"] === undefined ? {} : { name: text("name") }),
        ...(input["emoji"] === undefined ? {} : { emoji: text("emoji") }),
        today,
      };
    case "emotions.hide":
      return { kind: "hide-emotion", id: text("id"), today };
    case "emotions.show":
      return { kind: "show-emotion", id: text("id"), today };
    case "emotions.delete":
      return { kind: "delete-emotion", id: text("id"), today };
    case "emotions.reorder": {
      const order = Option.getOrUndefined(decodeOrder(input["order"]));
      return order === undefined ? undefined : { kind: "reorder-emotions", order, today };
    }
    case "photos.attach": {
      const order = input["order"];
      return {
        kind: "attach-photo",
        id: text("id"),
        day: text("day"),
        today,
        // the place the device gave at the pick, so the photo stands where the server will put it
        ...(typeof order === "number" ? { order } : {}),
      };
    }
    case "photos.detach":
      return { kind: "detach-photo", id: text("id"), today };
    default:
      return undefined;
  }
};

/** What the server holds, as the rules' rows. A day the server has nothing left for is no row. */
export interface Held {
  /** Absent while the list is not read: the default emotions stand in. */
  readonly emotions?: ReadonlyArray<EmotionState> | undefined;
  readonly days?: ReadonlyArray<DayState> | undefined;
  readonly photos?: ReadonlyArray<PhotoState> | undefined;
}

/** The writes of the record applied over what the server holds. */
export const applyPending = (held: Held, rows: ReadonlyArray<OutboxRow>): RecordWorld => {
  const photos = new Map((held.photos ?? []).map((photo) => [photo.id, photo]));
  const commands = rows.flatMap((row) => commandOf(row) ?? []);
  // a photo of a write is a photo the person has uploaded: the files go before the write that names them
  const uploads = new Set(photos.keys());
  for (const command of commands)
    if (command.kind === "attach-photo" || command.kind === "detach-photo") uploads.add(command.id);
  let world: RecordWorld = {
    emotions:
      held.emotions === undefined
        ? DEFAULT_EMOTION_MAP
        : new Map(held.emotions.map((emotion) => [emotion.id, emotion])),
    days: new Map((held.days ?? []).map((day) => [day.day, day])),
    photos,
    uploads,
  };
  for (const command of commands) {
    const decision = decideRecord(world, command);
    if (!decision.refused) for (const event of decision.events) world = evolveRecord(world, event);
  }
  return world;
};

/**
 * A summary of a day as the rules' row: the diary is as long as the summary says, so a diary written on the device
 * has its own length and one written elsewhere has the server's. The text itself is not read from a summary.
 */
export const dayOfSummary = (summary: DaySummary): DayState => ({
  day: summary.day,
  ...(summary.mood === undefined ? {} : { mood: summary.mood }),
  ...(summary.line === undefined ? {} : { line: summary.line }),
  ...(summary.diaryLength === undefined ? {} : { diary: " ".repeat(summary.diaryLength) }),
  ...(summary.memoLength === undefined ? {} : { memo: " ".repeat(summary.memoLength) }),
});

/** The days of a month after the writes, in day order, as the calendar reads them. */
export const summariesAfter = (
  held: Held,
  rows: ReadonlyArray<OutboxRow>,
): ReadonlyArray<DaySummary> =>
  [...applyPending(held, rows).days.values()]
    .map(summaryOfDay)
    .toSorted((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));

/** The photos after the writes, by day and then by their place on it. */
export const photosAfter = (
  held: Held,
  rows: ReadonlyArray<OutboxRow>,
): ReadonlyArray<PhotoState> =>
  [...applyPending(held, rows).photos.values()].toSorted(
    (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0) || byPlace(a, b),
  );
