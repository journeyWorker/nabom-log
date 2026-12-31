/**
 * The operations of the contract the web sends, by name. The inputs are the contract's own types; what a read answers is
 * checked with the contract's output Schema; the path and the body follow its routes (ADR 0003). The outbox stores a
 * name and an input and finds the operation in {@link WRITE_OPERATIONS}.
 */
import { FeedbackReport, Invite, ListOrder, Occurrence, PlanItem, Whoami } from "@nabom/contract";
import type {
  AttachPlanItem,
  CompleteOccurrence,
  CompletePlanItem,
  EndPlanSeries,
  ExpandInput,
  InviteRef,
  MoveOccurrence,
  MovePlanItem,
  NewFeedbackReport,
  NewInvite,
  NewPlanItem,
  NewPlanSeries,
  OccurrenceRef,
  PlanItemChange,
  PlanItemRef,
  RecordOccurrenceTime,
  RecordTime,
  ReorderList,
  RepeatPlanItem,
  RevertMove,
  RevertOccurrenceMove,
} from "@nabom/contract";
import {
  asText,
  pageOf,
  read,
  write,
  type ListInput,
  type Members,
  type Page,
  type WriteOperation,
} from "./operation.ts";
import { RECORD_WRITES } from "./operations-record.ts";
import { ROUTINE_WRITES } from "./operations-routine.ts";

const item = (input: Members<{ readonly id: string }>): string =>
  `/v1/plan-items/${asText(input.id)}`;
const occurrence = (input: Members<{ readonly seriesId: string; readonly date: string }>): string =>
  `/v1/plan-series/${asText(input.seriesId)}/occurrences/${asText(input.date)}`;

export const whoami = read<void, Whoami>("whoami", "GET", () => "/v1/whoami", Whoami);

export const planItemsList = read<ListInput, Page<PlanItem>>(
  "plan-items.list",
  "QUERY",
  () => "/v1/plan-items",
  pageOf(PlanItem),
);
export const planSeriesExpand = read<ExpandInput, Page<Occurrence>>(
  "plan-series.expand",
  "QUERY",
  () => "/v1/plan-series/expand",
  pageOf(Occurrence),
  ({ from, to }) => ({ from, to }),
);
/** The orders a person gave the lists of the schedule (D100), by the list's name (`list-order.ts` of the plan items). */
export const listOrdersList = read<ListInput, Page<ListOrder>>(
  "list-orders.list",
  "QUERY",
  () => "/v1/list-orders",
  pageOf(ListOrder),
);
export const invitesList = read<ListInput, Page<Invite>>(
  "invites.list",
  "GET",
  () => "/v1/invites",
  pageOf(Invite),
);

export const feedbackReportsList = read<ListInput, Page<FeedbackReport>>(
  "feedback-reports.list",
  "GET",
  () => "/v1/feedback-reports",
  pageOf(FeedbackReport),
);

const planItemsCreate = write<NewPlanItem>(
  "plan-items.create",
  "POST",
  () => "/v1/plan-items",
  (i) => i,
);
/** The change is the body, whole: the title, the category, the day (`placement` with `today`), the time, the note, the place and the outdoor mark. */
const planItemsUpdate = write<PlanItemChange>(
  "plan-items.update",
  "PATCH",
  item,
  ({ id: _id, ...change }) => change,
);
const planItemsDelete = write<PlanItemRef>("plan-items.delete", "DELETE", item);
/**
 * What the screen knew of a plan when it pressed a write on it. Only the overlay reads it, never the server: a plan on the
 * someday list is in no day's read and in no plan's group, so a write that puts it on a day, hangs it or lets it go could
 * not draw the plan where it goes without it.
 */
export interface PressedOn {
  readonly seen?: PlanItem;
}

const planItemsComplete = write<CompletePlanItem & PressedOn>(
  "plan-items.complete",
  "POST",
  (i) => `${item(i)}/complete`,
  ({ today }) => ({ today }),
);
const planItemsReopen = write<PlanItemRef>("plan-items.reopen", "POST", (i) => `${item(i)}/reopen`);
const planItemsMove = write<MovePlanItem & PressedOn>(
  "plan-items.move",
  "POST",
  (i) => `${item(i)}/move`,
  // `when` is the time on the day it is put on
  ({ newId, to, when, today }) => ({ newId, to, ...(when === undefined ? {} : { when }), today }),
);
const planItemsRecordTime = write<RecordTime>(
  "plan-items.record-time",
  "POST",
  (i) => `${item(i)}/record-time`,
  ({ start, end }) => ({ start, end }),
);
const planItemsAttach = write<AttachPlanItem & PressedOn>(
  "plan-items.attach",
  "POST",
  (i) => `${item(i)}/attach`,
  ({ parent }) => ({ parent }),
);
const planItemsDetach = write<PlanItemRef & PressedOn>(
  "plan-items.detach",
  "POST",
  (i) => `${item(i)}/detach`,
);
const planItemsRevertMove = write<RevertMove>(
  "plan-items.revert-move",
  "POST",
  (i) => `${item(i)}/revert-move`,
  ({ correction }) => ({ correction }),
);

/** A plan on one day becomes the first occurrence of a repeat, in one write the server decides whole (`repeat-item`). */
const planItemsRepeat = write<RepeatPlanItem>(
  "plan-items.repeat",
  "POST",
  (i) => `${item(i)}/repeat`,
  ({ seriesId, rrule }) => ({ seriesId, rrule }),
);

const planSeriesCreate = write<NewPlanSeries>(
  "plan-series.create",
  "POST",
  () => "/v1/plan-series",
  (i) => i,
);
const planSeriesDelete = write<EndPlanSeries>(
  "plan-series.delete",
  "DELETE",
  (i) => `/v1/plan-series/${asText(i.id)}`,
  ({ today }) => ({ today }),
);

const occurrencesComplete = write<CompleteOccurrence>(
  "occurrences.complete",
  "POST",
  (i) => `${occurrence(i)}/complete`,
  ({ today }) => ({ today }),
);
const occurrencesReopen = write<OccurrenceRef>(
  "occurrences.reopen",
  "POST",
  (i) => `${occurrence(i)}/reopen`,
);
const occurrencesExclude = write<OccurrenceRef>(
  "occurrences.exclude",
  "POST",
  (i) => `${occurrence(i)}/exclude`,
);
const occurrencesRecordTime = write<RecordOccurrenceTime>(
  "occurrences.record-time",
  "POST",
  (i) => `${occurrence(i)}/record-time`,
  ({ start, end }) => ({ start, end }),
);
const occurrencesMove = write<MoveOccurrence>(
  "occurrences.move",
  "POST",
  (i) => `${occurrence(i)}/move`,
  ({ newId, to, today }) => ({ newId, to, today }),
);
const occurrencesRevertMove = write<RevertOccurrenceMove>(
  "occurrences.revert-move",
  "POST",
  (i) => `${occurrence(i)}/revert-move`,
  ({ correction }) => ({ correction }),
);

const feedbackReportsCreate = write<NewFeedbackReport>(
  "feedback-reports.create",
  "POST",
  () => "/v1/feedback-reports",
  (i) => i,
);

const invitesCreate = write<NewInvite>(
  "invites.create",
  "POST",
  () => "/v1/invites",
  (i) => i,
);
const listOrdersReorder = write<ReorderList>(
  "list-orders.reorder",
  "POST",
  () => "/v1/list-orders/reorder",
  (i) => i,
);
const invitesDelete = write<InviteRef>(
  "invites.delete",
  "DELETE",
  (i) => `/v1/invites/${asText(i.id)}`,
);

const WRITES = {
  "plan-items.create": planItemsCreate,
  "plan-items.update": planItemsUpdate,
  "plan-items.delete": planItemsDelete,
  "plan-items.complete": planItemsComplete,
  "plan-items.reopen": planItemsReopen,
  "plan-items.move": planItemsMove,
  "plan-items.revert-move": planItemsRevertMove,
  "plan-items.repeat": planItemsRepeat,
  "plan-items.record-time": planItemsRecordTime,
  "plan-items.attach": planItemsAttach,
  "plan-items.detach": planItemsDetach,
  "plan-series.create": planSeriesCreate,
  "plan-series.delete": planSeriesDelete,
  "occurrences.complete": occurrencesComplete,
  "occurrences.reopen": occurrencesReopen,
  "occurrences.exclude": occurrencesExclude,
  "occurrences.move": occurrencesMove,
  "occurrences.revert-move": occurrencesRevertMove,
  "occurrences.record-time": occurrencesRecordTime,
  "list-orders.reorder": listOrdersReorder,
  "feedback-reports.create": feedbackReportsCreate,
  "invites.create": invitesCreate,
  "invites.delete": invitesDelete,
  ...ROUTINE_WRITES,
  ...RECORD_WRITES,
} as const;

export type WriteName = keyof typeof WRITES;
export type WriteInput<Name extends WriteName> =
  (typeof WRITES)[Name] extends WriteOperation<infer In> ? In : never;

/**
 * Every write operation by name: the outbox stores a name and an input and finds the operation here. Typed by name, so
 * the operation of `Name` is known to take the input of `Name`.
 */
export const WRITE_OPERATIONS: {
  readonly [Name in WriteName]: WriteOperation<WriteInput<Name>>;
} = WRITES;

const isWriteName = (name: string): name is WriteName => Object.hasOwn(WRITES, name);

/** The operation a kept row names, to send what the row holds; none for a name this build does not know. */
export const operationOf = (name: string): WriteOperation<object> | undefined =>
  isWriteName(name) ? WRITE_OPERATIONS[name] : undefined;
