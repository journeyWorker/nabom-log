import { Schema } from "effect";
import { EntityRef, idSchema } from "./ref.ts";

/** A calendar date, `YYYY-MM-DD`: the day a fact belongs to, which is not the instant it was recorded. */
export const LocalDate = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/));

/** A moment, in milliseconds since the epoch. */
export const Instant = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

export const EventId = idSchema("evt");

/**
 * One fact in a person's journal. `type` is `<plugin>/<Name>` and the plugin that owns the prefix owns the payload.
 * `seq` runs from 1 without gaps for each person and is given by the server. Fields are only ever added; a change of
 * meaning is a new `type`.
 */
export const EventEnvelope = <D extends Schema.Top>(type: `${string}/${string}`, data: D) =>
  Schema.Struct({
    id: EventId,
    seq: Schema.Int,
    type: Schema.Literal(type),
    subject: EntityRef,
    occurredAt: Schema.optionalKey(LocalDate),
    recordedAt: Instant,
    actor: Schema.String,
    schemaVersion: Schema.Int,
    cause: Schema.optionalKey(Schema.Literals(["change", "correction"])),
    data,
  });
