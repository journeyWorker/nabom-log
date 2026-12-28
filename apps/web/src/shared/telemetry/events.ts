/**
 * The tracking plan in code (docs/agents/tracking-plan.md says why, and what each event is for). An event name and a
 * property name are written in this file and nowhere else: a screen asks `track(Event.PlanCreated, { ... })` and the types
 * here say which properties that event has.
 *
 * Naming (Segment's "Object Action" way):
 * - an event is `Object Action`: a noun for the thing, then a verb in the past tense, in Title Case English
 *   (`Plan Created`, `Routine Sticker Added`, `Photo Upload Failed`). It says what happened, not what was pressed;
 * - a property is `snake_case`: a flag is `has_…` or `is_…`, a count `…_count`, a duration `…_ms`, a choice a short
 *   lower-case word (`plan_placement: "someday"`);
 * - no property holds what a person wrote (a title, a note, a line, a diary, a name of a routine or an emotion) or a
 *   photo: only its kind, its size or whether it is there.
 */
export const Event = {
  AppOpened: "App Opened",
  AppUpdated: "App Updated",
  AppUpdateFailed: "App Update Failed",
  AppUpdateInterrupted: "App Update Interrupted",

  UserSignedIn: "User Signed In",
  UserSignedOut: "User Signed Out",
  UserSessionEnded: "User Session Ended",

  PlanCreated: "Plan Created",
  PlanUpdated: "Plan Updated",
  PlanDeleted: "Plan Deleted",
  PlanCompleted: "Plan Completed",
  PlanReopened: "Plan Reopened",
  PlanPostponed: "Plan Postponed",
  PlanMoveReverted: "Plan Move Reverted",
  PlanTimeRecorded: "Plan Time Recorded",
  PlanRepeatCreated: "Plan Repeat Created",
  PlanRepeatEnded: "Plan Repeat Ended",
  PlanOccurrenceSkipped: "Plan Occurrence Skipped",
  TodoPlaced: "Todo Placed",
  TodoAttached: "Todo Attached",
  TodoDetached: "Todo Detached",
  ListReordered: "List Reordered",

  RoutineCreated: "Routine Created",
  RoutineUpdated: "Routine Updated",
  RoutineArchived: "Routine Archived",
  RoutinesReordered: "Routines Reordered",
  RoutineStickerAdded: "Routine Sticker Added",
  RoutineStickerRemoved: "Routine Sticker Removed",
  RoutineRestStarted: "Routine Rest Started",
  RoutineRestEnded: "Routine Rest Ended",
  RoutineRestExtended: "Routine Rest Extended",

  DayMoodChosen: "Day Mood Chosen",
  DayMoodCleared: "Day Mood Cleared",
  DayLineWritten: "Day Line Written",
  DayDiaryWritten: "Day Diary Written",
  DayMemoWritten: "Day Memo Written",
  DayReviewCompleted: "Day Review Completed",
  EmotionCreated: "Emotion Created",
  EmotionUpdated: "Emotion Updated",
  EmotionHidden: "Emotion Hidden",
  EmotionShown: "Emotion Shown",
  EmotionDeleted: "Emotion Deleted",
  EmotionsReordered: "Emotions Reordered",
  PhotoAttached: "Photo Attached",
  PhotoDetached: "Photo Detached",

  SettingChanged: "Setting Changed",
  NotificationsToggled: "Notifications Toggled",
  ExportRequested: "Export Requested",
  ImportApplied: "Import Applied",
  FeedbackSent: "Feedback Sent",
  InviteCreated: "Invite Created",
  InviteDeleted: "Invite Deleted",

  SyncWriteRejected: "Sync Write Rejected",
  PhotoReduceFailed: "Photo Reduce Failed",
  PhotoUploadFailed: "Photo Upload Failed",
  ReadRefreshFailed: "Read Refresh Failed",
  DeviceWriteFailed: "Device Write Failed",
} as const;

export type EventName = (typeof Event)[keyof typeof Event];

/** The kind of thing a plan item is, as the person calls it: `todo`, `plan` or `event`. */
export type ItemKind = "todo" | "plan" | "event";
export type Placement = "date" | "someday";

/** What a write on a plan says of it: the write names only the plan, so whether it is a to-do, a plan or an event is told on `Plan Created` only. */
interface PlanProps {
  readonly is_repeat: boolean;
}

interface FailureProps {
  /** The server's failure code (`ApiError.code`), or `network` when no answer came. */
  readonly error_code: string;
  readonly http_status?: number;
  /** The `meta.requestId` the server answered with: the key to its log line. */
  readonly server_request_id?: string;
}

/** The properties each event carries, besides the super properties (docs/agents/tracking-plan.md). */
export interface EventProps {
  [Event.AppOpened]: { readonly is_installed: boolean };
  [Event.AppUpdated]: { readonly previous_build: string };
  [Event.AppUpdateFailed]: {
    /** What failed: registering the worker, looking for a newer build, or the install of the newer build's worker. */
    readonly failure_stage: "register" | "check" | "install";
    /** `WorkerGivenUp` for an install: the browser does not say why. */
    readonly error_name: string;
    readonly kept_file_count: number | undefined;
  };
  [Event.AppUpdateInterrupted]: {
    readonly install_ms: number;
    readonly kept_file_count: number | undefined;
  };

  [Event.UserSignedIn]: { readonly sign_in_method: "google" };
  [Event.UserSignedOut]: Record<string, never>;
  [Event.UserSessionEnded]: { readonly end_reason: "expired" | "revoked" };

  [Event.PlanCreated]: {
    readonly item_kind: ItemKind;
    readonly plan_category: string;
    readonly plan_placement: Placement;
    readonly has_time: boolean;
    readonly has_place: boolean;
    readonly has_note: boolean;
    readonly has_parent: boolean;
  };
  [Event.PlanUpdated]: PlanProps & { readonly changed_fields: ReadonlyArray<string> };
  [Event.PlanDeleted]: Record<string, never>;
  [Event.PlanCompleted]: PlanProps;
  [Event.PlanReopened]: PlanProps;
  [Event.PlanPostponed]: { readonly is_repeat: boolean; readonly target_placement: Placement };
  [Event.PlanMoveReverted]: { readonly is_repeat: boolean; readonly is_correction: boolean };
  [Event.PlanTimeRecorded]: { readonly is_repeat: boolean };
  [Event.PlanRepeatCreated]: { readonly from_existing: boolean };
  [Event.PlanRepeatEnded]: Record<string, never>;
  [Event.PlanOccurrenceSkipped]: Record<string, never>;
  [Event.TodoPlaced]: { readonly has_time: boolean };
  [Event.TodoAttached]: { readonly parent_kind: "item" | "occurrence" };
  [Event.TodoDetached]: Record<string, never>;
  [Event.ListReordered]: { readonly list_kind: "day" | "someday" | "children" | "upcoming" };

  [Event.RoutineCreated]: { readonly weekday_count: number };
  [Event.RoutineUpdated]: { readonly changed_fields: ReadonlyArray<string> };
  [Event.RoutineArchived]: Record<string, never>;
  [Event.RoutinesReordered]: { readonly routine_count: number };
  [Event.RoutineStickerAdded]: Record<string, never>;
  [Event.RoutineStickerRemoved]: Record<string, never>;
  [Event.RoutineRestStarted]: { readonly routine_count: number; readonly has_end: boolean };
  [Event.RoutineRestEnded]: Record<string, never>;
  [Event.RoutineRestExtended]: Record<string, never>;

  [Event.DayMoodChosen]: Record<string, never>;
  [Event.DayMoodCleared]: Record<string, never>;
  [Event.DayLineWritten]: { readonly is_cleared: boolean; readonly char_count: number };
  [Event.DayDiaryWritten]: { readonly is_cleared: boolean; readonly char_count: number };
  [Event.DayMemoWritten]: { readonly is_cleared: boolean; readonly char_count: number };
  [Event.DayReviewCompleted]: Record<string, never>;
  [Event.EmotionCreated]: Record<string, never>;
  [Event.EmotionUpdated]: { readonly changed_fields: ReadonlyArray<string> };
  [Event.EmotionHidden]: Record<string, never>;
  [Event.EmotionShown]: Record<string, never>;
  [Event.EmotionDeleted]: Record<string, never>;
  [Event.EmotionsReordered]: Record<string, never>;
  [Event.PhotoAttached]: Record<string, never>;
  [Event.PhotoDetached]: Record<string, never>;

  [Event.SettingChanged]: { readonly setting_name: "day_start" | "home_region" };
  [Event.NotificationsToggled]: { readonly is_enabled: boolean };
  [Event.ExportRequested]: Record<string, never>;
  [Event.ImportApplied]: Record<string, never>;
  [Event.FeedbackSent]: { readonly feedback_kind: string };
  [Event.InviteCreated]: Record<string, never>;
  [Event.InviteDeleted]: Record<string, never>;

  [Event.SyncWriteRejected]: FailureProps & { readonly write_operation: string };
  [Event.PhotoReduceFailed]: {
    readonly error_name: string;
    readonly failure_reason: "format" | "size" | "other";
    readonly failure_stage?: string | undefined;
    readonly photo_format?: string | undefined;
    readonly photo_mime?: string | undefined;
    readonly photo_bytes?: number | undefined;
    readonly client_failure_id?: string | undefined;
  };
  [Event.PhotoUploadFailed]: FailureProps;
  [Event.ReadRefreshFailed]: FailureProps & { readonly query_name: string };
  [Event.DeviceWriteFailed]: { readonly write_operation: string; readonly error_name: string };
}

/**
 * What is set once for the whole visit and rides on every event, as super properties: which build and contract this is,
 * how it is opened, how large the screen is, and whether it is the dev Worker's build.
 */
export interface SuperProps {
  readonly app_build: string;
  readonly contract_version: number;
  readonly display_mode: "standalone" | "browser";
  readonly screen_class: "compact" | "medium" | "expanded";
  readonly is_dev: boolean;
}

/** What is known of the person, set on the person and never on an event. */
export interface PersonProps {
  /** Absent from what a device kept before the server was asked for it. */
  readonly email?: string;
  readonly name: string;
  readonly is_operator: boolean;
}
