import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import {
  fileIssue,
  PhotoFiles,
  refreshForecasts,
  refreshHolidays,
  refreshZones,
  resumeFeedback,
  runDaily,
  sendRainNotices,
} from "@nabom/application";
import { Console, Effect, Schema } from "effect";
import { runCron } from "./cron.ts";
import type { webHandler } from "./app-layer.ts";

/** What the Worker's two entries share: the app they put together, and what a Workflow and the Cron ask of it. */
export type Web = Pick<
  ReturnType<typeof webHandler>,
  | "advanceJob"
  | "authorizeTracker"
  | "beginRun"
  | "endRun"
  | "failFeedback"
  | "failJob"
  | "keepIssue"
  | "run"
>;

/** The work of one Cron run, a piece for each use case it asks. */
const cronTasks = {
  sweepUploads: Effect.flatMap(PhotoFiles, (files) => files.sweepUploads),
  runDaily: runDaily(),
  resumeFeedback: resumeFeedback(),
  refreshHolidays: refreshHolidays(),
  refreshZones: refreshZones(),
  refreshWeather: refreshForecasts(),
  sendRainNotices: sendRainNotices(),
};
type CronServices = Effect.Services<(typeof cronTasks)[keyof typeof cronTasks]>;

/** Steps one run takes before it hands on: a Workflow has a limit of steps, and the Cron starts the next run from the job's row. */
const STEPS_PER_RUN = 900;

interface JobParams {
  readonly owner: string;
  readonly id: string;
  readonly kind: "export" | "backup" | "import" | "feedback";
}

/** A step of a Workflow was not done within its tries: `cause` is what the platform threw. */
class WorkflowStepFailed extends Schema.TaggedError<WorkflowStepFailed>()("WorkflowStepFailed", {
  cause: Schema.Defect(),
}) {}

const stepped = <A>(step: () => Promise<A>) =>
  Effect.tryPromise({ try: step, catch: (cause) => new WorkflowStepFailed({ cause }) });

/** What one run of the Workflow does with its job, step by step. */
const jobRun = (web: Web, { owner, id, kind }: JobParams, step: WorkflowStep) =>
  Effect.gen(function* () {
    if (kind === "feedback") {
      const retries = { limit: 5, delay: "30 seconds", backoff: "exponential" } as const;
      return yield* Effect.gen(function* () {
        // three steps, each with the CPU of its own work: the token (an RSA signature), the issue (GitHub), the write. The
        // number is the second step's result, so a failed write is tried again without making another issue. The token is
        // never a step's result (Workflow state is stored): it stays in the isolate's memory, and a step that does not find it gets it again.
        yield* stepped(() => step.do("authorize", { retries }, () => web.authorizeTracker()));
        const { number } = yield* stepped(() =>
          step.do("file the issue", { retries }, () =>
            web.run(Effect.map(fileIssue(owner, id), (filed) => ({ number: filed ?? null }))),
          ),
        );
        if (number !== null)
          yield* stepped(() =>
            step.do(
              "keep the issue",
              { retries: { limit: 3, delay: "5 seconds", backoff: "exponential" } },
              () => web.keepIssue(owner, id, number),
            ),
          );
      }).pipe(
        // failure-policy: the tries are used up: the report is marked with why, and the Cron starts it again later
        Effect.catchTag("WorkflowStepFailed", ({ cause }) => {
          const reason = cause instanceof Error ? cause.message : "the filing failed";
          return stepped(() =>
            step.do("mark the report", () => web.failFeedback(owner, id, reason)),
          );
        }),
      );
    }
    return yield* Effect.gen(function* () {
      for (let n = 0; n < STEPS_PER_RUN; n += 1) {
        // a step that the store would not answer is tried again with growing pauses (`advanceJob` lets that failure out)
        const more = yield* stepped(() =>
          step.do(
            `step ${n}`,
            { retries: { limit: 3, delay: "5 seconds", backoff: "exponential" } },
            () => web.advanceJob(owner, id),
          ),
        );
        if (!more) return;
      }
    }).pipe(
      // failure-policy: the tries are used up: the job ends as failed, for the person to ask again (the step's failure is in the log)
      Effect.catchTag("WorkflowStepFailed", () =>
        stepped(() => step.do("give up the job", () => web.failJob(owner, id))),
      ),
    );
  }).pipe(
    // the last step failed too: the platform is thrown what it threw
    Effect.catchTag("WorkflowStepFailed", ({ cause }) => Effect.die(cause)),
  );

/**
 * The durable runner of exports, restores and the weekly copy (ADR 0014 decision 9, 0012). Each step does one step of the
 * job, whose state is in its row, so a step that is retried does what it did before; the run ends when the job has no more.
 * A report's filing as an issue (ADR 0013 decision 14) is one step that is tried again with growing pauses while GitHub is
 * out; when it still fails the report is marked and the Cron starts it again later.
 */
export const jobsOf = (web: Web) =>
  class DataJobs extends WorkflowEntrypoint<Env, JobParams> {
    override run(event: WorkflowEvent<JobParams>, step: WorkflowStep): Promise<void> {
      return web.run(jobRun(web, event.payload, step));
    }
  };

/**
 * The Cron Trigger (cloudflare.config.ts), every ten minutes. Every run takes the forecasts that are older than the issue it can
 * have now (a run between two issues takes nothing) and sends the rain notices that are due (docs/design/service-v3/04-weather.md). The run at 02:10 UTC also does
 * the daily work: uploads nobody put on a day within 24 hours are deleted (ADR 0010 decision 12); what is past its days of
 * exports, restores and weekly copies is deleted, unfinished jobs are handed on, and on Sunday every person's copy is started
 * (ADR 0014); reports with no runner are handed one again (ADR 0013); the red days of the public holiday calendar and the
 * forecast zone list are taken again, and kept as they were when that fails.
 */
export const scheduledOf =
  (web: Web, now: () => number) =>
  (controller: ScheduledController, _env: Env, ctx: ExecutionContext): void => {
    ctx.waitUntil(
      web.run(
        runCron<CronServices>(
          { ...cronTasks, begin: web.beginRun, end: web.endRun },
          controller.scheduledTime,
          now,
          Console.log,
        ),
      ),
    );
  };
