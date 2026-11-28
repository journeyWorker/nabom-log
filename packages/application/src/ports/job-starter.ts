import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";
import type { JobKind } from "./data-store.ts";

/** What the durable runner runs: the jobs of `data`, and the filing of a report as an issue. */
export type RunKind = JobKind | "feedback";

/** What a Workflow is started with: which job, whose, and what kind. */
export interface JobRef {
  readonly owner: string;
  readonly id: string;
  readonly kind: RunKind;
}

export interface JobStarterShape {
  /** Hands a job to the durable runner. Starting a job that is already running is as it was. */
  readonly start: (job: JobRef) => Effect.Effect<void, StoreFailed>;
}

/** Needed by `data` and `app`: the runner that takes a job step by step until it is done, however many runs that takes. */
export class JobStarter extends Context.Service<JobStarter, JobStarterShape>()(
  "@nabom/application/ports/job-starter/JobStarter",
) {}
