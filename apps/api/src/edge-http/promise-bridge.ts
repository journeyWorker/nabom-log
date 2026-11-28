import { Context, type Effect } from "effect";

/**
 * Runs an Effect as a Promise, for a library that calls back with a Promise (the MCP SDK's tool handlers). Effects run
 * only at the entry: the composition root provides this, and the edge asks for it.
 */
export class PromiseBridge extends Context.Service<
  PromiseBridge,
  <A, E, R>(services: Context.Context<R>, effect: Effect.Effect<A, E, R>) => Promise<A>
>()("@nabom/api/edge-http/promise-bridge/PromiseBridge") {}
