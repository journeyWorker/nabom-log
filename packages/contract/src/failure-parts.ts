import { Match } from "effect";
import type { FailureCode } from "./failure-codes.ts";
import type { KnownFailure } from "./failures.ts";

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
    LoginNotFound: (f) => partsOf("LOGIN_NOT_FOUND", f),
    LoginConflict: (f) => partsOf("LOGIN_CONFLICT", f),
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
