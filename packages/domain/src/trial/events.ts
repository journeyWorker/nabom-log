import { EventEnvelope } from "@nabom/kernel";
import { Schema } from "effect";

/** What the trial plugin's one event says: an item was added. The plugin exists to exercise the skeleton. */
export const TrialItemAddedData = Schema.Struct({
  name: Schema.String,
  on: Schema.String,
  status: Schema.Literals(["open", "done"]),
});
export type TrialItemAddedData = typeof TrialItemAddedData.Type;

export const TrialItemAdded = EventEnvelope("trial/ItemAdded", TrialItemAddedData);
