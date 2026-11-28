import { definePort, StoreFailed } from "@nabom/kernel";
import { Schema } from "effect";
import { QueryInvalid } from "./failures.ts";

export const TrialItemId = Schema.String.check(Schema.isPattern(/^tri_[0-9a-z-]{1,40}$/));

/** A row of the trial collection: it exists so the skeleton has a list to read with `QUERY`. */
export const TrialItem = Schema.Struct({
  id: TrialItemId,
  name: Schema.String,
  on: Schema.String,
  status: Schema.Literals(["open", "done"]),
});
export type TrialItem = typeof TrialItem.Type;

/**
 * The trial plugin's port: one collection with one `list`. The registry is what a read may ask for; anything else is
 * `QUERY_INVALID`.
 */
export const TrialSpec = definePort("trial/Trial", {
  version: 1,
  stability: "alpha",
  suite: "trial/Trial@1",
  collections: {
    "trial-items": {
      id: TrialItemId,
      item: TrialItem,
      query: {
        where: {
          name: { type: "string", operators: ["$eq", "$ne", "$in", "$contains", "$startsWith"] },
          on: { type: "date", operators: ["$eq", "$lt", "$lte", "$gt", "$gte", "$in"] },
          status: { type: "string", operators: ["$eq", "$ne", "$in"] },
        },
        sort: ["name", "on"],
        include: [],
        maxLimit: 100,
      },
      operations: {
        list: {
          effect: "read",
          summary: "List the trial items, with conditions",
          schemaVersion: "1.0",
          errors: [QueryInvalid, StoreFailed],
          idempotency: "none",
          key: "none",
          completion: "now",
          audience: ["anyone"],
          surfaces: ["http", "cli"],
          examples: ['nabom trial-item list --filter \'{"on":{"$gte":"2026-11-01"}}\' --json'],
        },
      },
    },
  },
});
