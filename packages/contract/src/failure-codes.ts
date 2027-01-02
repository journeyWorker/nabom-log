import {
  type FailureClass,
  InputInvalid,
  OperationExpired,
  OperationReused,
  StoreFailed,
  StoreUnavailable,
} from "@nabom/kernel";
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
  LoginNotFound,
  LoginConflict,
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
import { QueryInvalid, RouteNotFound, MediaUnsupported } from "./failures.ts";

/**
 * One code of the API's envelope: whether the same request may be sent again, what it means, what to do about it (the
 * envelope's `hint` when the failure brings none) and the failures that are answered with it.
 */
const coded = <const Code extends string>(row: {
  readonly code: Code;
  readonly retryable?: true;
  readonly meaning: string;
  readonly fix: string;
  readonly carriers: ReadonlyArray<FailureClass>;
}) => ({ retryable: false, ...row });

/** Every code the API answers with, one row each; {@link FAILURE_CODES} is the table. */
export const InputInvalidCode = coded({
  code: "INPUT_INVALID",
  meaning:
    "The input is not one the operation reads: a key in the wrong form, one made too far ahead, a wrong field",
  fix: "Read the field named in the error and send the input the operation's schema describes",
  carriers: [InputInvalid],
});

export const OperationReusedCode = coded({
  code: "OPERATION_REUSED",
  meaning: "This idempotency key was already used for a different input",
  fix: "Make a new key for a new command; send the same input again only with the same key",
  carriers: [OperationReused],
});

export const OperationExpiredCode = coded({
  code: "OPERATION_EXPIRED",
  meaning:
    "The key is older than its record is kept, and no record is left: the command is not run again",
  fix: "Make the command again with a new key",
  carriers: [OperationExpired],
});

export const QueryInvalidCode = coded({
  code: "QUERY_INVALID",
  meaning:
    "The read's conditions use a field, an operator or a value the collection does not allow",
  fix: "Use only the fields and operators named in the error's expected list",
  carriers: [QueryInvalid],
});

export const RouteNotFoundCode = coded({
  code: "ROUTE_NOT_FOUND",
  meaning: "No route of the API has this path",
  fix: "List the commands: nabom schema --json; the routes are in docs/api/operations.json",
  carriers: [RouteNotFound],
});

export const MediaUnsupportedCode = coded({
  code: "MEDIA_UNSUPPORTED",
  meaning: "The request body is in a form the route does not read",
  fix: "Send application/json",
  carriers: [MediaUnsupported],
});

export const StoreUnavailableCode = coded({
  code: "STORE_UNAVAILABLE",
  retryable: true,
  meaning: "The store did not take the write within its retries; nothing was written",
  fix: "Send the same command with the same key again after a moment",
  carriers: [StoreUnavailable],
});

export const StoreFailedCode = coded({
  code: "STORE_FAILED",
  retryable: true,
  meaning: "The store failed and whether the write happened is not known",
  fix: "Send the same command with the same key again: it is applied once",
  carriers: [StoreFailed],
});

export const AuthRequiredCode = coded({
  code: "AUTH_REQUIRED",
  meaning: "The request carries no login",
  fix: "Sign in with Google, then send the request again",
  carriers: [AuthRequired],
});

export const AuthExpiredCode = coded({
  code: "AUTH_EXPIRED",
  meaning: "The login of the request is no longer valid",
  fix: "Sign in with Google again; what was written on this device is kept and goes up after that",
  carriers: [AuthExpired],
});

export const MemberDeniedCode = coded({
  code: "MEMBER_DENIED",
  meaning:
    "The account is signed in but has no invite: it was never invited or the invite was cancelled",
  fix: "Ask the operator to invite this email again; what was written on this device is kept",
  carriers: [MemberDenied],
});

export const AccessDeniedCode = coded({
  code: "ACCESS_DENIED",
  meaning: "Only an operator may do this",
  fix: "Ask an operator",
  carriers: [AccessDenied],
});

export const InviteNotFoundCode = coded({
  code: "INVITE_NOT_FOUND",
  meaning: "No invite has this id",
  fix: "List the invites: nabom invite list --json",
  carriers: [InviteNotFound],
});

export const InviteConflictCode = coded({
  code: "INVITE_CONFLICT",
  meaning: "The email is already invited, or the id is another invite's",
  fix: "Leave it as it is, or use another id",
  carriers: [InviteConflict],
});

export const PlanItemNotFoundCode = coded({
  code: "PLAN_ITEM_NOT_FOUND",
  meaning: "No plan item of yours has this id: it was never written or it was discarded",
  fix: "Read the month again: nabom plan-item list --json",
  carriers: [PlanItemNotFound],
});

export const PlanItemConflictCode = coded({
  code: "PLAN_ITEM_CONFLICT",
  meaning: "A plan item with this id is already written",
  fix: "Use a new id for a new plan item",
  carriers: [PlanItemConflict],
});

export const PlanSeriesNotFoundCode = coded({
  code: "PLAN_SERIES_NOT_FOUND",
  meaning: "No repeat of yours has this id, or it makes no occurrence on that day",
  fix: "Read the month again: nabom plan-series list --json",
  carriers: [PlanSeriesNotFound],
});

export const PlanSeriesConflictCode = coded({
  code: "PLAN_SERIES_CONFLICT",
  meaning: "A repeat with this id is already written",
  fix: "Use a new id for a new repeat",
  carriers: [PlanSeriesConflict],
});

export const RoutineNotFoundCode = coded({
  code: "ROUTINE_NOT_FOUND",
  meaning: "No routine of yours has this id",
  fix: "Read the routines again: nabom routine list --json",
  carriers: [RoutineNotFound],
});

export const RoutineConflictCode = coded({
  code: "ROUTINE_CONFLICT",
  meaning:
    "The routine is archived, already written, or the change would leave a sticker on a day it no longer covers",
  fix: "Leave it as it is; to use an archived routine again, make a new one",
  carriers: [RoutineConflict],
});

export const RestPeriodNotFoundCode = coded({
  code: "REST_PERIOD_NOT_FOUND",
  meaning: "No rest period of yours has this id",
  fix: "Read the rest periods again",
  carriers: [RestPeriodNotFound],
});

export const RestPeriodConflictCode = coded({
  code: "REST_PERIOD_CONFLICT",
  meaning:
    "The days off would include a day that already has a sticker, or the rest period cannot be ended or extended",
  fix: "Take the sticker off first, or choose other days",
  carriers: [RestPeriodConflict],
});

export const StickerNotFoundCode = coded({
  code: "STICKER_NOT_FOUND",
  meaning: "No sticker of yours has this id",
  fix: "Read the stickers again",
  carriers: [StickerNotFound],
});

export const StickerConflictCode = coded({
  code: "STICKER_CONFLICT",
  meaning: "The routine already has a sticker on that day",
  fix: "One sticker a day for a routine: take it off to change it",
  carriers: [StickerConflict],
});

export const ClientUnsupportedCode = coded({
  code: "CLIENT_UNSUPPORTED",
  meaning: "The app that sent this is a version the server no longer reads",
  fix: "Open the app again to get the new version; what was written on this device is kept",
  carriers: [ClientUnsupported],
});

export const InternalCode = coded({
  code: "INTERNAL",
  meaning: "A bug in the service; its cause is in the logs, not in the answer",
  fix: "Report it with the request id",
  carriers: [],
});

export const EmotionNotFoundCode = coded({
  code: "EMOTION_NOT_FOUND",
  meaning: "No emotion of yours has this id",
  fix: "Read the emotions again: nabom emotion list --json",
  carriers: [EmotionNotFound],
});

export const EmotionConflictCode = coded({
  code: "EMOTION_CONFLICT",
  meaning:
    "The emotion is hidden (it cannot be chosen) or an emotion with this id is already written",
  fix: "Show the emotion again to choose it, or choose another",
  carriers: [EmotionConflict],
});

export const PhotoNotFoundCode = coded({
  code: "PHOTO_NOT_FOUND",
  meaning: "No photo of yours has this id (another person's is the same answer)",
  fix: "Upload the photo first, then attach it",
  carriers: [PhotoNotFound],
});

export const PhotoConflictCode = coded({
  code: "PHOTO_CONFLICT",
  meaning: "The photo is on another day, or a different file was already uploaded under this id",
  fix: "Detach it from its day first, or upload under a new id",
  carriers: [PhotoConflict],
});

export const PhotoInvalidCode = coded({
  code: "PHOTO_INVALID",
  meaning: "The file is not a JPEG without metadata: it carries Exif, XMP or IPTC",
  fix: "Re-encode the photo on the device (canvas to JPEG) and send it again",
  carriers: [PhotoInvalid],
});

export const PhotoTooLargeCode = coded({
  code: "PHOTO_TOO_LARGE",
  meaning: "The photo is larger than 3 MB, or its thumbnail than 512 KB",
  fix: "Reduce it to 2048 px on the long side and send it again",
  carriers: [PhotoTooLarge],
});

export const TokenNotFoundCode = coded({
  code: "TOKEN_NOT_FOUND",
  meaning: "No token of yours has this id: it was never made or it is already revoked",
  fix: "List your tokens in the settings of the app",
  carriers: [TokenNotFound],
});

export const TokenConflictCode = coded({
  code: "TOKEN_CONFLICT",
  meaning: "You already have five tokens, or the id is another token's",
  fix: "Revoke a token you no longer use, then make the new one",
  carriers: [TokenConflict],
});

export const LoginNotFoundCode = coded({
  code: "LOGIN_NOT_FOUND",
  meaning: "No login of yours has this id: it was never made or it already ended",
  fix: "Read the list of your logins again",
  carriers: [LoginNotFound],
});

export const LoginConflictCode = coded({
  code: "LOGIN_CONFLICT",
  meaning: "The login to end is the one you are using",
  fix: "Sign out in the settings of the app to end this login",
  carriers: [LoginConflict],
});

export const ExportNotFoundCode = coded({
  code: "EXPORT_NOT_FOUND",
  meaning: "No export of yours has this id, or it has expired",
  fix: "Ask for the export again",
  carriers: [ExportNotFound],
});

export const ImportNotFoundCode = coded({
  code: "IMPORT_NOT_FOUND",
  meaning: "No file of yours has this id, or its preview was closed or has expired",
  fix: "Choose the file again",
  carriers: [ImportNotFound],
});

export const ImportInvalidCode = coded({
  code: "IMPORT_INVALID",
  meaning:
    "The file is not a bundle this app restores: another format or version, or it does not read",
  fix: "Choose another file; nothing was stored",
  carriers: [ImportInvalid],
});

export const ImportTooLargeCode = coded({
  code: "IMPORT_TOO_LARGE",
  meaning: "The file is larger than a preview reads in one request",
  fix: "Choose a smaller file",
  carriers: [ImportTooLarge],
});

export const ImportConflictCode = coded({
  code: "IMPORT_CONFLICT",
  meaning:
    "The restore cannot go on: the confirmation number differs, another restore is under way, or the preview was closed",
  fix: "Read the preview again, or wait for the restore under way",
  carriers: [ImportConflict],
});

export const FeedbackCountTooLargeCode = coded({
  code: "FEEDBACK_COUNT_TOO_LARGE",
  meaning: "You sent more than 100 reports today (your day ends at midnight of your time zone)",
  fix: "Keep the text and send it again tomorrow; sending it again today is refused the same way",
  carriers: [FeedbackCountTooLarge],
});

export const FeedbackUnavailableCode = coded({
  code: "FEEDBACK_UNAVAILABLE",
  retryable: true,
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
  LoginNotFoundCode,
  LoginConflictCode,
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

export type FailureCode = (typeof FAILURE_CODES)[number]["code"];

/** The row of a code, for the envelope's `retryable` and `hint`. */
export const rowOf = (code: FailureCode) => {
  const defined = FAILURE_CODES.find((candidate) => candidate.code === code);
  return defined ?? InternalCode;
};
