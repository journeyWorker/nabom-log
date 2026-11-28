import { Schema } from "effect";

/** A UUIDv7 in its lowercase 36-character form (RFC 9562): version 7, variant 10xx. */
export const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** `<prefix>_<UUIDv7>`: the form of every id a person's record carries (`itm_0193…`, `evt_0193…`). */
export const idSchema = (prefix: string) =>
  Schema.String.check(Schema.isPattern(new RegExp(`^${prefix}_${UUID_V7.source.slice(1)}`)));

/**
 * What a record points at. `route` is the owner of the record (a person): order and atomicity hold inside one route,
 * and `id` and `route` never change.
 */
export const EntityRef = Schema.Struct({
  kind: Schema.String,
  id: Schema.String,
  route: Schema.String,
});
export type EntityRef = typeof EntityRef.Type;
