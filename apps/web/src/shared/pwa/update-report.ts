/**
 * What PostHog is told of an update that does not come about (docs/agents/tracking-plan.md): the person is told nothing,
 * since the app goes on with the build it has, so without this nobody hears of a device that stays on an old build
 * (issue 182). Each thing is told once per opening of the app: a build is looked for again every ten minutes.
 */
import { Event, type EventProps, telemetry } from "../telemetry/index.ts";

type FailureStage = EventProps[typeof Event.AppUpdateFailed]["failure_stage"];

const told = new Set<string>();

const isFirst = (what: string): boolean => {
  if (told.has(what)) return false;
  told.add(what);
  return true;
};

/** How many of the app's files the device keeps: the open build's, and what has come of the newer one's. */
const keptFiles = async (): Promise<number | undefined> => {
  try {
    const name = (await caches.keys()).find((each) => each.includes("-precache-"));
    if (name === undefined) return 0;
    return (await (await caches.open(name)).keys()).length;
  } catch {
    // failure-policy: a device whose cache cannot be read is told of without the number
    return undefined;
  }
};

/** The worker could not be registered, a newer build could not be looked for, or its worker was given up as it installed. With no connection none of these is a failure. */
export const tellUpdateFailed = async (stage: FailureStage, error: unknown): Promise<void> => {
  const name = error instanceof Error ? error.name : "unknown";
  if (!navigator.onLine || !isFirst(`${stage} ${name}`)) return;
  telemetry.track(Event.AppUpdateFailed, {
    failure_stage: stage,
    error_name: name,
    kept_file_count: await keptFiles(),
  });
  telemetry.exception(error, { failure: "service-worker", failure_stage: stage });
};

/** The app went to the back `installMs` after the newer build's worker began to install, and it was not done. */
export const tellUpdateInterrupted = async (installMs: number): Promise<void> => {
  if (!isFirst("interrupted")) return;
  const props = { install_ms: installMs, kept_file_count: await keptFiles() };
  telemetry.track(Event.AppUpdateInterrupted, props, { leaving: true });
};
