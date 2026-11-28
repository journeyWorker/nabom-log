import { type Ack, AckSink } from "@nabom/application";
import { type AppOperation, type Call, InputInvalid, invoke } from "@nabom/kernel";
import { Effect, Result, Schema } from "effect";

const decodeInput = (operation: AppOperation<unknown>, input: unknown) =>
  Effect.fromResult(
    Result.mapError(
      Schema.decodeUnknownResult(operation.spec.input)(input, { onExcessProperty: "error" }),
      (error) => new InputInvalid({ message: error.message }),
    ),
  );

/**
 * Runs one operation as a call: its input decoded (a member the operation does not declare is refused), the use case
 * invoked, its output encoded. What every surface that serves the contract (HTTP, MCP) shares: the answer's `data` and
 * what the write acknowledged (the head and the ranges it changed).
 */
export const runOperation = <R>(operation: AppOperation<R>, call: Call, input: unknown) =>
  Effect.gen(function* () {
    const decoded = yield* decodeInput(operation, input);
    let acked: Partial<Ack> = {};
    const output = yield* invoke(operation, call, decoded).pipe(
      Effect.provideService(AckSink, { record: (ack) => void (acked = { ...acked, ...ack }) }),
    );
    const data = yield* Effect.fromResult(
      Result.mapError(
        Schema.encodeUnknownResult(operation.spec.output)(output),
        (error) => new InputInvalid({ message: error.message }),
      ),
    );
    return { data, acked };
  });
