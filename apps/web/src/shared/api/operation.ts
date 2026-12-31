/**
 * What the web needs of an operation to send it: a name `{collection}.{verb}`, an HTTP method and a path. They come
 * out of the contract by the rules of ADR 0003 (`routesOf`); `test/operations.test.ts` holds each descriptor to the
 * contract's own route and input, so a descriptor cannot drift from it.
 */
import type { HttpMethod, Page, QueryRequest } from "@nabom/contract";
import { Schema } from "effect";
import { encodeJsonSync } from "../runtime/index.ts";

export type { Page };

/** The answer of a `list`: one page of `item`. */
export const pageOf = <Item>(item: Schema.Schema<Item>): Schema.Schema<Page<Item>> =>
  Schema.Struct({ items: Schema.Array(item), nextCursor: Schema.optionalKey(Schema.String) });

/**
 * The input as a write's path and body read it: its members by name, whatever they hold. A queued write is sent with
 * what the device kept, which an older build may have put there, and the server is the one that judges it.
 */
export type Members<In> = { readonly [Key in keyof In]?: unknown };

/**
 * A member as a path or a query says it. The app puts strings and numbers there; anything else a kept write holds is said
 * as its JSON, for the server to refuse.
 */
export const asText = (value: unknown): string =>
  typeof value === "string" ? value : String(encodeJsonSync(value));

/** `{ where, sort, include }` as the query grammar says it, and the paging of the URL. */
export type ListInput = QueryRequest;

export interface ReadOperation<In, Out> {
  readonly kind: "read";
  readonly name: string;
  readonly method: Extract<HttpMethod, "GET" | "QUERY">;
  readonly path: (input: In) => string;
  /** The `QUERY` body when it is not `{ where, sort, include }` (a read action's own input). */
  readonly body?: (input: In) => unknown;
  /** What the server's answer is: the contract's output Schema, which the server writes it with. */
  readonly out: Schema.Schema<Out>;
}

export interface WriteOperation<In> {
  readonly kind: "write";
  readonly name: string;
  readonly method: Extract<HttpMethod, "POST" | "PATCH" | "DELETE">;
  readonly path: (input: Members<In>) => string;
  /** What goes in the JSON body: the input without what the path already says. */
  readonly body?: (input: Members<In>) => unknown;
  /** Phantom: the input type. */
  readonly input?: In;
}

export const read = <In, Out>(
  name: string,
  method: ReadOperation<In, Out>["method"],
  path: (input: In) => string,
  out: Schema.Schema<Out>,
  body?: (input: In) => unknown,
): ReadOperation<In, Out> => ({
  kind: "read",
  name,
  method,
  path,
  out,
  ...(body === undefined ? {} : { body }),
});

export const write = <In>(
  name: string,
  method: WriteOperation<In>["method"],
  path: (input: Members<In>) => string,
  body?: (input: Members<In>) => unknown,
): WriteOperation<In> => ({
  kind: "write",
  name,
  method,
  path,
  ...(body === undefined ? {} : { body }),
});
