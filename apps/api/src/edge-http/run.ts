import { type Ack, AckSink, JournalReader } from "@nabom/application";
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
 * what it acknowledged: the head and the ranges a write changed, and for a read of a person, how far their journal had
 * reached when the read was made. That head is read before the read itself, so the read has every write up to it
 * (a write that lands between the two is in the read, never missing from it): a device orders its reads by it.
 */
export const runOperation = <R>(operation: AppOperation<R>, call: Call, input: unknown) =>
  Effect.gen(function* () {
    const decoded = yield* decodeInput(operation, input);
    let acked: Partial<Ack> =
      operation.spec.effect === "read" && !operation.spec.audience.includes("anyone")
        ? { head: yield* (yield* JournalReader).head(call.principal.id) }
        : {};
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
