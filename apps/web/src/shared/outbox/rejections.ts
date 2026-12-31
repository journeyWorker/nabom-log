/**
 * What the server refused, said where it was pressed. A refused write leaves the outbox for the `rejected` table and
 * stays there until the person deletes it or sends it again (`rejected.ts`). The band at the head of the screen counts
 * them and leads to the list of them (`pages/rejected`); each section of a day says its own reasons under itself. Two
 * tables decide it once: the section an operation belongs to, and the sentence a code is.
 */
import type { PlanItemConflictReason } from "@nabom/contract";
import { Predicate } from "effect";
import { useMemo } from "react";
import { m, type Say } from "../i18n/index.ts";
import type { RejectedRow } from "./db.ts";
import { textOfWrite } from "./drafts.ts";
import { useRejectedRows } from "./hooks.ts";

/** The places of a day that a write can come from; the photos and the diary are one section on screen, 사진 & 일기. */
export type Section = "mood" | "line" | "routine" | "photos" | "diary" | "memo" | "schedule";

const BY_OPERATION: Readonly<Record<string, Section>> = {
  "days.mood": "mood",
  "days.clear-mood": "mood",
  "days.line": "line",
  "days.diary": "diary",
  "days.memo": "memo",
};

const BY_GROUP: Readonly<Record<string, Section>> = {
  emotions: "mood",
  photos: "photos",
  routines: "routine",
  stickers: "routine",
  "rest-periods": "routine",
  "plan-items": "schedule",
  "plan-series": "schedule",
  occurrences: "schedule",
};

/** The section of a day an operation is a write of; none for a write that is no part of a day (feedback, invites). */
export const sectionOf = (operation: string): Section | undefined => {
  if (Object.hasOwn(BY_OPERATION, operation)) return BY_OPERATION[operation];
  const group = operation.split(".")[0] ?? "";
  return Object.hasOwn(BY_GROUP, group) ? BY_GROUP[group] : undefined;
};

/** The day a refused write named, when it names one (a mood, a line, a diary, a memo, a photo put on a day, a sticker). */
export const dayOf = (row: Pick<RejectedRow, "operation" | "input">): string | undefined => {
  const { input } = row;
  const named = (key: string): string | undefined =>
    Predicate.hasProperty(input, key) && typeof input[key] === "string" ? input[key] : undefined;
  switch (row.operation) {
    case "days.mood":
    case "days.clear-mood":
    case "days.line":
    case "days.diary":
    case "days.memo":
      return named("id");
    case "photos.attach":
      return named("day");
    case "stickers.create":
      return named("on");
    default:
      return undefined;
  }
};

const REASONS: Readonly<Record<string, Say>> = {
  PLAN_ITEM_NOT_FOUND: m.errors_gone,
  PLAN_ITEM_CONFLICT: m.errors_item_conflict,
  PLAN_SERIES_NOT_FOUND: m.errors_series_gone,
  PLAN_SERIES_CONFLICT: m.errors_series_conflict,
  INPUT_INVALID: m.errors_invalid,
  EMOTION_NOT_FOUND: m.record_rejected_emotion_missing,
  EMOTION_CONFLICT: m.record_rejected_emotion_conflict,
  PHOTO_NOT_FOUND: m.record_rejected_photo_missing,
  PHOTO_CONFLICT: m.record_rejected_photo_conflict,
  PHOTO_INVALID: m.record_rejected_photo_invalid,
  PHOTO_TOO_LARGE: m.record_rejected_photo_too_large,
  ROUTINE_CONFLICT: m.routine_rejected_routine,
  ROUTINE_NOT_FOUND: m.routine_rejected_routine_gone,
  STICKER_CONFLICT: m.routine_rejected_sticker,
  STICKER_NOT_FOUND: m.routine_rejected_sticker_gone,
  REST_PERIOD_CONFLICT: m.routine_rejected_rest,
  REST_PERIOD_NOT_FOUND: m.routine_rejected_rest_gone,
  OPERATION_EXPIRED: m.rejected_expired,
  DEVICE_UNREADABLE: m.rejected_unreadable,
  FEEDBACK_COUNT_TOO_LARGE: m.rejected_daily_limit,
  OPERATION_REUSED: m.rejected_reused,
  ACCESS_DENIED: m.rejected_operator_only,
  INVITE_CONFLICT: m.rejected_invite_exists,
  INVITE_NOT_FOUND: m.rejected_invite_gone,
};

const CONFLICT_REASONS: Readonly<Record<PlanItemConflictReason, Say>> = {
  exists: m.errors_conflict_exists,
  moved: m.errors_conflict_moved,
  done: m.errors_conflict_done,
  "not-moved": m.errors_conflict_not_moved,
  "chain-done": m.errors_conflict_chain_done,
  "chain-ended": m.errors_conflict_chain_ended,
  "date-locked": m.errors_conflict_date_locked,
};

const isConflictReason = (reason: string): reason is PlanItemConflictReason =>
  Object.hasOwn(CONFLICT_REASONS, reason);

/** A plan item conflict says why, and the sentence follows the reason; any other code has one sentence. */
const reasonKey = (code: string, row: Pick<RejectedRow, "operation" | "reason" | "field">): Say => {
  // a plan that was postponed, or came from a postponement, does not become a repeat; one over several days neither
  if (row.operation === "plan-items.repeat") {
    if (code === "PLAN_ITEM_CONFLICT" && row.reason === "moved") return m.errors_repeat_moved;
    if (code === "INPUT_INVALID" && row.field === "/id") return m.errors_repeat_span;
  }
  if (code === "PLAN_ITEM_CONFLICT" && row.reason !== undefined && isConflictReason(row.reason))
    return CONFLICT_REASONS[row.reason];
  // a time that ends before it starts and a last day that is not after the first say which (the field the server named)
  if (code === "INPUT_INVALID" && row.field === "/when/end") return m.errors_invalid_end;
  if (code === "INPUT_INVALID" && row.field === "/when/to") return m.errors_invalid_span;
  if (code === "INPUT_INVALID") {
    // the field of a refusal names what it is about; the time a plan really took is the one write whose `/id` and `/end` are
    if (row.operation.endsWith("record-time") && row.field === "/end") return m.errors_invalid_end;
    if (row.operation.endsWith("record-time") && row.field === "/id") return m.errors_record_time;
    if (row.field === "/parent") return m.errors_parent;
    if (row.field === "/category") return m.errors_category;
    if (row.field === "/when") return m.errors_someday_when;
    if (row.field?.startsWith("/place")) return m.errors_place;
    if (row.field === "/newId") return m.errors_not_saved;
  }
  // the key of a write is made from the device's clock: the server cannot read it when that clock is far ahead
  if (code === "INPUT_INVALID" && row.field === "Idempotency-Key") return m.rejected_clock;
  // a photo has no date, title or memo of its own to look at: a day that has not come by the server's clock is the
  // device's clock, and anything else is the photo that is not taken
  if (code === "INPUT_INVALID" && row.operation === "photos.attach")
    return row.field === "/day" ? m.rejected_clock : m.record_rejected_photo_invalid;
  return REASONS[code] ?? m.errors_conflict;
};

/** The sentence of a refused write, as a section says it. A line or a diary is not turned back: the text is still on the device. */
export const reasonOf = (row: RejectedRow): string => {
  const section = sectionOf(row.operation);
  return section === "line" || section === "diary" || section === "memo"
    ? m.record_rejected_text()
    : reasonKey(row.code, row)();
};

/**
 * The sentence of a refused write on the list of them: the cause and what to do next. A line or a diary names its
 * cause too, and says its text can be copied before the record goes; a write the server will take again says so.
 */
export const fullReasonOf = (row: RejectedRow): string => {
  const section = sectionOf(row.operation);
  const isText =
    section === "line" ||
    section === "diary" ||
    section === "memo" ||
    row.operation === "feedback-reports.create";
  if (!isText || row.code === "OPERATION_EXPIRED" || row.code === "FEEDBACK_COUNT_TOO_LARGE")
    return reasonKey(row.code, row)();
  return (row.code === "INPUT_INVALID" ? m.rejected_text_invalid : m.rejected_text_refused)();
};

/**
 * The reasons a section of a day says under itself: those of its refused writes that are not of another day. A text
 * says its reason only while the field still holds the text that was refused; once it is changed the reason is gone.
 */
export const refusalsAt = (
  rows: ReadonlyArray<RejectedRow>,
  section: Section,
  day: string,
  text?: string,
): ReadonlyArray<string> => [
  ...new Set(
    rows
      .filter((row) => {
        if (sectionOf(row.operation) !== section) return false;
        const named = dayOf(row);
        if (named !== undefined && named !== day) return false;
        return text === undefined || textOfWrite(row)?.text === text;
      })
      .map(reasonOf),
  ),
];

export const useRefusalsAt = (
  owner: string | undefined,
  section: Section,
  day: string,
  text?: string,
): ReadonlyArray<string> => {
  const rows = useRejectedRows(owner);
  return useMemo(() => refusalsAt(rows, section, day, text), [rows, section, day, text]);
};
