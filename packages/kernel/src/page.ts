import { Schema } from "effect";

/** A cursor is opaque and bound to the query that made it. `limit` is capped by the collection's registry. */
export const PageRequest = Schema.Struct({
  cursor: Schema.optionalKey(Schema.String),
  limit: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
});
export type PageRequest = typeof PageRequest.Type;

/** The Schema of one page of `A`: what a `list` answers. */
export type PageSchema<A extends Schema.Top> = Schema.Struct<{
  readonly items: Schema.$Array<A>;
  readonly nextCursor: Schema.optionalKey<Schema.String>;
}>;

/** One page of a list. `nextCursor` opens the following page and is absent on the last one. No total is promised. */
export const Page = <A extends Schema.Top>(item: A): PageSchema<A> =>
  Schema.Struct({
    items: Schema.Array(item),
    nextCursor: Schema.optionalKey(Schema.String),
  });
