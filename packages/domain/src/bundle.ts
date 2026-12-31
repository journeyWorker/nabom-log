import { TZDate } from "@date-fns/tz";
import { formatISO, getTime, parseISO } from "date-fns";
import { Result, Schema } from "effect";
import { Day } from "./day.ts";
import type { JournalFact } from "./journal-fact.ts";
import { DayState, EmotionState, PhotoState } from "./record/state.ts";
import { RestRow, RoutineState, StickerState } from "./routine/state.ts";
import { ListOrderState } from "./schedule/list-order.ts";
import { OverrideState, PlanItemState, SeriesState } from "./schedule/state.ts";

/** The name and the version of the file an export makes. It is a contract: another version needs code that reads the old one. */
export const BUNDLE_FORMAT = "nabom-log/export/1";

/** The time zone of an account until the profile says another (ADR 0005). */
export const DEFAULT_ZONE = "Asia/Seoul";

/** One row of a person's journal as an export reads it: everything an event is, with its position and its time. */
export interface JournalEntry {
  readonly id: string;
  readonly seq: number;
  readonly module: string;
  readonly type: string;
  readonly subjectKind: string;
  readonly subjectId: string;
  readonly occurredAt: string | undefined;
  readonly recordedAt: number;
  readonly actor: string;
  readonly schemaVersion: number;
  readonly cause: string | undefined;
  readonly payload: string;
}

/**
 * A fact as CloudEvents 1.0 (JSON format) says it, with the four things it has no word for as extensions (ADR 0014
 * decision 3): `nabomseq`, `nabomoccurredat`, `nabomschemaversion`, `nabomcause` and `nabomactor`. Extension names are
 * lowercase letters and digits, as the spec requires.
 */
export const CloudEvent = Schema.Struct({
  specversion: Schema.Literal("1.0"),
  id: Schema.String,
  source: Schema.String,
  type: Schema.String,
  subject: Schema.String,
  time: Schema.String,
  datacontenttype: Schema.Literal("application/json"),
  data: Schema.Unknown,
  nabomseq: Schema.Int,
  nabomoccurredat: Schema.optionalKey(Schema.String),
  nabomschemaversion: Schema.Int,
  nabomcause: Schema.optionalKey(Schema.Literals(["change", "correction"])),
  nabomactor: Schema.String,
});
export type CloudEvent = typeof CloudEvent.Type;

const decodeData = Schema.decodeResult(Schema.fromJsonString(Schema.Unknown));
/** The text of a JSON value, the one way the bundle writes it; a value that JSON cannot hold is a failure. */
export const jsonText = Schema.encodeResult(Schema.fromJsonString(Schema.Unknown));

const isoOf = (epochMs: number): string => formatISO(new TZDate(epochMs, "UTC"));

/** A journal row as a CloudEvent; a row whose payload is not JSON is a failure, never written. */
export const toCloudEvent = (row: JournalEntry): Result.Result<CloudEvent, string> =>
  Result.map(
    Result.mapError(decodeData(row.payload), () => `the payload of ${row.id} is not JSON`),
    (data): CloudEvent => ({
      specversion: "1.0",
      id: row.id,
      source: `/nabom-log/${row.module}`,
      type: row.type,
      subject: `${row.subjectKind}/${row.subjectId}`,
      time: isoOf(row.recordedAt),
      datacontenttype: "application/json",
      data,
      nabomseq: row.seq,
      ...(row.occurredAt === undefined ? {} : { nabomoccurredat: row.occurredAt }),
      nabomschemaversion: row.schemaVersion,
      ...(row.cause === "change" || row.cause === "correction" ? { nabomcause: row.cause } : {}),
      nabomactor: `${row.actor.startsWith("tok_") ? "token" : "member"}/${row.actor}`,
    }),
  );

/** What a CloudEvent says as the journal fact it was: the module from `source`, the subject split at its first `/`. */
export interface RestoredFact {
  readonly id: string;
  readonly module: string;
  readonly fact: JournalFact & { readonly type: `${string}/${string}` };
  readonly schemaVersion: number;
  readonly recordedAt: number;
  readonly actor: string;
}

const SOURCE = /^\/nabom-log\/([a-z]+)$/;

/** Whether an event's type is one of the module's: `<module>/<Name>`. */
const isTypeOf = (type: string, module: string): type is `${string}/${string}` =>
  type.startsWith(`${module}/`);

/**
 * The fact a CloudEvent was, for `owner` to take in: an actor that was the file's owner is `owner` now, the subject is
 * split at the first `/`, the payload is the data as JSON text. `source` and `type` must agree on the module.
 */
export const factOfCloudEvent = (
  event: CloudEvent,
  bundleOwner: string,
  owner: string,
): Result.Result<RestoredFact, string> => {
  const module = SOURCE.exec(event.source)?.[1];
  const { type } = event;
  if (module === undefined || !isTypeOf(type, module))
    return Result.fail(`the source and the type of ${event.id} do not agree`);
  const slash = event.subject.indexOf("/");
  if (slash <= 0) return Result.fail(`the subject of ${event.id} is <kind>/<id>`);
  const recordedAt = getTime(parseISO(event.time));
  if (Number.isNaN(recordedAt)) return Result.fail(`the time of ${event.id} is not a time`);
  const actorId = event.nabomactor.replace(/^(member|token)\//, "");
  return Result.map(
    Result.mapError(jsonText(event.data), () => `the data of ${event.id} is not JSON`),
    (payload) => ({
      id: event.id,
      module,
      schemaVersion: event.nabomschemaversion,
      recordedAt,
      actor: actorId === bundleOwner ? owner : actorId,
      fact: {
        type,
        subjectKind: event.subject.slice(0, slash),
        subjectId: event.subject.slice(slash + 1),
        occurredAt: event.nabomoccurredat,
        cause: event.nabomcause,
        payload,
      },
    }),
  );
};

/** What the file says of itself and its events; the rest of an export (its snapshot, its photos) is for people and other tools. */
export const ImportedBundle = Schema.Struct({
  format: Schema.Literal(BUNDLE_FORMAT),
  exportedAt: Schema.String,
  zone: Schema.String,
  owner: Schema.String,
  events: Schema.Array(CloudEvent),
});
export type ImportedBundle = typeof ImportedBundle.Type;

/** The state an export holds beside the events: the rows of the plugins as they are now. Reading it alone gives the screens. */
export const ExportSnapshot = Schema.Struct({
  schedule: Schema.Struct({
    items: Schema.Array(PlanItemState),
    series: Schema.Array(SeriesState),
    overrides: Schema.Array(OverrideState),
    /** The orders a person gave the lists (D100), by the list's name. */
    orders: Schema.Array(ListOrderState),
  }),
  routine: Schema.Struct({
    routines: Schema.Array(RoutineState),
    rests: Schema.Array(RestRow),
    stickers: Schema.Array(StickerState),
  }),
  record: Schema.Struct({
    emotions: Schema.Array(EmotionState),
    days: Schema.Array(DayState),
    photos: Schema.Array(PhotoState),
  }),
});
export type ExportSnapshot = typeof ExportSnapshot.Type;

/** A photo of the list in a bundle: its number, its day, its hash and the name of its file in the pack the device makes. */
export const BundlePhoto = Schema.Struct({
  id: Schema.String,
  date: Day,
  sha256: Schema.String,
  file: Schema.String,
});
export type BundlePhoto = typeof BundlePhoto.Type;

/** The text before the first event of a bundle: the object is opened and `events` is opened. */
export const bundleHead = (input: {
  readonly exportedAt: number;
  readonly zone: string;
  readonly owner: string;
}) =>
  Result.map(
    jsonText({
      format: BUNDLE_FORMAT,
      exportedAt: isoOf(input.exportedAt),
      zone: input.zone,
      owner: input.owner,
      events: [],
    }),
    // the object and its `events` stay open: the events follow
    (text) => text.slice(0, -"]}".length),
  );

/** The text after the last event: `events` is closed, then the snapshot and the photos, and the object is closed. */
export const bundleTail = (snapshot: ExportSnapshot, photos: ReadonlyArray<BundlePhoto>) =>
  Result.map(jsonText({ snapshot, photos }), (text) => `],${text.slice("{".length)}`);

export const isoOfEpoch = isoOf;
