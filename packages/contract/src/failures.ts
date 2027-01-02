import {
  InputInvalid,
  OperationExpired,
  OperationReused,
  StoreFailed,
  StoreUnavailable,
} from "@nabom/kernel";
import { Schema } from "effect";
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
  | LoginNotFound
  | LoginConflict
  | ImportNotFound
  | ImportInvalid
  | ImportTooLarge
  | ImportConflict
  | ClientUnsupported;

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
  LoginNotFound,
  LoginConflict,
  ImportNotFound,
  ImportInvalid,
  ImportTooLarge,
  ImportConflict,
  ClientUnsupported,
] as const;

/** Whether a failure is one of the API's own, which an envelope names by code; anything else is a bug. */
export const isKnownFailure = (value: unknown): value is KnownFailure =>
  KNOWN_CLASSES.some((known) => value instanceof known);
