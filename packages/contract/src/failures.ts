import { defineError } from "@journeykit/atip";
import {
  InputInvalid,
  OperationExpired,
  OperationReused,
  StoreFailed,
  StoreUnavailable,
} from "@nabom/kernel";
import { Match, Schema } from "effect";
import {
  AccessDenied,
  AuthExpired,
  AuthRequired,
  ClientUnsupported,
  EmotionConflict,
  EmotionNotFound,
  ExportNotFound,
  FeedbackCountTooLarge,
  FeedbackUnavailable,
  TokenNotFound,
  TokenConflict,
  ImportConflict,
  ImportInvalid,
  ImportNotFound,
  ImportTooLarge,
  InviteConflict,
  InviteNotFound,
  MemberDenied,
  PlanItemConflict,
  PlanItemNotFound,
  PlanSeriesConflict,
  PhotoConflict,
  PhotoInvalid,
  PhotoNotFound,
  PhotoTooLarge,
  PlanSeriesNotFound,
  RestPeriodConflict,
  RestPeriodNotFound,
  RoutineConflict,
  RoutineNotFound,
  StickerConflict,
  StickerNotFound,
} from "./errors.ts";

/** A read's query that the collection's registry does not allow. `field` is the JSON pointer of the problem. */
export class QueryInvalid extends Schema.TaggedError<QueryInvalid>()("QueryInvalid", {
  message: Schema.String,
  field: Schema.String,
  expected: Schema.optionalKey(Schema.Array(Schema.String)),
}) {}

/** No route of the API matches the request's path. */
export class RouteNotFound extends Schema.TaggedError<RouteNotFound>()("RouteNotFound", {
  message: Schema.String,
}) {}

/** The request body is in a form the route does not read. */
export class MediaUnsupported extends Schema.TaggedError<MediaUnsupported>()("MediaUnsupported", {
  message: Schema.String,
  expected: Schema.Array(Schema.String),
}) {}

/** The three codes of atip's core that the API uses, then the codes of this product, in one table. */
export const InputInvalidCode = defineError({
  code: "INPUT_INVALID",
  exit: 2,
  retryable: false,
  meaning:
    "The input is not one the operation reads: a key in the wrong form, one made too far ahead, a wrong field",
  fix: "Read the field named in the error and send the input the operation's schema describes",
  carriers: [InputInvalid],
});

export const OperationReusedCode = defineError({
  code: "OPERATION_REUSED",
  exit: 2,
  retryable: false,
  meaning: "This idempotency key was already used for a different input",
  fix: "Make a new key for a new command; send the same input again only with the same key",
  carriers: [OperationReused],
});

export const OperationExpiredCode = defineError({
  code: "OPERATION_EXPIRED",
  meaning:
    "The key is older than its record is kept, and no record is left: the command is not run again",
  fix: "Make the command again with a new key",
  carriers: [OperationExpired],
});

export const QueryInvalidCode = defineError({
  code: "QUERY_INVALID",
  meaning:
    "The read's conditions use a field, an operator or a value the collection does not allow",
  fix: "Use only the fields and operators named in the error's expected list",
  carriers: [QueryInvalid],
});

export const RouteNotFoundCode = defineError({
  code: "ROUTE_NOT_FOUND",
  meaning: "No route of the API has this path",
  fix: "List the commands: nabom schema --json; the routes are in docs/api/operations.json",
  carriers: [RouteNotFound],
});

export const MediaUnsupportedCode = defineError({
  code: "MEDIA_UNSUPPORTED",
  meaning: "The request body is in a form the route does not read",
  fix: "Send application/json",
  carriers: [MediaUnsupported],
});

export const StoreUnavailableCode = defineError({
  code: "STORE_UNAVAILABLE",
  meaning: "The store did not take the write within its retries; nothing was written",
  fix: "Send the same command with the same key again after a moment",
  carriers: [StoreUnavailable],
});

export const StoreFailedCode = defineError({
  code: "STORE_FAILED",
  retryable: true,
  meaning: "The store failed and whether the write happened is not known",
  fix: "Send the same command with the same key again: it is applied once",
  carriers: [StoreFailed],
});

export const AuthRequiredCode = defineError({
  code: "AUTH_REQUIRED",
  meaning: "The request carries no login",
  fix: "Sign in with Google, then send the request again",
  carriers: [AuthRequired],
});

export const AuthExpiredCode = defineError({
  code: "AUTH_EXPIRED",
  meaning: "The login of the request is no longer valid",
  fix: "Sign in with Google again; what was written on this device is kept and goes up after that",
  carriers: [AuthExpired],
});

export const MemberDeniedCode = defineError({
  code: "MEMBER_DENIED",
  meaning:
    "The account is signed in but has no invite: it was never invited or the invite was cancelled",
  fix: "Ask the operator to invite this email again; what was written on this device is kept",
  carriers: [MemberDenied],
});

export const AccessDeniedCode = defineError({
  code: "ACCESS_DENIED",
  meaning: "Only an operator may do this",
  fix: "Ask an operator",
  carriers: [AccessDenied],
});

export const InviteNotFoundCode = defineError({
  code: "INVITE_NOT_FOUND",
  meaning: "No invite has this id",
  fix: "List the invites: nabom invite list --json",
  carriers: [InviteNotFound],
});

export const InviteConflictCode = defineError({
  code: "INVITE_CONFLICT",
  meaning: "The email is already invited, or the id is another invite's",
  fix: "Leave it as it is, or use another id",
  carriers: [InviteConflict],
});

export const PlanItemNotFoundCode = defineError({
  code: "PLAN_ITEM_NOT_FOUND",
  meaning: "No plan item of yours has this id: it was never written or it was discarded",
  fix: "Read the month again: nabom plan-item list --json",
  carriers: [PlanItemNotFound],
});

export const PlanItemConflictCode = defineError({
  code: "PLAN_ITEM_CONFLICT",
  meaning: "A plan item with this id is already written",
  fix: "Use a new id for a new plan item",
  carriers: [PlanItemConflict],
});

export const PlanSeriesNotFoundCode = defineError({
  code: "PLAN_SERIES_NOT_FOUND",
  meaning: "No repeat of yours has this id, or it makes no occurrence on that day",
  fix: "Read the month again: nabom plan-series list --json",
  carriers: [PlanSeriesNotFound],
});

export const PlanSeriesConflictCode = defineError({
  code: "PLAN_SERIES_CONFLICT",
  meaning: "A repeat with this id is already written",
  fix: "Use a new id for a new repeat",
  carriers: [PlanSeriesConflict],
});

export const RoutineNotFoundCode = defineError({
  code: "ROUTINE_NOT_FOUND",
  meaning: "No routine of yours has this id",
  fix: "Read the routines again: nabom routine list --json",
  carriers: [RoutineNotFound],
});

export const RoutineConflictCode = defineError({
  code: "ROUTINE_CONFLICT",
  meaning:
    "The routine is archived, already written, or the change would leave a sticker on a day it no longer covers",
  fix: "Leave it as it is; to use an archived routine again, make a new one",
  carriers: [RoutineConflict],
});

export const RestPeriodNotFoundCode = defineError({
  code: "REST_PERIOD_NOT_FOUND",
  meaning: "No rest period of yours has this id",
  fix: "Read the rest periods again",
  carriers: [RestPeriodNotFound],
});

export const RestPeriodConflictCode = defineError({
  code: "REST_PERIOD_CONFLICT",
  meaning:
    "The days off would include a day that already has a sticker, or the rest period cannot be ended or extended",
  fix: "Take the sticker off first, or choose other days",
  carriers: [RestPeriodConflict],
});

export const StickerNotFoundCode = defineError({
  code: "STICKER_NOT_FOUND",
  meaning: "No sticker of yours has this id",
  fix: "Read the stickers again",
  carriers: [StickerNotFound],
});

export const StickerConflictCode = defineError({
  code: "STICKER_CONFLICT",
  meaning: "The routine already has a sticker on that day",
  fix: "One sticker a day for a routine: take it off to change it",
  carriers: [StickerConflict],
});

export const ClientUnsupportedCode = defineError({
  code: "CLIENT_UNSUPPORTED",
  meaning: "The app that sent this is a version the server no longer reads",
  fix: "Open the app again to get the new version; what was written on this device is kept",
  carriers: [ClientUnsupported],
});

export const InternalCode = defineError({
  code: "INTERNAL",
  exit: 1,
  retryable: false,
  meaning: "A bug in the service; its cause is in the logs, not in the answer",
  fix: "Report it with the request id",
  carriers: [],
});

export const EmotionNotFoundCode = defineError({
  code: "EMOTION_NOT_FOUND",
  meaning: "No emotion of yours has this id",
  fix: "Read the emotions again: nabom emotion list --json",
  carriers: [EmotionNotFound],
});

export const EmotionConflictCode = defineError({
  code: "EMOTION_CONFLICT",
  meaning:
    "The emotion is hidden (it cannot be chosen) or an emotion with this id is already written",
  fix: "Show the emotion again to choose it, or choose another",
  carriers: [EmotionConflict],
});

export const PhotoNotFoundCode = defineError({
  code: "PHOTO_NOT_FOUND",
  meaning: "No photo of yours has this id (another person's is the same answer)",
  fix: "Upload the photo first, then attach it",
  carriers: [PhotoNotFound],
});

export const PhotoConflictCode = defineError({
  code: "PHOTO_CONFLICT",
  meaning: "The photo is on another day, or a different file was already uploaded under this id",
  fix: "Detach it from its day first, or upload under a new id",
  carriers: [PhotoConflict],
});

export const PhotoInvalidCode = defineError({
  code: "PHOTO_INVALID",
  meaning: "The file is not a JPEG without metadata: it carries Exif, XMP or IPTC",
  fix: "Re-encode the photo on the device (canvas to JPEG) and send it again",
  carriers: [PhotoInvalid],
});

export const PhotoTooLargeCode = defineError({
  code: "PHOTO_TOO_LARGE",
  meaning: "The photo is larger than 3 MB, or its thumbnail than 512 KB",
  fix: "Reduce it to 2048 px on the long side and send it again",
  carriers: [PhotoTooLarge],
});

export const TokenNotFoundCode = defineError({
  code: "TOKEN_NOT_FOUND",
  meaning: "No token of yours has this id: it was never made or it is already revoked",
  fix: "List your tokens in the settings of the app",
  carriers: [TokenNotFound],
});

export const TokenConflictCode = defineError({
  code: "TOKEN_CONFLICT",
  meaning: "You already have five tokens, or the id is another token's",
  fix: "Revoke a token you no longer use, then make the new one",
  carriers: [TokenConflict],
});

export const ExportNotFoundCode = defineError({
  code: "EXPORT_NOT_FOUND",
  meaning: "No export of yours has this id, or it has expired",
  fix: "Ask for the export again",
  carriers: [ExportNotFound],
});

export const ImportNotFoundCode = defineError({
  code: "IMPORT_NOT_FOUND",
  meaning: "No file of yours has this id, or its preview was closed or has expired",
  fix: "Choose the file again",
  carriers: [ImportNotFound],
});

export const ImportInvalidCode = defineError({
  code: "IMPORT_INVALID",
  meaning:
    "The file is not a bundle this app restores: another format or version, or it does not read",
  fix: "Choose another file; nothing was stored",
  carriers: [ImportInvalid],
});

export const ImportTooLargeCode = defineError({
  code: "IMPORT_TOO_LARGE",
  meaning: "The file is larger than a preview reads in one request",
  fix: "Choose a smaller file",
  carriers: [ImportTooLarge],
});

export const ImportConflictCode = defineError({
  code: "IMPORT_CONFLICT",
  meaning:
    "The restore cannot go on: the confirmation number differs, another restore is under way, or the preview was closed",
  fix: "Read the preview again, or wait for the restore under way",
  carriers: [ImportConflict],
});

export const FeedbackCountTooLargeCode = defineError({
  code: "FEEDBACK_COUNT_TOO_LARGE",
  meaning: "You sent more than 100 reports today (your day ends at midnight of your time zone)",
  fix: "Keep the text and send it again tomorrow; sending it again today is refused the same way",
  carriers: [FeedbackCountTooLarge],
});

export const FeedbackUnavailableCode = defineError({
  code: "FEEDBACK_UNAVAILABLE",
  meaning: "The server cannot take a report right now",
  fix: "Send the same report again after a moment",
  carriers: [FeedbackUnavailable],
});

export const FAILURE_CODES = [
  InputInvalidCode,
  OperationReusedCode,
  OperationExpiredCode,
  QueryInvalidCode,
  RouteNotFoundCode,
  MediaUnsupportedCode,
  StoreUnavailableCode,
  StoreFailedCode,
  AuthRequiredCode,
  AuthExpiredCode,
  MemberDeniedCode,
  AccessDeniedCode,
  InviteNotFoundCode,
  InviteConflictCode,
  PlanItemNotFoundCode,
  PlanItemConflictCode,
  PlanSeriesNotFoundCode,
  PlanSeriesConflictCode,
  RoutineNotFoundCode,
  RoutineConflictCode,
  RestPeriodNotFoundCode,
  RestPeriodConflictCode,
  StickerNotFoundCode,
  StickerConflictCode,
  ExportNotFoundCode,
  FeedbackCountTooLargeCode,
  FeedbackUnavailableCode,
  TokenNotFoundCode,
  TokenConflictCode,
  ImportNotFoundCode,
  ImportInvalidCode,
  ImportTooLargeCode,
  ImportConflictCode,
  EmotionNotFoundCode,
  EmotionConflictCode,
  PhotoNotFoundCode,
  PhotoConflictCode,
  PhotoInvalidCode,
  PhotoTooLargeCode,
  ClientUnsupportedCode,
  InternalCode,
] as const;

/** Every failure an operation of this API may end in, as a union of its tagged errors. */
export type KnownFailure =
  | InputInvalid
  | OperationReused
  | OperationExpired
  | QueryInvalid
  | RouteNotFound
  | MediaUnsupported
  | StoreUnavailable
  | StoreFailed
  | AuthRequired
  | AuthExpired
  | MemberDenied
  | AccessDenied
  | InviteNotFound
  | InviteConflict
  | PlanItemNotFound
  | PlanItemConflict
  | PlanSeriesNotFound
  | PlanSeriesConflict
  | RoutineNotFound
  | RoutineConflict
  | RestPeriodNotFound
  | RestPeriodConflict
  | StickerNotFound
  | StickerConflict
  | EmotionNotFound
  | EmotionConflict
  | PhotoNotFound
  | PhotoConflict
  | PhotoInvalid
  | PhotoTooLarge
  | ExportNotFound
  | FeedbackCountTooLarge
  | FeedbackUnavailable
  | TokenNotFound
  | TokenConflict
  | ImportNotFound
  | ImportInvalid
  | ImportTooLarge
  | ImportConflict
  | ClientUnsupported;

export type FailureCode = (typeof FAILURE_CODES)[number]["code"];

const KNOWN_CLASSES = [
  InputInvalid,
  OperationReused,
  OperationExpired,
  QueryInvalid,
  RouteNotFound,
  MediaUnsupported,
  StoreUnavailable,
  StoreFailed,
  AuthRequired,
  AuthExpired,
  MemberDenied,
  AccessDenied,
  InviteNotFound,
  InviteConflict,
  PlanItemNotFound,
  PlanItemConflict,
  PlanSeriesNotFound,
  PlanSeriesConflict,
  RoutineNotFound,
  RoutineConflict,
  RestPeriodNotFound,
  RestPeriodConflict,
  StickerNotFound,
  StickerConflict,
  EmotionNotFound,
  EmotionConflict,
  PhotoNotFound,
  PhotoConflict,
  PhotoInvalid,
  PhotoTooLarge,
  ExportNotFound,
  FeedbackCountTooLarge,
  FeedbackUnavailable,
  TokenNotFound,
  TokenConflict,
  ImportNotFound,
  ImportInvalid,
  ImportTooLarge,
  ImportConflict,
  ClientUnsupported,
] as const;

/** Whether a failure is one of the API's own, which an envelope names by code; anything else is a bug. */
export const isKnownFailure = (value: unknown): value is KnownFailure =>
  KNOWN_CLASSES.some((known) => value instanceof known);

/** What an envelope says about a failure: its code and the parts the caller acts on. */
export interface FailureParts {
  readonly code: FailureCode;
  readonly message: string;
  readonly field?: string;
  readonly expected?: ReadonlyArray<string>;
  readonly hint?: string;
  /** What a screen picks its words by, beside the code: `{ reason }` of a plan item conflict. */
  readonly details?: { readonly reason: string };
}

const partsOf = (code: FailureCode, failure: { readonly message: string }): FailureParts => ({
  code,
  message: failure.message,
});

/**
 * The code of every known failure. A failure class added to {@link KnownFailure} and not here does not compile: the
 * match is exhaustive.
 */
export const failureParts = (failure: KnownFailure): FailureParts =>
  Match.valueTags(failure, {
    InputInvalid: (f): FailureParts => ({
      ...partsOf("INPUT_INVALID", f),
      ...(f.field === undefined ? {} : { field: f.field }),
      ...(f.hint === undefined ? {} : { hint: f.hint }),
    }),
    OperationReused: (f) => partsOf("OPERATION_REUSED", f),
    OperationExpired: (f) => partsOf("OPERATION_EXPIRED", f),
    QueryInvalid: (f): FailureParts => ({
      ...partsOf("QUERY_INVALID", f),
      field: f.field,
      ...(f.expected === undefined ? {} : { expected: f.expected }),
    }),
    RouteNotFound: (f) => partsOf("ROUTE_NOT_FOUND", f),
    MediaUnsupported: (f): FailureParts => ({
      ...partsOf("MEDIA_UNSUPPORTED", f),
      expected: f.expected,
    }),
    StoreUnavailable: (f) => partsOf("STORE_UNAVAILABLE", f),
    // what the store says of itself is its own words (SQL, the table, the driver): the cause is in the service's log, under
    // the id of this request, and the person is told one sentence
    StoreFailed: (): FailureParts => ({
      code: "STORE_FAILED",
      message: "the service could not read or write its data just now; the cause is in its logs",
    }),
    AuthRequired: (f) => partsOf("AUTH_REQUIRED", f),
    AuthExpired: (f) => partsOf("AUTH_EXPIRED", f),
    MemberDenied: (f) => partsOf("MEMBER_DENIED", f),
    AccessDenied: (f) => partsOf("ACCESS_DENIED", f),
    InviteNotFound: (f) => partsOf("INVITE_NOT_FOUND", f),
    InviteConflict: (f) => partsOf("INVITE_CONFLICT", f),
    PlanItemNotFound: (f) => partsOf("PLAN_ITEM_NOT_FOUND", f),
    PlanItemConflict: (f): FailureParts => ({
      ...partsOf("PLAN_ITEM_CONFLICT", f),
      details: { reason: f.reason },
    }),
    PlanSeriesNotFound: (f) => partsOf("PLAN_SERIES_NOT_FOUND", f),
    PlanSeriesConflict: (f) => partsOf("PLAN_SERIES_CONFLICT", f),
    RoutineNotFound: (f) => partsOf("ROUTINE_NOT_FOUND", f),
    RoutineConflict: (f) => partsOf("ROUTINE_CONFLICT", f),
    RestPeriodNotFound: (f) => partsOf("REST_PERIOD_NOT_FOUND", f),
    RestPeriodConflict: (f) => partsOf("REST_PERIOD_CONFLICT", f),
    StickerNotFound: (f) => partsOf("STICKER_NOT_FOUND", f),
    StickerConflict: (f) => partsOf("STICKER_CONFLICT", f),
    EmotionNotFound: (f) => partsOf("EMOTION_NOT_FOUND", f),
    EmotionConflict: (f) => partsOf("EMOTION_CONFLICT", f),
    PhotoNotFound: (f) => partsOf("PHOTO_NOT_FOUND", f),
    PhotoConflict: (f) => partsOf("PHOTO_CONFLICT", f),
    PhotoInvalid: (f) => partsOf("PHOTO_INVALID", f),
    PhotoTooLarge: (f) => partsOf("PHOTO_TOO_LARGE", f),
    ExportNotFound: (f) => partsOf("EXPORT_NOT_FOUND", f),
    FeedbackCountTooLarge: (f) => partsOf("FEEDBACK_COUNT_TOO_LARGE", f),
    FeedbackUnavailable: (f) => partsOf("FEEDBACK_UNAVAILABLE", f),
    TokenNotFound: (f) => partsOf("TOKEN_NOT_FOUND", f),
    TokenConflict: (f) => partsOf("TOKEN_CONFLICT", f),
    ImportNotFound: (f) => partsOf("IMPORT_NOT_FOUND", f),
    ImportTooLarge: (f) => partsOf("IMPORT_TOO_LARGE", f),
    ImportInvalid: (f): FailureParts => ({
      ...partsOf("IMPORT_INVALID", f),
      details: { reason: f.reason },
    }),
    ImportConflict: (f): FailureParts => ({
      ...partsOf("IMPORT_CONFLICT", f),
      details: { reason: f.reason },
    }),

    ClientUnsupported: (f) => partsOf("CLIENT_UNSUPPORTED", f),
  });

/** The registry row (exit, retryable, meaning, fix) of a code, for the envelope's `retryable` and `hint`. */
export const rowOf = (code: FailureCode) => {
  const defined = FAILURE_CODES.find((candidate) => candidate.code === code);
  return defined === undefined ? InternalCode.entry : defined.entry;
};
