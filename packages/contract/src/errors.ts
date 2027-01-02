import { Schema } from "effect";

/** The tagged errors the plugins' operations end in. `failures.ts` gives each its code; an edge gives each its status. */

/** The request carries no login. */
export class AuthRequired extends Schema.TaggedError<AuthRequired>()("AuthRequired", {
  message: Schema.String,
}) {}

/** The request carries a login that is no longer valid. */
export class AuthExpired extends Schema.TaggedError<AuthExpired>()("AuthExpired", {
  message: Schema.String,
}) {}

/** The person signed in but is not a member: the invite was never made or was cancelled. */
export class MemberDenied extends Schema.TaggedError<MemberDenied>()("MemberDenied", {
  message: Schema.String,
}) {}

/** A member asked for something only an operator may do. */
export class AccessDenied extends Schema.TaggedError<AccessDenied>()("AccessDenied", {
  message: Schema.String,
}) {}

export class InviteNotFound extends Schema.TaggedError<InviteNotFound>()("InviteNotFound", {
  message: Schema.String,
}) {}

/** The email already has an invite, or the id is already another invite's. */
export class InviteConflict extends Schema.TaggedError<InviteConflict>()("InviteConflict", {
  message: Schema.String,
}) {}

/** No plan item of the caller has this id: never written, or discarded. Another person's item is the same answer. */
export class PlanItemNotFound extends Schema.TaggedError<PlanItemNotFound>()("PlanItemNotFound", {
  message: Schema.String,
}) {}

/**
 * Why a plan item cannot be changed as asked: `exists` (this id is already written), `moved` (it was moved on already), `done` (it is done), `not-moved` (it was
 * not postponed), `chain-done` (the end of its chain is done), `chain-ended` (its repeat no longer makes that day),
 * `date-locked` (it is not done and its day is past: it can only be postponed). A screen picks its sentence by this reason.
 */
export const PLAN_ITEM_CONFLICT_REASONS = [
  "exists",
  "moved",
  "done",
  "not-moved",
  "chain-done",
  "chain-ended",
  "date-locked",
] as const;
export type PlanItemConflictReason = (typeof PLAN_ITEM_CONFLICT_REASONS)[number];

/** A plan item cannot be changed as asked; `reason` says why. */
export class PlanItemConflict extends Schema.TaggedError<PlanItemConflict>()("PlanItemConflict", {
  message: Schema.String,
  reason: Schema.Literals(PLAN_ITEM_CONFLICT_REASONS),
}) {}

/** The client is a version of the app this server no longer reads. */
export class ClientUnsupported extends Schema.TaggedError<ClientUnsupported>()(
  "ClientUnsupported",
  { message: Schema.String },
) {}

/** No repeat of the caller has this id, or it makes no occurrence on that day (ended, or taken out for that day). */
export class PlanSeriesNotFound extends Schema.TaggedError<PlanSeriesNotFound>()(
  "PlanSeriesNotFound",
  { message: Schema.String },
) {}

/** A repeat with this id is already written. */
export class PlanSeriesConflict extends Schema.TaggedError<PlanSeriesConflict>()(
  "PlanSeriesConflict",
  { message: Schema.String },
) {}

/** No routine of the caller has this id (another person's is the same answer). */
export class RoutineNotFound extends Schema.TaggedError<RoutineNotFound>()("RoutineNotFound", {
  message: Schema.String,
}) {}

/** The routine is archived, already exists, or the change would leave a sticker on a day it no longer covers. */
export class RoutineConflict extends Schema.TaggedError<RoutineConflict>()("RoutineConflict", {
  message: Schema.String,
}) {}

/** No rest period of the caller has this id. */
export class RestPeriodNotFound extends Schema.TaggedError<RestPeriodNotFound>()(
  "RestPeriodNotFound",
  { message: Schema.String },
) {}

/** The rest period would include a day the routine already has a sticker on, or it is not one that can be ended or extended. */
export class RestPeriodConflict extends Schema.TaggedError<RestPeriodConflict>()(
  "RestPeriodConflict",
  { message: Schema.String },
) {}

/** No sticker of the caller has this id. */
export class StickerNotFound extends Schema.TaggedError<StickerNotFound>()("StickerNotFound", {
  message: Schema.String,
}) {}

/** The routine already has a sticker on that day. */
export class StickerConflict extends Schema.TaggedError<StickerConflict>()("StickerConflict", {
  message: Schema.String,
}) {}

/** No emotion of the caller has this id. */
export class EmotionNotFound extends Schema.TaggedError<EmotionNotFound>()("EmotionNotFound", {
  message: Schema.String,
}) {}

/** The emotion is hidden and cannot be chosen, or its id is already written. */
export class EmotionConflict extends Schema.TaggedError<EmotionConflict>()("EmotionConflict", {
  message: Schema.String,
}) {}

/** No photo of the caller has this id; another person's is the same answer. */
export class PhotoNotFound extends Schema.TaggedError<PhotoNotFound>()("PhotoNotFound", {
  message: Schema.String,
}) {}

/** The photo is on another day, or a different file is already uploaded under this id. */
export class PhotoConflict extends Schema.TaggedError<PhotoConflict>()("PhotoConflict", {
  message: Schema.String,
}) {}

/** The file is not a JPEG, or it carries Exif, XMP or IPTC. */
export class PhotoInvalid extends Schema.TaggedError<PhotoInvalid>()("PhotoInvalid", {
  message: Schema.String,
}) {}

/** A file is larger than the limit. */
export class PhotoTooLarge extends Schema.TaggedError<PhotoTooLarge>()("PhotoTooLarge", {
  message: Schema.String,
}) {}

/** No export of the caller has this id, or it has expired (a bundle is kept for seven days). */
export class ExportNotFound extends Schema.TaggedError<ExportNotFound>()("ExportNotFound", {
  message: Schema.String,
}) {}

/** No file brought in by the caller has this id, or its preview was closed or has expired. */
export class ImportNotFound extends Schema.TaggedError<ImportNotFound>()("ImportNotFound", {
  message: Schema.String,
}) {}

/** Why a file is not one this app restores: another format or version, not JSON, or a record that does not read. */
export const IMPORT_INVALID_REASONS = ["format", "unreadable"] as const;

/** The file is not a bundle this app restores. Nothing was stored. */
export class ImportInvalid extends Schema.TaggedError<ImportInvalid>()("ImportInvalid", {
  message: Schema.String,
  reason: Schema.Literals(IMPORT_INVALID_REASONS),
}) {}

/** The file is larger than a preview reads in one request. */
export class ImportTooLarge extends Schema.TaggedError<ImportTooLarge>()("ImportTooLarge", {
  message: Schema.String,
}) {}

/**
 * Why a restore cannot go on: `digest` (the confirmation number is not the one this file's preview gave), `busy` (another
 * restore of the person is under way), `closed` (the preview was closed), `id` (this id holds another file).
 */
export const IMPORT_CONFLICT_REASONS = ["digest", "busy", "closed", "id"] as const;

export class ImportConflict extends Schema.TaggedError<ImportConflict>()("ImportConflict", {
  message: Schema.String,
  reason: Schema.Literals(IMPORT_CONFLICT_REASONS),
}) {}

/** No token of the caller has this id: never made, or already revoked. Another person's token is the same answer. */
export class TokenNotFound extends Schema.TaggedError<TokenNotFound>()("TokenNotFound", {
  message: Schema.String,
}) {}

/** No login of the caller has this id: never made, already ended, or another person's, which is the same answer. */
export class LoginNotFound extends Schema.TaggedError<LoginNotFound>()("LoginNotFound", {
  message: Schema.String,
}) {}

/** The login asked to end is the one asking: it ends by signing out. */
export class LoginConflict extends Schema.TaggedError<LoginConflict>()("LoginConflict", {
  message: Schema.String,
}) {}

/** The id is already another token's, or the caller already has the five tokens a person may have. */
export class TokenConflict extends Schema.TaggedError<TokenConflict>()("TokenConflict", {
  message: Schema.String,
}) {}

/** A person sent more reports in a day than the server takes: a guard against a client that loops, not a limit a person meets. */
export class FeedbackCountTooLarge extends Schema.TaggedError<FeedbackCountTooLarge>()(
  "FeedbackCountTooLarge",
  { message: Schema.String },
) {}

/** The server cannot take a report right now: the issue tracker it hands reports to is not set up. Sending it again later works. */
export class FeedbackUnavailable extends Schema.TaggedError<FeedbackUnavailable>()(
  "FeedbackUnavailable",
  { message: Schema.String },
) {}
