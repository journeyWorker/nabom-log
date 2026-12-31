/**
 * The mock keeps rows, not a journal: an export needs the facts, so they are made from the rows, the shortest journal
 * that folds to them (`@nabom/domain`'s `evolve*` over an empty account gives the rows back: `test/backup-mock.test.ts`
 * holds that). An event's id is a hash of what it says, so the same row makes the same id every time: a file exported
 * from this account and restored into it again reads as "already there", as the server's does.
 */
import {
  DEFAULT_EMOTIONS,
  type JournalEntry,
  type PlanItemState,
  type RestRow,
  type RestoreBasis,
} from "@nabom/domain";
import type { MockState } from "../types.ts";

/** Who is signed in on the mock server (`whoami`). */
export const OWNER = "usr_seed001";

const cyrb128 = (text: string): ReadonlyArray<number> => {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    h1 = h2 ^ Math.imul(h1 ^ code, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ code, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ code, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ code, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
};

/** An id that is a function of `text`, in the form of a UUID. */
export const stableId = (text: string): string => {
  const hex = cyrb128(text)
    .map((part) => part.toString(16).padStart(8, "0"))
    .join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-7${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};

interface Draft {
  readonly module: "schedule" | "routine" | "record";
  readonly type: string;
  readonly subjectKind: string;
  readonly subjectId: string;
  readonly occurredAt: string | undefined;
  readonly data: unknown;
}

const moduleOf = (type: `${Draft["module"]}/${string}`): Draft["module"] =>
  type.startsWith("schedule/") ? "schedule" : type.startsWith("routine/") ? "routine" : "record";

const draft = (
  type: `${Draft["module"]}/${string}`,
  subjectKind: string,
  subjectId: string,
  occurredAt: string | undefined,
  data: unknown,
): Draft => ({
  module: moduleOf(type),
  type,
  subjectKind,
  subjectId,
  occurredAt,
  data,
});

const dayOf = (placement: PlanItemState["placement"]): string | undefined =>
  placement.kind === "date" ? placement.on : undefined;

const scheduleDrafts = (state: MockState): ReadonlyArray<Draft> => {
  const out: Array<Draft> = [];
  for (const series of state.series) {
    out.push(
      draft("schedule/SeriesStarted", "plan-series", series.id, series.start, {
        title: series.title,
        category: series.category,
        rrule: series.rrule,
        start: series.start,
        ...(series.when === undefined ? {} : { when: series.when }),
        ...(series.memo === undefined ? {} : { memo: series.memo }),
      }),
    );
    if (series.until !== undefined)
      out.push(
        draft("schedule/SeriesEnded", "plan-series", series.id, series.until, {
          until: series.until,
        }),
      );
  }
  const byId = new Map(state.items.map((item) => [item.id, item]));
  const written = new Set<string>();
  let waiting = state.items.filter((item) => item.movedFrom !== undefined);
  const emitRoot = (item: PlanItemState): void => {
    const on = dayOf(item.placement);
    out.push(
      on === undefined
        ? draft("schedule/SomedayAdded", "plan-item", item.id, undefined, {
            title: item.title,
            category: item.category,
          })
        : draft("schedule/ItemAdded", "plan-item", item.id, on, {
            title: item.title,
            category: item.category,
            on,
          }),
    );
    written.add(item.id);
  };
  for (const item of state.items) if (item.movedFrom === undefined) emitRoot(item);
  // a postponement comes after the item it was made from; the chains are shorter than the list, so this ends
  while (waiting.length > 0) {
    const ready = waiting.filter((item) => {
      const origin = item.movedFrom?.id ?? "";
      return origin.includes("/") || written.has(origin) || !byId.has(origin);
    });
    if (ready.length === 0) break;
    for (const item of ready) {
      const origin = item.movedFrom;
      if (origin === undefined) continue;
      if (origin.id.includes("/")) {
        const [seriesId = "", date = ""] = origin.id.split("/");
        out.push(
          draft("schedule/OccurrenceMoved", "plan-series", seriesId, date, {
            originalDate: date,
            newId: item.id,
            to: item.placement,
          }),
        );
      } else {
        const from = byId.get(origin.id)?.placement ?? { kind: "someday" as const };
        out.push(
          draft(
            "schedule/ItemMoved",
            "plan-item",
            origin.id,
            dayOf(from) ?? dayOf(item.placement),
            {
              newId: item.id,
              from,
              to: item.placement,
              kind: from.kind === "someday" ? "promoted" : "postponed",
            },
          ),
        );
      }
      written.add(item.id);
    }
    waiting = waiting.filter((item) => !written.has(item.id));
  }
  for (const item of state.items) {
    const on = dayOf(item.placement);
    if (item.outcome === "done" && item.doneOn !== undefined && on !== undefined)
      out.push(draft("schedule/ItemDone", "plan-item", item.id, on, { on, doneOn: item.doneOn }));
  }
  for (const each of state.overrides) {
    if (each.excluded === true)
      out.push(
        draft("schedule/OccurrenceExcluded", "plan-series", each.seriesId, each.originalDate, {
          originalDate: each.originalDate,
        }),
      );
    if (each.outcome === "done" && each.doneOn !== undefined)
      out.push(
        draft("schedule/OccurrenceDone", "plan-series", each.seriesId, each.originalDate, {
          originalDate: each.originalDate,
          doneOn: each.doneOn,
        }),
      );
  }
  return out;
};

const restDrafts = (rests: ReadonlyArray<RestRow>): ReadonlyArray<Draft> => {
  const out: Array<Draft> = [];
  const ids = [...new Set(rests.map((row) => row.restId))];
  for (const restId of ids) {
    const rows = rests.filter((row) => row.restId === restId);
    const first = rows[0];
    if (first === undefined) continue;
    const open = rows.find((row) => row.to === undefined);
    out.push(
      draft("routine/RestStarted", "rest-period", restId, first.from, {
        routines: rows.map((row) => row.routineId),
        from: first.from,
        ...(open?.reviewOn === undefined ? {} : { reviewOn: open.reviewOn }),
      }),
    );
    const ended = rows.flatMap((row) =>
      row.to === undefined ? [] : [{ routineId: row.routineId, to: row.to }],
    );
    if (ended.length > 0)
      out.push(draft("routine/RestEnded", "rest-period", restId, first.from, { ends: ended }));
  }
  return out;
};

const routineDrafts = (state: MockState): ReadonlyArray<Draft> => {
  const out: Array<Draft> = [];
  const routines = state.routine.routines.toSorted((a, b) => a.order - b.order);
  for (const routine of routines) {
    const [first, ...later] = routine.dayRules;
    out.push(
      draft("routine/RoutineAdded", "routine", routine.id, routine.createdOn, {
        name: routine.name,
        color: routine.color,
        days: first?.days ?? [],
        order: routine.order,
        createdOn: routine.createdOn,
      }),
    );
    for (const rule of later)
      out.push(
        draft("routine/RoutineRevised", "routine", routine.id, rule.from, {
          days: rule.days,
          effectiveFrom: rule.from,
        }),
      );
    if (routine.archivedFrom !== undefined)
      out.push(
        draft("routine/RoutineArchived", "routine", routine.id, routine.archivedFrom, {
          effectiveFrom: routine.archivedFrom,
        }),
      );
  }
  out.push(...restDrafts(state.routine.rests));
  for (const sticker of state.routine.stickers)
    out.push(
      draft("routine/StickerPlaced", "sticker", sticker.id, sticker.on, {
        routineId: sticker.routineId,
        on: sticker.on,
      }),
    );
  return out;
};

const recordDrafts = (state: MockState, day: string): ReadonlyArray<Draft> => {
  const out: Array<Draft> = [];
  const builtin = new Map(DEFAULT_EMOTIONS.map((emotion) => [emotion.id, emotion]));
  const base = new Map<string, number>();
  for (const emotion of state.record.emotions) {
    const original = builtin.get(emotion.id);
    if (original === undefined) {
      out.push(
        draft("record/EmotionAdded", "emotion", emotion.id, day, {
          name: emotion.name,
          emoji: emotion.emoji,
          order: emotion.order,
        }),
      );
      base.set(emotion.id, emotion.order);
    } else {
      base.set(emotion.id, original.order);
      if (emotion.name !== original.name || emotion.emoji !== original.emoji)
        out.push(
          draft("record/EmotionRevised", "emotion", emotion.id, day, {
            ...(emotion.name === original.name ? {} : { name: emotion.name }),
            ...(emotion.emoji === original.emoji ? {} : { emoji: emotion.emoji }),
          }),
        );
    }
    if (emotion.hidden) out.push(draft("record/EmotionHidden", "emotion", emotion.id, day, {}));
  }
  if (state.record.emotions.some((emotion) => emotion.order !== base.get(emotion.id)))
    out.push(
      draft("record/EmotionsReordered", "emotion-order", "emotions", day, {
        order: state.record.emotions.toSorted((a, b) => a.order - b.order).map((each) => each.id),
      }),
    );
  for (const each of state.record.days) {
    if (each.mood !== undefined)
      out.push(
        draft("record/MoodSet", "day", each.day, each.day, {
          day: each.day,
          emotionId: each.mood,
        }),
      );
    if (each.line !== undefined)
      out.push(
        draft("record/LineSet", "day", each.day, each.day, { day: each.day, text: each.line }),
      );
    if (each.diary !== undefined)
      out.push(
        draft("record/DiarySaved", "day", each.day, each.day, { day: each.day, text: each.diary }),
      );
    if (each.memo !== undefined)
      out.push(
        draft("record/MemoSaved", "day", each.day, each.day, { day: each.day, text: each.memo }),
      );
  }
  for (const photo of state.record.photos)
    out.push(
      draft("record/PhotoAttached", "photo", photo.id, photo.day, {
        day: photo.day,
        order: photo.order,
      }),
    );
  return out;
};

/** The journal of the account as it is: its rows as the events that make them, the first `seq` 1, the last one second before `at`. */
export const journalOf = (
  state: MockState,
  at: number,
  today: string,
): ReadonlyArray<JournalEntry> => {
  const drafts = [...scheduleDrafts(state), ...routineDrafts(state), ...recordDrafts(state, today)];
  return drafts.map((each, index): JournalEntry => ({
    id: stableId(`${each.type}|${each.subjectKind}/${each.subjectId}|${JSON.stringify(each.data)}`),
    seq: index + 1,
    module: each.module,
    type: each.type,
    subjectKind: each.subjectKind,
    subjectId: each.subjectId,
    occurredAt: each.occurredAt,
    recordedAt: at - (drafts.length - index) * 1000,
    actor: OWNER,
    schemaVersion: 1,
    cause: undefined,
    payload: JSON.stringify(each.data),
  }));
};

/** What a file's records are compared with: the events the account holds (the ones its rows make), its subjects and its sticker slots. */
export const basisOf = (state: MockState, today: string): RestoreBasis => {
  const subjects = new Set<string>();
  for (const item of state.items) subjects.add(`schedule:plan-item/${item.id}`);
  for (const series of state.series) subjects.add(`schedule:plan-series/${series.id}`);
  for (const routine of state.routine.routines) subjects.add(`routine:routine/${routine.id}`);
  for (const rest of state.routine.rests) subjects.add(`routine:rest-period/${rest.restId}`);
  for (const sticker of state.routine.stickers) subjects.add(`routine:sticker/${sticker.id}`);
  for (const emotion of state.record.emotions) subjects.add(`record:emotion/${emotion.id}`);
  for (const photo of state.record.photos) subjects.add(`record:photo/${photo.id}`);
  return {
    eventIds: new Set(journalOf(state, 0, today).map((entry) => entry.id)),
    subjects,
    slots: new Set(state.routine.stickers.map((sticker) => `${sticker.routineId}|${sticker.on}`)),
  };
};
