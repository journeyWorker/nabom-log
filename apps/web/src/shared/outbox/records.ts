/**
 * What a write on the list of records is, said as the person did it: what kind (`일정 추가`, `함으로 바꾸기`, `일기
 * 쓰기`), which day when it names one, and what they wrote when there is text. One table says the kind of every write
 * the web sends; a write added to the web and missing here does not compile.
 */
import { m, type Say } from "../i18n/index.ts";
import type { WriteName } from "../api/operations.ts";
import { DAILY_LIMIT_CODE, EXPIRED_CODE } from "../api/errors.ts";
import type { RejectedRow } from "./db.ts";
import { dayOf } from "./rejections.ts";

const KINDS: Readonly<Record<WriteName, Say>> = {
  "plan-items.create": m.rejected_kind_plan_item_create,
  "plan-items.update": m.rejected_kind_plan_item_update,
  "plan-items.delete": m.rejected_kind_plan_item_delete,
  "plan-items.complete": m.rejected_kind_complete,
  "plan-items.reopen": m.rejected_kind_reopen,
  "plan-items.move": m.rejected_kind_move,
  "plan-items.revert-move": m.rejected_kind_revert_move,
  "plan-items.repeat": m.rejected_kind_repeat,
  "plan-items.record-time": m.rejected_kind_record_time,
  "plan-items.attach": m.rejected_kind_attach,
  "plan-items.detach": m.rejected_kind_detach,
  "plan-series.create": m.rejected_kind_series_create,
  "plan-series.delete": m.rejected_kind_series_delete,
  "occurrences.complete": m.rejected_kind_complete,
  "occurrences.reopen": m.rejected_kind_reopen,
  "occurrences.exclude": m.rejected_kind_occurrence_exclude,
  "occurrences.move": m.rejected_kind_move,
  "occurrences.revert-move": m.rejected_kind_revert_move,
  "occurrences.record-time": m.rejected_kind_record_time,
  "list-orders.reorder": m.rejected_kind_list_reorder,
  "feedback-reports.create": m.rejected_kind_feedback,
  "invites.create": m.rejected_kind_invite_create,
  "invites.delete": m.rejected_kind_invite_delete,
  "routines.create": m.rejected_kind_routine_create,
  "routines.update": m.rejected_kind_routine_update,
  "routines.archive": m.rejected_kind_routine_archive,
  "routines.reorder": m.rejected_kind_routine_reorder,
  "stickers.create": m.rejected_kind_sticker_create,
  "stickers.delete": m.rejected_kind_sticker_delete,
  "rest-periods.create": m.rejected_kind_rest_create,
  "rest-periods.end": m.rejected_kind_rest_end,
  "rest-periods.extend": m.rejected_kind_rest_extend,
  "days.mood": m.rejected_kind_mood,
  "days.clear-mood": m.rejected_kind_mood_clear,
  "days.line": m.rejected_kind_line,
  "days.diary": m.rejected_kind_diary,
  "days.memo": m.rejected_kind_memo,
  "emotions.create": m.rejected_kind_emotion_create,
  "emotions.update": m.rejected_kind_emotion_update,
  "emotions.hide": m.rejected_kind_emotion_hide,
  "emotions.show": m.rejected_kind_emotion_show,
  "emotions.delete": m.rejected_kind_emotion_delete,
  "emotions.reorder": m.rejected_kind_emotion_reorder,
  "photos.attach": m.rejected_kind_photo_attach,
  "photos.detach": m.rejected_kind_photo_detach,
};

const isWriteName = (operation: string): operation is WriteName => Object.hasOwn(KINDS, operation);

/** The kind of a write; a write this version of the app no longer knows (an older app's) has the plainest word. */
export const kindKeyOf = (operation: string): Say =>
  isWriteName(operation) ? KINDS[operation] : m.rejected_kind_other;

type Named = Readonly<Record<string, unknown>>;

/** The fields of a stored input: what was kept is whatever the app that wrote it put there, so an object is checked for, not assumed. */
const fieldsOf = (value: unknown): Named => {
  if (typeof value !== "object" || value === null) return {};
  // an object whose members are read one by one below, each checked for the type it is used as
  const fields: Named = Object.fromEntries(Object.entries(value));
  return fields;
};

const textOf = (input: Named, key: string): string | undefined =>
  typeof input[key] === "string" ? input[key] : undefined;

/** The `id` a write carries, when it carries one (the day of a day write, the photo of a photo write). */
export const inputIdOf = (row: Pick<RejectedRow, "input">): string | undefined =>
  textOf(fieldsOf(row.input), "id");

const dateOfPlacement = (placement: unknown): string | undefined => {
  const { kind, on } = fieldsOf(placement);
  return kind === "date" && typeof on === "string" ? on : undefined;
};

/** The day a write is about, when its input names one. A write that is only "done" or "undone" names none: its item does. */
export const dateOfRecord = (row: Pick<RejectedRow, "operation" | "input">): string | undefined => {
  const input = fieldsOf(row.input);
  const day = dayOf(row);
  if (day !== undefined) return day;
  switch (row.operation) {
    case "plan-items.create":
    case "plan-items.update":
      return dateOfPlacement(input["placement"]);
    case "plan-items.move":
    case "occurrences.move":
      return dateOfPlacement(input["to"]);
    case "occurrences.complete":
    case "occurrences.reopen":
    case "occurrences.record-time":
    case "occurrences.exclude":
    case "occurrences.revert-move":
      return textOf(input, "date");
    case "plan-series.create":
      return textOf(input, "start");
    case "list-orders.reorder": {
      const list = textOf(input, "list");
      return list?.startsWith("day:") === true ? list.slice(4) : undefined;
    }
    case "rest-periods.create":
      return textOf(input, "from");
    default:
      return undefined;
  }
};

/** What the person wrote in a write that carries a text of their own (the line, the diary, a report), whole. */
export const writtenTextOf = (
  row: Pick<RejectedRow, "operation" | "input">,
): string | undefined => {
  const input = fieldsOf(row.input);
  return row.operation === "days.line" ||
    row.operation === "days.diary" ||
    row.operation === "days.memo" ||
    row.operation === "feedback-reports.create"
    ? textOf(input, "text")
    : undefined;
};

/** The first line of a text, the diary's first two; blank lines are skipped so a diary that starts after a gap still shows. */
export const previewOf = (operation: string, text: string): string =>
  text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .slice(0, operation === "days.diary" ? 2 : 1)
    .join("\n");

/** The name the person gave a thing the write makes or changes, when the write carries one. */
export const nameOfRecord = (row: Pick<RejectedRow, "operation" | "input">): string | undefined => {
  const input = fieldsOf(row.input);
  switch (row.operation) {
    case "plan-items.create":
    case "plan-items.update":
    case "plan-series.create":
      return textOf(input, "title");
    case "routines.create":
    case "routines.update":
      return textOf(input, "name");
    case "emotions.create":
    case "emotions.update":
      return [textOf(input, "emoji"), textOf(input, "name")].filter(Boolean).join(" ") || undefined;
    case "invites.create":
      return textOf(input, "email");
    default:
      return undefined;
  }
};

/** The id of the thing a write is about, for finding its name among what was read: a plan item, a repeat, a routine. */
export const subjectIdOf = (row: Pick<RejectedRow, "operation" | "input">): string | undefined => {
  const input = fieldsOf(row.input);
  switch (row.operation) {
    case "plan-items.update":
    case "plan-items.delete":
    case "plan-items.complete":
    case "plan-items.reopen":
    case "plan-items.move":
    case "plan-items.revert-move":
    case "plan-items.repeat":
    case "plan-items.record-time":
    case "plan-items.attach":
    case "plan-items.detach":
    case "plan-series.delete":
    case "routines.update":
    case "routines.archive":
      return textOf(input, "id");
    case "occurrences.complete":
    case "occurrences.reopen":
    case "occurrences.exclude":
    case "occurrences.move":
    case "occurrences.revert-move":
    case "occurrences.record-time":
      return textOf(input, "seriesId");
    case "stickers.create":
      return textOf(input, "routineId");
    default:
      return undefined;
  }
};

/**
 * Whether the person is offered `다시 보내기` (decisions D28): only for a write the server will take on another try —
 * one too old for it to take (the key is older than the server keeps its answers, or the device's clock is far behind)
 * and one that met the day's limit. Any other refusal comes back with the same reason (a plan item that is gone, a
 * change that does not fit), so there is only `지우기`. None of the `details.reason` the contract gives today (the
 * conflicts of a plan item) changes that: they are all answers about the state of the thing, not about the time.
 */
export const canSendAgain = (row: Pick<RejectedRow, "code">): boolean =>
  row.code === EXPIRED_CODE || row.code === DAILY_LIMIT_CODE;

/** The members of a plan's change and the word each is said by (`시간 바꾸기`). */
const CHANGED: ReadonlyArray<readonly [string, Say]> = [
  ["title", m.rejected_changed_title],
  ["on", m.rejected_changed_day],
  ["when", m.rejected_changed_time],
  ["memo", m.rejected_changed_memo],
  ["category", m.rejected_changed_category],
  ["place", m.rejected_changed_place],
];

/** What a change of a plan was going to change, said as the person did it (`시간 바꾸기`); none for any other write. */
export const changeOfRecord = (
  row: Pick<RejectedRow, "operation" | "input">,
): string | undefined => {
  if (row.operation !== "plan-items.update") return undefined;
  const input = fieldsOf(row.input);
  const what = CHANGED.filter(([member]) => Object.hasOwn(input, member)).map(([, say]) => say());
  return what.length === 0 ? undefined : m.rejected_change({ what: what.join(", ") });
};
