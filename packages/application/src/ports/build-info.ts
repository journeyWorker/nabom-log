import { Context } from "effect";

export interface BuildInfoShape {
  /** The build this service runs, as the deploy set it. */
  readonly build: string;
}

/** Needed by the `app` plugin: which build is running. The composition root gives it from the deploy's variable. */
export class BuildInfo extends Context.Service<BuildInfo, BuildInfoShape>()(
  "@nabom/application/ports/build-info/BuildInfo",
) {}
