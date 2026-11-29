import { definePort } from "@nabom/kernel";
import { Schema } from "effect";
import { feedbackReports } from "./feedback.ts";

/** What `GET /v1/status` and `nabom status` answer: which service, which build of it, and which contract versions it reads. */
export const AppStatus = Schema.Struct({
  service: Schema.Literal("nabom-log"),
  build: Schema.String,
  /** The contract version the server speaks, and the oldest app it reads: an app can tell whether it is behind or ahead. */
  contract: Schema.Int,
  minClient: Schema.Int,
});
export type AppStatus = typeof AppStatus.Type;

/** The `app` plugin's port: the status of the service, and the reports people send to the maker (ADR 0013). */
export const AppSpec = definePort("app/App", {
  version: 1,
  stability: "alpha",
  suite: "app/App@1",
  collections: { "feedback-reports": feedbackReports },
  operations: {
    status: {
      effect: "read",
      summary: "Show the service and its build",
      output: AppStatus,
      schemaVersion: "1.0",
      errors: [],
      idempotency: "none",
      key: "none",
      completion: "now",
      audience: ["anyone"],
      surfaces: ["http", "cli", "mcp"],
      examples: ["nabom status --json"],
    },
  },
});
