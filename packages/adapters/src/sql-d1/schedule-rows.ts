import {
  Category,
  Day,
  listOf,
  ListOrderState,
  Outcome,
  type OverrideState,
  Place,
  PlaceChange,
  RegionCode,
  parentKey,
  parentOfKey,
  type Placement,
  type KeptWhen,
  Memo,
  type DayTime,
  type Timed,
  type PlanItemState,
  Rrule,
  SeriesSegment,
  type SeriesState,
  Time,
  Title,
} from "@nabom/domain";
import { Effect, Result, Schema } from "effect";
import type { listOrders, occurrenceOverrides, planItems, planSeries } from "./schema/schedule.ts";

export type ItemRow = typeof planItems.$inferInsert;
export type SeriesRow = typeof planSeries.$inferInsert;
export type OverrideRow = typeof occurrenceOverrides.$inferInsert;

const Kind = Schema.NullOr(Schema.Literals(["date", "someday"]));
const MaybeDay = Schema.NullOr(Day);

const ItemColumns = Schema.Struct({
  id: Schema.String,
  title: Title,
  category: Category,
  on: MaybeDay,
  whenKind: Schema.NullOr(Schema.Literals(["timed", "span"])),
  startTime: Schema.NullOr(Time),
  endTime: Schema.NullOr(Time),
  endOn: MaybeDay,
  memo: Schema.NullOr(Memo),
  outcome: Outcome,
  doneOn: MaybeDay,
  somedayDoneOn: MaybeDay,
  actualStart: Schema.NullOr(Time),
  actualEnd: Schema.NullOr(Time),
  bonus: Schema.Int,
  movedToKind: Kind,
  movedToOn: MaybeDay,
  movedFromId: Schema.NullOr(Schema.String),
  movedFromOn: MaybeDay,
  chainRoot: Schema.String,
  chainRootOn: MaybeDay,
  parentRoot: Schema.NullOr(Schema.String),
  placeText: Schema.NullOr(Place.fields.text),
  placeRegion: Schema.NullOr(RegionCode),
  outdoor: Schema.Int,
});
/** The stretches of a repeat that were changed from a day on, kept as JSON in one column. */
const LaterJson = Schema.fromJsonString(Schema.Array(SeriesSegment));
const encodeLater = Schema.encodeSync(LaterJson);

const SeriesColumns = Schema.Struct({
  id: Schema.String,
  title: Title,
  category: Category,
  rrule: Rrule,
  start: Day,
  until: MaybeDay,
  whenKind: Schema.NullOr(Schema.Literal("timed")),
  startTime: Schema.NullOr(Time),
  endTime: Schema.NullOr(Time),
  memo: Schema.NullOr(Memo),
  later: Schema.NullOr(LaterJson),
  placeText: Schema.NullOr(Place.fields.text),
  placeRegion: Schema.NullOr(RegionCode),
  outdoor: Schema.Int,
});
const OverrideColumns = Schema.Struct({
  seriesId: Schema.String,
  originalDate: Day,
  outcome: Schema.NullOr(Outcome),
  doneOn: MaybeDay,
  actualStart: Schema.NullOr(Time),
  actualEnd: Schema.NullOr(Time),
  excluded: Schema.Int,
  movedToKind: Kind,
  movedToOn: MaybeDay,
  movedItemId: Schema.NullOr(Schema.String),
  title: Schema.NullOr(Title),
  category: Schema.NullOr(Category),
  whenKind: Schema.NullOr(Schema.Literals(["allDay", "timed"])),
  startTime: Schema.NullOr(Time),
  endTime: Schema.NullOr(Time),
  memo: Schema.NullOr(Memo),
  placeText: Schema.NullOr(PlaceChange.fields.text),
  placeRegion: Schema.NullOr(RegionCode),
  outdoor: Schema.NullOr(Schema.Int),
});

const placementOf = (kind: "date" | "someday" | null, on: string | null): Placement | undefined =>
  kind === "someday"
    ? { kind: "someday" }
    : kind === "date" && on !== null
      ? { kind: "date", on }
      : undefined;

/** The place a row keeps, or none. */
const placeOfColumns = (text: string | null, region: string | null): Place | undefined =>
  text === null ? undefined : { text, ...(region === null ? {} : { region }) };

const decodeItem = Schema.decodeUnknownEffect(ItemColumns);

/** The time or the days a row keeps; a row whose kind lacks what it needs is a row that does not read. */
const whenOfColumns = (r: {
  readonly whenKind: "timed" | "span" | null;
  readonly startTime: string | null;
  readonly endTime: string | null;
  readonly endOn: string | null;
}): Result.Result<KeptWhen | undefined, string> => {
  if (r.whenKind === null) return Result.succeed(undefined);
  if (r.whenKind === "span")
    return r.endOn === null
      ? Result.fail("a plan over several days has no last day")
      : Result.succeed({ kind: "span", to: r.endOn });
  return r.startTime === null
    ? Result.fail("a plan at a time has no start")
    : Result.succeed({
        kind: "timed",
        start: r.startTime,
        ...(r.endTime === null ? {} : { end: r.endTime }),
      });
};

const decodeSeries = Schema.decodeUnknownEffect(SeriesColumns);
const decodeOverride = Schema.decodeUnknownEffect(OverrideColumns);

/** The item a stored row holds. A row whose columns do not read is the store failing, not an item. */
export const itemOfRow = (row: unknown) =>
  Effect.flatMap(decodeItem(row), (r) =>
    Effect.map(Effect.fromResult(whenOfColumns(r)), (when): PlanItemState => {
      const movedTo = placementOf(r.movedToKind, r.movedToOn);
      const place = placeOfColumns(r.placeText, r.placeRegion);
      return {
        id: r.id,
        title: r.title,
        category: r.category,
        placement: r.on === null ? { kind: "someday" } : { kind: "date", on: r.on },
        ...(when === undefined ? {} : { when }),
        ...(r.memo === null ? {} : { memo: r.memo }),
        ...(r.parentRoot === null ? {} : { parent: parentOfKey(r.parentRoot) }),
        ...(place === undefined ? {} : { place }),
        ...(r.outdoor === 1 ? { outdoor: true as const } : {}),
        outcome: r.outcome,
        ...(r.doneOn === null ? {} : { doneOn: r.doneOn }),
        ...(r.somedayDoneOn === null ? {} : { somedayDoneOn: r.somedayDoneOn }),
        ...(r.actualStart === null || r.actualEnd === null
          ? {}
          : { actual: { start: r.actualStart, end: r.actualEnd } }),
        ...(r.bonus === 1 ? { bonus: true as const } : {}),
        ...(movedTo === undefined ? {} : { movedTo }),
        ...(r.movedFromId === null
          ? {}
          : {
              movedFrom: {
                id: r.movedFromId,
                ...(r.movedFromOn === null ? {} : { on: r.movedFromOn }),
              },
            }),
        chainRoot: r.chainRoot,
        ...(r.chainRootOn === null ? {} : { chainRootOn: r.chainRootOn }),
      };
    }),
  );

/** The time a row keeps for a repeat or one of its occurrences. */
const timeOfColumns = (r: {
  readonly startTime: string | null;
  readonly endTime: string | null;
}): Result.Result<typeof Timed.Type, string> =>
  r.startTime === null
    ? Result.fail("a repeat at a time has no start")
    : Result.succeed({
        kind: "timed",
        start: r.startTime,
        ...(r.endTime === null ? {} : { end: r.endTime }),
      });

export const seriesOfRow = (row: unknown) =>
  Effect.flatMap(decodeSeries(row), (r) =>
    Effect.map(
      r.whenKind === null ? Effect.undefined : Effect.fromResult(timeOfColumns(r)),
      (when): SeriesState => {
        const seriesPlace = placeOfColumns(r.placeText, r.placeRegion);
        return {
          id: r.id,
          title: r.title,
          category: r.category,
          rrule: r.rrule,
          start: r.start,
          ...(r.until === null ? {} : { until: r.until }),
          ...(when === undefined ? {} : { when }),
          ...(r.memo === null ? {} : { memo: r.memo }),
          ...(seriesPlace === undefined ? {} : { place: seriesPlace }),
          ...(r.outdoor === 1 ? { outdoor: true as const } : {}),
          ...(r.later === null || r.later.length === 0 ? {} : { later: r.later }),
        };
      },
    ),
  );

export const overrideOfRow = (row: unknown) =>
  Effect.flatMap(decodeOverride(row), (r) =>
    Effect.map(
      r.whenKind === "timed" ? Effect.fromResult(timeOfColumns(r)) : Effect.undefined,
      (timed): OverrideState => {
        const movedTo = placementOf(r.movedToKind, r.movedToOn);
        const when: DayTime | undefined =
          timed !== undefined ? timed : r.whenKind === "allDay" ? { kind: "allDay" } : undefined;
        return {
          seriesId: r.seriesId,
          originalDate: r.originalDate,
          ...(r.outcome === null ? {} : { outcome: r.outcome }),
          ...(r.doneOn === null ? {} : { doneOn: r.doneOn }),
          ...(r.actualStart === null || r.actualEnd === null
            ? {}
            : { actual: { start: r.actualStart, end: r.actualEnd } }),
          ...(r.excluded === 1 ? { excluded: true } : {}),
          ...(movedTo === undefined ? {} : { movedTo }),
          ...(r.movedItemId === null ? {} : { movedItemId: r.movedItemId }),
          ...(r.title === null ? {} : { title: r.title }),
          ...(r.category === null ? {} : { category: r.category }),
          ...(when === undefined ? {} : { when }),
          ...(r.memo === null ? {} : { memo: r.memo }),
          ...(r.placeText === null
            ? {}
            : {
                place: {
                  text: r.placeText,
                  ...(r.placeRegion === null ? {} : { region: r.placeRegion }),
                },
              }),
          ...(r.outdoor === null ? {} : { outdoor: r.outdoor === 1 }),
        };
      },
    ),
  );

export const rowOfItem = (owner: string, state: PlanItemState): ItemRow => ({
  owner,
  id: state.id,
  title: state.title,
  category: state.category,
  placement: state.placement.kind,
  on: state.placement.kind === "date" ? state.placement.on : null,
  whenKind: state.when?.kind ?? null,
  startTime: state.when?.kind === "timed" ? state.when.start : null,
  endTime: state.when?.kind === "timed" ? (state.when.end ?? null) : null,
  endOn: state.when?.kind === "span" ? state.when.to : null,
  memo: state.memo ?? null,
  outcome: state.outcome,
  doneOn: state.doneOn ?? null,
  somedayDoneOn: state.somedayDoneOn ?? null,
  actualStart: state.actual?.start ?? null,
  actualEnd: state.actual?.end ?? null,
  bonus: state.bonus === true ? 1 : 0,
  moved: state.movedTo === undefined ? 0 : 1,
  movedToKind: state.movedTo?.kind ?? null,
  movedToOn: state.movedTo?.kind === "date" ? state.movedTo.on : null,
  movedFromId: state.movedFrom?.id ?? null,
  movedFromOn: state.movedFrom?.on ?? null,
  chainRoot: state.chainRoot,
  chainRootOn: state.chainRootOn ?? null,
  parentRoot: state.parent === undefined ? null : parentKey(state.parent),
  placeText: state.place?.text ?? null,
  placeRegion: state.place?.region ?? null,
  outdoor: state.outdoor === true ? 1 : 0,
});

export const rowOfSeries = (owner: string, state: SeriesState): SeriesRow => ({
  owner,
  id: state.id,
  title: state.title,
  category: state.category,
  rrule: state.rrule,
  start: state.start,
  until: state.until ?? null,
  whenKind: state.when === undefined ? null : "timed",
  startTime: state.when?.start ?? null,
  endTime: state.when?.end ?? null,
  memo: state.memo ?? null,
  later: state.later === undefined || state.later.length === 0 ? null : encodeLater(state.later),
  placeText: state.place?.text ?? null,
  placeRegion: state.place?.region ?? null,
  outdoor: state.outdoor === true ? 1 : 0,
});

export const rowOfOverride = (owner: string, state: OverrideState): OverrideRow => ({
  owner,
  seriesId: state.seriesId,
  originalDate: state.originalDate,
  outcome: state.outcome ?? null,
  doneOn: state.doneOn ?? null,
  actualStart: state.actual?.start ?? null,
  actualEnd: state.actual?.end ?? null,
  excluded: state.excluded === true ? 1 : 0,
  movedToKind: state.movedTo?.kind ?? null,
  movedToOn: state.movedTo?.kind === "date" ? state.movedTo.on : null,
  movedItemId: state.movedItemId ?? null,
  title: state.title ?? null,
  category: state.category ?? null,
  whenKind: state.when?.kind ?? null,
  startTime: state.when?.kind === "timed" ? state.when.start : null,
  endTime: state.when?.kind === "timed" ? (state.when.end ?? null) : null,
  memo: state.memo ?? null,
  placeText: state.place?.text ?? null,
  placeRegion: state.place?.region ?? null,
  outdoor: state.outdoor === undefined ? null : state.outdoor ? 1 : 0,
});

/** An override with nothing recorded is a bare occurrence, which has no row. */
export const isBare = (state: OverrideState): boolean =>
  state.outcome === undefined &&
  state.doneOn === undefined &&
  state.actual === undefined &&
  state.excluded !== true &&
  state.movedTo === undefined &&
  state.title === undefined &&
  state.category === undefined &&
  state.when === undefined &&
  state.memo === undefined &&
  state.place === undefined &&
  state.outdoor === undefined;

export type ListOrderRow = typeof listOrders.$inferInsert;

/** The names of a list's order, kept as JSON in one column. */
const NamesJson = Schema.fromJsonString(ListOrderState.fields.order);
const encodeNames = Schema.encodeSync(NamesJson);
const decodeOrder = Schema.decodeUnknownEffect(
  Schema.Struct({ list: ListOrderState.fields.list, names: NamesJson }),
);

export const orderOfRow = (row: unknown) =>
  Effect.map(decodeOrder(row), (r): ListOrderState => ({ list: r.list, order: r.names }));

export const rowOfOrder = (
  owner: string,
  list: string,
  order: ReadonlyArray<string>,
): ListOrderRow => {
  const ref = listOf(list);
  return { owner, list, on: ref?.kind === "day" ? ref.day : null, names: encodeNames(order) };
};
