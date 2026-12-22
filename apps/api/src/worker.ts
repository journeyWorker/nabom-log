import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { runCron } from "./cron.ts";
import type { webHandler } from "./app-layer.ts";

/** What the Worker's two entries share: the app they put together, and what a Workflow and the Cron ask of it. */
export type Web = Pick<
  ReturnType<typeof webHandler>,
  | "advanceJob"
  | "beginRun"
  | "cronFailed"
  | "endRun"
  | "failJob"
  | "authorizeTracker"
  | "failFeedback"
  | "fileIssue"
  | "keepIssue"
  | "resumeFeedback"
  | "runDaily"
  | "refreshHolidays"
  | "refreshWeather"
  | "refreshZones"
  | "sendRainNotices"
  | "sweepUploads"
>;

/** Steps one run takes before it hands on: a Workflow has a limit of steps, and the Cron starts the next run from the job's row. */
const STEPS_PER_RUN = 900;

interface JobParams {
  readonly owner: string;
  readonly id: string;
  readonly kind: "export" | "backup" | "import" | "feedback";
}

/**
 * The durable runner of exports, restores and the weekly copy (ADR 0014 decision 9, 0012). Each step does one step of the
 * job, whose state is in its row, so a step that is retried does what it did before; the run ends when the job has no more.
 * A report's filing as an issue (ADR 0013 decision 14) is one step that is tried again with growing pauses while GitHub is
 * out; when it still fails the report is marked and the Cron starts it again later.
 */
export const jobsOf = (web: Web) =>
  class DataJobs extends WorkflowEntrypoint<Env, JobParams> {
    override async run(event: WorkflowEvent<JobParams>, step: WorkflowStep): Promise<void> {
      const { owner, id, kind } = event.payload;
      if (kind === "feedback") {
        const retries = { limit: 5, delay: "30 seconds", backoff: "exponential" } as const;
        try {
          // three steps, each with the CPU of its own work: the token (an RSA signature), the issue (GitHub), the write. The
          // number is the second step's result, so a failed write is tried again without making another issue. The token is
          // never a step's result (Workflow state is stored): it stays in the isolate's memory, and a step that does not find it gets it again.
          await step.do("authorize", { retries }, async () => {
            await web.authorizeTracker();
          });
          const issue = await step.do("file the issue", { retries }, async () => ({
            number: (await web.fileIssue(owner, id)) ?? null,
          }));
          const { number } = issue;
          if (number !== null)
            await step.do(
              "keep the issue",
              { retries: { limit: 3, delay: "5 seconds", backoff: "exponential" } },
              async () => {
                await web.keepIssue(owner, id, number);
              },
            );
        } catch (error) {
          const reason = error instanceof Error ? error.message : "the filing failed";
          await step.do("mark the report", async () => {
            await web.failFeedback(owner, id, reason);
          });
        }
        return;
      }
      try {
        for (let n = 0; n < STEPS_PER_RUN; n += 1) {
          // a step that the store would not answer is tried again with growing pauses (`advanceJob` lets that failure out)
          const more = await step.do(
            `step ${n}`,
            { retries: { limit: 3, delay: "5 seconds", backoff: "exponential" } },
            () => web.advanceJob(owner, id),
          );
          if (!more) return;
        }
      } catch {
        // failure-policy: the tries are used up: the job ends as failed, for the person to ask again (the step's failure is in the log)
        await step.do("give up the job", () => web.failJob(owner, id));
      }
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
  (web: Web) =>
  (controller: ScheduledController, _env: Env, ctx: ExecutionContext): void => {
    ctx.waitUntil(
      runCron(
        {
          sweepUploads: () => web.sweepUploads(),
          runDaily: () => web.runDaily(),
          resumeFeedback: () => web.resumeFeedback(),
          refreshHolidays: () => web.refreshHolidays(),
          refreshZones: () => web.refreshZones(),
          refreshWeather: () => web.refreshWeather(),
          sendRainNotices: () => web.sendRainNotices(),
          begin: () => web.beginRun(),
          end: () => web.endRun(),
          cronFailed: (task, error) => web.cronFailed(task, error),
        },
        controller.scheduledTime,
        // ambient-time: how long a task took is a log field, not a use case's clock
        () => performance.now(),
        (line) => console.log(line),
      ),
    );
  };
