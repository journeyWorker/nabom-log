import { Schema } from "effect";
import { type FailureCode, rowOf } from "./failure-codes.ts";
import type { FailureParts } from "./failure-parts.ts";

/** The version of the documents this API answers with: `<major>.<minor>`. Fields are added, never changed. */
export const API_SCHEMA_VERSION = "1.0";

/** `meta` of an HTTP or MCP answer. A next step is `{ method, path, body?, why }`. */
export const HttpMeta = Schema.Struct({
  requestId: Schema.String,
  schemaVersion: Schema.String,
  next: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        method: Schema.String,
        path: Schema.String,
        body: Schema.optionalKey(Schema.Unknown),
        why: Schema.String,
      }),
    ),
  ),
  /**
   * The end of the person's journal (`seq`). A write's answer: after what it did. The answer of a read of a person:
   * where the journal was when the read was made, so the read has every write up to it (it may have later ones too). A
   * device orders the reads it keeps by it, never by its own clock. None on an answer that is nobody's (`anyone`).
   */
  head: Schema.optionalKey(Schema.Int),
  /** The ranges of the calendar a write touched, for the device to read again. */
  scopes: Schema.optionalKey(Schema.Array(Schema.String)),
  warnings: Schema.optionalKey(
    Schema.Array(Schema.Struct({ code: Schema.String, message: Schema.String })),
  ),
});
export type HttpMeta = typeof HttpMeta.Type;

export const ErrorBody = Schema.Struct({
  code: Schema.String,
  message: Schema.String,
  hint: Schema.String,
  retryable: Schema.Boolean,
  field: Schema.optionalKey(Schema.String),
  expected: Schema.optionalKey(Schema.Array(Schema.String)),
  /** Beside the code, the reason a screen picks its words by (`PLAN_ITEM_CONFLICT`: `{ reason }`). */
  details: Schema.optionalKey(Schema.Struct({ reason: Schema.String })),
});
export type ErrorBody = typeof ErrorBody.Type;

/** `{ ok: true, data, meta }`. A value that is absent is left out, never `null`. */
export const SuccessEnvelope = <D extends Schema.Top>(data: D) =>
  Schema.Struct({ ok: Schema.Literal(true), data, meta: HttpMeta });

/** `{ ok: false, error, meta }`. */
export const FailureEnvelope = Schema.Struct({
  ok: Schema.Literal(false),
  error: ErrorBody,
  meta: HttpMeta,
});
export type FailureEnvelope = typeof FailureEnvelope.Type;

export const metaOf = (requestId: string): HttpMeta => ({
  requestId,
  schemaVersion: API_SCHEMA_VERSION,
});

export const successOf = <A>(
  data: A,
  requestId: string,
  ack?: { readonly head?: number; readonly scopes?: ReadonlyArray<string> },
) => ({
  ok: true as const,
  data,
  meta: {
    ...metaOf(requestId),
    ...(ack?.head === undefined ? {} : { head: ack.head }),
    ...(ack?.scopes === undefined ? {} : { scopes: ack.scopes }),
  },
});

/** The error body of a failure: its code's retryability, and the code's fix as the hint unless the failure has one. */
export const errorBodyOf = (parts: FailureParts): ErrorBody => {
  const row = rowOf(parts.code);
  return {
    code: parts.code,
    message: parts.message,
    hint: parts.hint ?? row.fix,
    retryable: row.retryable,
    ...(parts.field === undefined ? {} : { field: parts.field }),
    ...(parts.expected === undefined ? {} : { expected: parts.expected }),
    ...(parts.details === undefined ? {} : { details: parts.details }),
  };
};

export const failureOf = (parts: FailureParts, requestId: string): FailureEnvelope => ({
  ok: false,
  error: errorBodyOf(parts),
  meta: metaOf(requestId),
});

export const internalFailure = (requestId: string): FailureEnvelope =>
  failureOf(
    {
      code: "INTERNAL",
      message: "the service failed; the cause is in its logs",
    } satisfies FailureParts & {
      readonly code: FailureCode;
    },
    requestId,
  );
