import { Context } from "effect";

/** What a write tells the device besides its answer: the end of the person's journal and the ranges it touched. */
export interface Ack {
  readonly head: number;
  readonly scopes: ReadonlyArray<string>;
}

export interface AckSinkShape {
  readonly record: (ack: Partial<Ack>) => void;
}

/**
 * Where a use case puts the acknowledgement of the request it runs in. The edge provides a sink for each request and
 * puts what it collected into `meta`; a use case run anywhere else gets one that drops it.
 */
export const AckSink = Context.Reference<AckSinkShape>("@nabom/application/ports/ack/AckSink", {
  defaultValue: () => ({ record: () => undefined }),
});
