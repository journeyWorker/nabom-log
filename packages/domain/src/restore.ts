import { Result } from "effect";
import type { RestoredFact } from "./bundle.ts";
import { decodeRecordEvent } from "./record/replay.ts";
import { DEFAULT_EMOTIONS } from "./record/state.ts";
import { decodeRoutineEvent } from "./routine/replay.ts";
import { decodeEvent as decodeScheduleEvent } from "./schedule/replay.ts";

/** The plugins whose records a restore brings back. A record of any other plugin is not entered. */
export const RESTORABLE_MODULES = ["schedule", "routine", "record"] as const;
/** The newest version of an event's payload this code reads; a file of the future is not entered. */
export const SCHEMA_VERSION_READ = 1;

/** Why a record of a file is not entered (decisions D21): nothing is merged or overwritten, so a record that does not fit is left out. */
export const RESTORE_REASONS = [
  "plugin-off",
  "newer-version",
  "subject-exists",
  "subject-missing",
  "sticker-taken",
] as const;
export type RestoreReason = (typeof RESTORE_REASONS)[number];

/** What a record would be: one that brings something in, one that is already there, or one left out for a reason. */
export type RestoreVerdict = "add" | "already" | RestoreReason;

/** What a file's records are compared with: the ids of events, the subjects and the sticker slots the account holds now. */
export interface RestoreBasis {
  readonly eventIds: ReadonlySet<string>;
  /** `<module>:<kind>/<id>` of every subject a record of the file names that the account holds. */
  readonly subjects: ReadonlySet<string>;
  /** `<routineId>|<day>` of the stickers the account holds on the routines the file names. */
  readonly slots: ReadonlySet<string>;
}

interface Role {
  readonly creates?: ReadonlyArray<string>;
  readonly requires?: ReadonlyArray<string>;
  readonly removes?: ReadonlyArray<string>;
  readonly takes?: string;
  readonly frees?: string;
}

const key = (module: string, kind: string, id: string): string => `${module}:${kind}/${id}`;

/** A record that cannot be read as the plugin's own event is a file that is not right: the reason is the file's. */
export const roleOf = (restored: RestoredFact): Result.Result<Role, string> => {
  const { module, fact } = restored;
  const wrong = (cause: string) => `${fact.type} (${restored.id}): ${cause}`;
  if (module === "schedule") {
    const decoded = decodeScheduleEvent(fact);
    if (Result.isFailure(decoded)) return Result.fail(wrong(decoded.failure));
    const event = decoded.success;
    const self = key(module, event.subject.kind, event.subject.id);
    switch (event.type) {
      case "schedule/ItemAdded":
      case "schedule/SomedayAdded":
      case "schedule/SeriesStarted":
        return Result.succeed({ creates: [self] });
      case "schedule/ItemMoved":
        return Result.succeed({
          requires: [self],
          creates: [key(module, "plan-item", event.data.newId)],
        });
      case "schedule/OccurrenceMoved":
        return Result.succeed({
          requires: [self],
          creates: [key(module, "plan-item", event.data.newId)],
        });
      case "schedule/ItemDiscarded":
        return Result.succeed({ requires: [self], removes: [self] });
      case "schedule/MoveChainReverted":
        return Result.succeed({
          removes: event.data.removed.map((gone) => key(module, "plan-item", gone.id)),
        });
      case "schedule/ListReordered":
        // an order names rows and needs none of them: a name of no row is passed over where the list is drawn
        return Result.succeed({});
      default:
        return Result.succeed({ requires: [self] });
    }
  }
  if (module === "routine") {
    const decoded = decodeRoutineEvent(fact);
    if (Result.isFailure(decoded)) return Result.fail(wrong(decoded.failure));
    const event = decoded.success;
    const self = key(module, event.subject.kind, event.subject.id);
    switch (event.type) {
      case "routine/RoutineAdded":
      case "routine/RestStarted":
        return Result.succeed({ creates: [self] });
      case "routine/StickerPlaced":
        return Result.succeed({
          creates: [self],
          requires: [key(module, "routine", event.data.routineId)],
          takes: `${event.data.routineId}|${event.data.on}`,
        });
      case "routine/StickerRemoved":
        return Result.succeed({
          requires: [self],
          removes: [self],
          frees: `${event.data.routineId}|${event.data.on}`,
        });
      case "routine/RoutinesReordered":
        return Result.succeed({});
      default:
        return Result.succeed({ requires: [self] });
    }
  }
  const decoded = decodeRecordEvent(fact);
  if (Result.isFailure(decoded)) return Result.fail(wrong(decoded.failure));
  const event = decoded.success;
  const self = key(module, event.subject.kind, event.subject.id);
  switch (event.type) {
    case "record/EmotionAdded":
    case "record/PhotoAttached":
      return Result.succeed({ creates: [self] });
    case "record/EmotionRevised":
    case "record/EmotionHidden":
    case "record/EmotionShown":
    case "record/EmotionDeleted":
      return Result.succeed({ requires: [self] });
    case "record/MoodSet":
      return Result.succeed({ requires: [key(module, "emotion", event.data.emotionId)] });
    case "record/PhotoRemoved":
      return Result.succeed({ requires: [self], removes: [self] });
    default:
      return Result.succeed({});
  }
};

const DEFAULT_EMOTION_KEYS = DEFAULT_EMOTIONS.map((each) => key("record", "emotion", each.id));

/** Every subject key a file's records name, to ask the account which it holds. */
export const subjectsNamed = (
  restored: ReadonlyArray<RestoredFact>,
): Result.Result<ReadonlyArray<string>, string> => {
  const names = new Set<string>();
  for (const each of restored) {
    if (!isRestorable(each)) continue;
    const role = roleOf(each);
    if (Result.isFailure(role)) return Result.fail(role.failure);
    for (const name of [...(role.success.creates ?? []), ...(role.success.requires ?? [])])
      names.add(name);
  }
  return Result.succeed([...names]);
};

export const isRestorable = (restored: RestoredFact): boolean =>
  RESTORABLE_MODULES.some((each) => each === restored.module) &&
  restored.schemaVersion <= SCHEMA_VERSION_READ;

export interface RestorePlan {
  /** The verdict of each record, in the file's order. */
  readonly verdicts: ReadonlyArray<RestoreVerdict>;
}

/**
 * What each record of a file would do to an account, in order: the ones the account has are already there; the ones of
 * a plugin that is off or of a newer version are left out; one that makes what the account holds, or needs what it does
 * not hold, or takes a sticker's place that is taken, is left out. A record that is left out leaves nothing behind, so a
 * later one that needs it is left out too. A file that has a record that cannot be read is a failure of the whole file.
 */
export const planRestore = (
  restored: ReadonlyArray<RestoredFact>,
  basis: RestoreBasis,
): Result.Result<RestorePlan, string> => {
  const subjects = new Set([...basis.subjects, ...DEFAULT_EMOTION_KEYS]);
  const slots = new Set(basis.slots);
  const seen = new Set<string>();
  const verdicts: Array<RestoreVerdict> = [];
  for (const each of restored) {
    if (basis.eventIds.has(each.id) || seen.has(each.id)) {
      verdicts.push("already");
      continue;
    }
    seen.add(each.id);
    if (!RESTORABLE_MODULES.some((module) => module === each.module)) {
      verdicts.push("plugin-off");
      continue;
    }
    if (each.schemaVersion > SCHEMA_VERSION_READ) {
      verdicts.push("newer-version");
      continue;
    }
    const role = roleOf(each);
    if (Result.isFailure(role)) return Result.fail(role.failure);
    const { creates = [], requires = [], removes = [], takes, frees } = role.success;
    if (requires.some((name) => !subjects.has(name))) {
      verdicts.push("subject-missing");
      continue;
    }
    if (creates.some((name) => subjects.has(name))) {
      verdicts.push("subject-exists");
      continue;
    }
    if (takes !== undefined && slots.has(takes)) {
      verdicts.push("sticker-taken");
      continue;
    }
    for (const name of creates) subjects.add(name);
    for (const name of removes) subjects.delete(name);
    if (takes !== undefined) slots.add(takes);
    if (frees !== undefined) slots.delete(frees);
    verdicts.push("add");
  }
  return Result.succeed({ verdicts });
};

/** What a file brings, by kind, counted from the records that are entered: the plans, routines, stickers, emotions, diaries, memos and photos. */
export interface RestoreAdds {
  readonly plans: number;
  readonly routines: number;
  readonly stickers: number;
  readonly emotions: number;
  readonly diaries: number;
  readonly memos: number;
  readonly photos: number;
  /** Every record that is entered, whatever it is of. */
  readonly records: number;
}

export const countAdds = (
  restored: ReadonlyArray<RestoredFact>,
  verdicts: ReadonlyArray<RestoreVerdict>,
): RestoreAdds => {
  let plans = 0;
  let routines = 0;
  let stickers = 0;
  let emotions = 0;
  let records = 0;
  let photos = 0;
  const diaryDays = new Set<string>();
  const memoDays = new Set<string>();
  restored.forEach((each, at) => {
    if (verdicts[at] !== "add") return;
    records += 1;
    switch (each.fact.type) {
      case "schedule/ItemAdded":
      case "schedule/SomedayAdded":
      case "schedule/SeriesStarted":
        plans += 1;
        break;
      case "routine/RoutineAdded":
        routines += 1;
        break;
      case "routine/StickerPlaced":
        stickers += 1;
        break;
      case "record/EmotionAdded":
        emotions += 1;
        break;
      case "record/PhotoAttached":
        photos += 1;
        break;
      case "record/DiarySaved":
        diaryDays.add(each.fact.occurredAt ?? each.id);
        break;
      case "record/MemoSaved":
        memoDays.add(each.fact.occurredAt ?? each.id);
        break;
      default:
        break;
    }
  });
  return {
    plans,
    routines,
    stickers,
    emotions,
    diaries: diaryDays.size,
    memos: memoDays.size,
    photos,
    records,
  };
};
