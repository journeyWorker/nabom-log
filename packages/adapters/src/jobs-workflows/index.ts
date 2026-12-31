import { type JobRef, JobStarter } from "@nabom/application";
import { StoreFailed } from "@nabom/kernel";
import { Clock, Duration, Effect, Layer } from "effect";

/** The Workflow binding as the Worker has it: the one call this adapter makes. */
export interface JobWorkflow {
  readonly create: (options: { readonly id: string; readonly params: JobRef }) => Promise<unknown>;
}

const HOUR = Duration.hours(1);
const encoder = new TextEncoder();

const hex = (digest: ArrayBuffer): string =>
  Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * Starts a job as an instance of the durable Workflow (ADR 0014 decision 9). An instance id cannot be used twice, so it
 * is made of the job and the hour: asking in the same hour is the instance that already runs (its refusal is as it was),
 * and the Cron's asking in a later hour starts a new one that takes the job up where its row says it stopped.
 */
export const JobStarterWorkflows = (workflow: JobWorkflow): Layer.Layer<JobStarter> =>
  Layer.succeed(
    JobStarter,
    JobStarter.of({
      start: Effect.fn("JobStarterWorkflows.start")(function* (job) {
        const now = yield* Clock.currentTimeMillis;
        const hour = Math.floor(now / Duration.toMillis(HOUR));
        const seed = encoder.encode(`${job.owner}|${job.id}|${hour}`);
        const id = yield* Effect.tryPromise({
          try: () => crypto.subtle.digest("SHA-256", seed),
          catch: () => new StoreFailed({ message: "make the id of a job's run" }),
        }).pipe(Effect.map((digest) => hex(digest).slice(0, 40)));
        yield* Effect.tryPromise({
          try: () => workflow.create({ id, params: job }),
          catch: (error) =>
            new StoreFailed({
              message: `start a job: ${error instanceof Error ? error.message : String(error)}`,
            }),
        }).pipe(
          // failure-policy: an instance of this hour that already exists is the run that is going; any other refusal is the runner's, and the Cron asks again
          Effect.catchIf(
            (error) => error.message.includes("already") || error.message.includes("exist"),
            () => Effect.void,
          ),
        );
      }),
    }),
  );
