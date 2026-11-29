import { App as AppSpecTag } from "../ports/app.ts";
import { AppSpec, CONTRACT_VERSION, MIN_CLIENT_CONTRACT } from "@nabom/contract";
import type { Plugin } from "@nabom/kernel";
import { Effect, Layer } from "effect";
import { BuildInfo } from "../ports/build-info.ts";
import { DayStarts } from "../ports/day-starts.ts";
import { FeedbackStore } from "../ports/feedback-store.ts";
import { IssueTracker } from "../ports/issue-tracker.ts";
import { JobStarter } from "../ports/job-starter.ts";
import { listReports, sendReport } from "./feedback.ts";

/**
 * The `app` plugin: the status of the service, and the reports people send to the maker, which become issues in the
 * maker's repository (ADR 0013). It needs to know the build it runs in; it has no option.
 */
export const app = (): Plugin<
  "app",
  AppSpecTag,
  BuildInfo | DayStarts | FeedbackStore | IssueTracker | JobStarter
> => ({
  id: "app",
  ports: [{ spec: AppSpec, tag: AppSpecTag }],
  layer: Layer.effect(
    AppSpecTag,
    Effect.gen(function* () {
      const info = yield* BuildInfo;
      const store = yield* FeedbackStore;
      const tracker = yield* IssueTracker;
      const starter = yield* JobStarter;
      const days = yield* DayStarts;
      const services = <A, E>(
        effect: Effect.Effect<A, E, DayStarts | FeedbackStore | IssueTracker | JobStarter>,
      ) =>
        effect.pipe(
          Effect.provideService(DayStarts, days),
          Effect.provideService(FeedbackStore, store),
          Effect.provideService(IssueTracker, tracker),
          Effect.provideService(JobStarter, starter),
        );
      return AppSpecTag.of({
        status: Effect.fn("App.status")(() =>
          Effect.succeed({
            service: "nabom-log" as const,
            build: info.build,
            contract: CONTRACT_VERSION,
            minClient: MIN_CLIENT_CONTRACT,
          }),
        ),
        "feedback-reports.create": Effect.fn("App.feedbackReportsCreate")(function* (call, input) {
          return yield* services(sendReport(call, input));
        }),
        "feedback-reports.list": Effect.fn("App.feedbackReportsList")(function* (call, input) {
          return yield* services(listReports(call, input));
        }),
      });
    }),
  ),
});
