import { type Call, InputInvalid } from "@nabom/kernel";
import { Effect } from "effect";

/** The idempotency key of a command, which the edge puts in the `Call`; a command without one is refused. */
export const keyOf = (call: Call): Effect.Effect<string, InputInvalid> =>
  call.idempotencyKey === undefined
    ? Effect.fail(
        new InputInvalid({
          message: "a write carries an idempotency key",
          field: "Idempotency-Key",
          hint: "make a UUIDv7 for each command and send the same one when you retry",
        }),
      )
    : Effect.succeed(call.idempotencyKey);

/** The request of a command with the number of the token it came with, if it came with one. */
export const viaOf = <R extends object>(call: Call, request: R): R & { readonly via?: string } =>
  call.principal.token === undefined ? request : { ...request, via: call.principal.token };
