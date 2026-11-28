import type { TrialSpec } from "@nabom/contract";
import type { PortService } from "@nabom/kernel";
import { Context } from "effect";

/** The `trial` plugin's published port. */
export class Trial extends Context.Service<Trial, PortService<typeof TrialSpec>>()(
  "@nabom/application/ports/trial",
) {}
