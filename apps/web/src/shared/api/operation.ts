/**
 * What the web needs of an operation to send it: a name `{collection}.{verb}`, an HTTP method and a path. They come
 * out of the contract by the rules of ADR 0003 (`routesOf`); `test/operations.test.ts` holds each descriptor to the
 * contract's own route and input, so a descriptor cannot drift from it.
 */
import type { HttpMethod, Page, QueryRequest } from "@nabom/contract";

export type { Page };

/** `{ where, sort, include }` as the query grammar says it, and the paging of the URL. */
export type ListInput = QueryRequest;

export interface ReadOperation<In, Out> {
  readonly kind: "read";
  readonly name: string;
  readonly method: Extract<HttpMethod, "GET" | "QUERY">;
  readonly path: (input: In) => string;
  /** The `QUERY` body when it is not `{ where, sort, include }` (a read action's own input). */
  readonly body?: (input: In) => unknown;
  /** Phantom: the output type. */
  readonly out?: Out;
}

export interface WriteOperation<In> {
  readonly kind: "write";
  readonly name: string;
  readonly method: Extract<HttpMethod, "POST" | "PATCH" | "DELETE">;
  readonly path: (input: In) => string;
  /** What goes in the JSON body: the input without what the path already says. */
  readonly body?: (input: In) => unknown;
}

export const read = <In, Out>(
  name: string,
  method: ReadOperation<In, Out>["method"],
  path: (input: In) => string,
  body?: (input: In) => unknown,
): ReadOperation<In, Out> => ({
  kind: "read",
  name,
  method,
  path,
  ...(body === undefined ? {} : { body }),
});

export const write = <In>(
  name: string,
  method: WriteOperation<In>["method"],
  path: (input: In) => string,
  body?: (input: In) => unknown,
): WriteOperation<In> => ({
  kind: "write",
  name,
  method,
  path,
  ...(body === undefined ? {} : { body }),
});
