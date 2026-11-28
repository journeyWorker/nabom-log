import { EventEnvelope } from "@nabom/kernel";
import { Schema } from "effect";

/**
 * The facts of the data plugin (ADR 0014 decision 8). A restore is a fact too: who brought a file in, which account made
 * it, and how many records came in or were left out. The journal keeps it like any other change.
 */
export const BundleImportedData = Schema.Struct({
  importId: Schema.String,
  /** The account the file says it was made by: an internal number, never an email or a name. */
  bundleOwner: Schema.String,
  exportedAt: Schema.String,
  added: Schema.Int,
  alreadyThere: Schema.Int,
  notEntered: Schema.Int,
});

export const BundleImported = EventEnvelope("data/BundleImported", BundleImportedData);

export const DATA_DATA = { "data/BundleImported": BundleImportedData } as const;
export type DataEventType = keyof typeof DATA_DATA;
