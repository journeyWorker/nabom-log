/**
 * What each write the person makes tells the tracking plan, said once for every write the web sends (a write added to
 * the web and missing here does not compile). The event is made when the write is put on the device (the person's
 * doing, whether or not there is a connection); a write refused later is `Sync Write Rejected`. A `null` is a write
 * whose event is made where the person's meaning is known (`use-schedule-actions.ts` says whether a move is a
 * postponement or a to-do put on a day) or a write the person does not make.
 *
 * Only the shape of an input is read, never what the person wrote: a title or a note is `has_note`, a diary is its length.
 */
import { kindOf, listOf, type Category } from "@nabom/domain";
import type { ApiError } from "../api/errors.ts";
import type { WriteInput, WriteName } from "../api/operations.ts";
import { Event, type ItemKind } from "./events.ts";
import { telemetry, type Telemetry } from "./telemetry.ts";

export type Handlers = { readonly [Name in WriteName]: ((input: WriteInput<Name>) => void) | null };

/** The names of the fields a change sets, in the order the input has them: `id` and the day it was pressed are not changes. */
const changedFields = (input: object): ReadonlyArray<string> =>
  Object.keys(input).filter((key) => key !== "id" && key !== "today");

const itemKindOf = (category: Category | undefined): ItemKind =>
  category === undefined ? "plan" : kindOf(category);

const textLength = (text: string): number => Array.from(text.trim()).length;

/** What each write tells, said through `track` (the app's own, or a test's). */
export const handlersOf = (track: Telemetry["track"]): Handlers => ({
  "plan-items.create": (input) =>
    track(Event.PlanCreated, {
      item_kind: itemKindOf(input.category),
      plan_category: input.category ?? "appointment",
      plan_placement: input.placement.kind,
      has_time: input.when?.kind === "timed",
      has_place: input.place !== undefined,
      has_note: input.memo !== undefined,
      has_parent: input.parent !== undefined,
    }),
  "plan-items.update": (input) =>
    track(Event.PlanUpdated, { is_repeat: false, changed_fields: changedFields(input) }),
  "plan-items.delete": () => track(Event.PlanDeleted, {}),
  "plan-items.complete": () => track(Event.PlanCompleted, { is_repeat: false }),
  "plan-items.reopen": () => track(Event.PlanReopened, { is_repeat: false }),
  "plan-items.move": null,
  "plan-items.revert-move": (input) =>
    track(Event.PlanMoveReverted, { is_repeat: false, is_correction: input.correction === true }),
  "plan-items.repeat": () => track(Event.PlanRepeatCreated, { from_existing: true }),
  "plan-items.record-time": () => track(Event.PlanTimeRecorded, { is_repeat: false }),
  "plan-items.attach": (input) => track(Event.TodoAttached, { parent_kind: input.parent.kind }),
  "plan-items.detach": () => track(Event.TodoDetached, {}),
  "plan-series.create": () => track(Event.PlanRepeatCreated, { from_existing: false }),
  "plan-series.delete": () => track(Event.PlanRepeatEnded, {}),
  "occurrences.complete": () => track(Event.PlanCompleted, { is_repeat: true }),
  "occurrences.reopen": () => track(Event.PlanReopened, { is_repeat: true }),
  "occurrences.exclude": () => track(Event.PlanOccurrenceSkipped, {}),
  "occurrences.move": null,
  "occurrences.revert-move": (input) =>
    track(Event.PlanMoveReverted, { is_repeat: true, is_correction: input.correction === true }),
  "occurrences.record-time": () => track(Event.PlanTimeRecorded, { is_repeat: true }),
  "list-orders.reorder": (input) =>
    track(Event.ListReordered, { list_kind: listOf(input.list)?.kind ?? "day" }),

  // a report sent straight to the server is told by the feedback form; one kept on the device is told here
  "feedback-reports.create": (input) => track(Event.FeedbackSent, { feedback_kind: input.kind }),
  "invites.create": () => track(Event.InviteCreated, {}),
  "invites.delete": () => track(Event.InviteDeleted, {}),

  "routines.create": (input) => track(Event.RoutineCreated, { weekday_count: input.days.length }),
  "routines.update": (input) =>
    track(Event.RoutineUpdated, { changed_fields: changedFields(input) }),
  "routines.archive": () => track(Event.RoutineArchived, {}),
  "routines.reorder": (input) =>
    track(Event.RoutinesReordered, { routine_count: input.order.length }),
  "stickers.create": () => track(Event.RoutineStickerAdded, {}),
  "stickers.delete": () => track(Event.RoutineStickerRemoved, {}),
  "rest-periods.create": (input) =>
    track(Event.RoutineRestStarted, {
      routine_count: input.routines.length,
      has_end: input.to !== undefined,
    }),
  "rest-periods.end": () => track(Event.RoutineRestEnded, {}),
  "rest-periods.extend": () => track(Event.RoutineRestExtended, {}),

  "days.mood": () => track(Event.DayMoodChosen, {}),
  "days.clear-mood": () => track(Event.DayMoodCleared, {}),
  "days.line": (input) =>
    track(Event.DayLineWritten, {
      is_cleared: input.text.trim() === "",
      char_count: textLength(input.text),
    }),
  "days.diary": (input) =>
    track(Event.DayDiaryWritten, {
      is_cleared: input.text.trim() === "",
      char_count: textLength(input.text),
    }),
  "days.memo": (input) =>
    track(Event.DayMemoWritten, {
      is_cleared: input.text.trim() === "",
      char_count: textLength(input.text),
    }),
  "emotions.create": () => track(Event.EmotionCreated, {}),
  "emotions.update": (input) =>
    track(Event.EmotionUpdated, { changed_fields: changedFields(input) }),
  "emotions.hide": () => track(Event.EmotionHidden, {}),
  "emotions.show": () => track(Event.EmotionShown, {}),
  "emotions.delete": () => track(Event.EmotionDeleted, {}),
  "emotions.reorder": () => track(Event.EmotionsReordered, {}),
  "photos.attach": () => track(Event.PhotoAttached, {}),
  "photos.detach": () => track(Event.PhotoDetached, {}),
});

const HANDLERS = handlersOf(telemetry.track);

/** A write the person made, put on the device: its event, if it has one. */
export const trackWrite = <Name extends WriteName>(
  operation: Name,
  input: WriteInput<Name>,
): void => {
  const handler: ((input: WriteInput<Name>) => void) | null = HANDLERS[operation];
  handler?.(input);
};

/** The server refused a write the device had kept: what it was and why, never what it held. */
export const trackRejection = (operation: string, error: ApiError): void =>
  telemetry.track(Event.SyncWriteRejected, {
    write_operation: operation,
    error_code: error.code,
    http_status: error.status,
    server_request_id: error.requestId,
  });
