import type { InsightSpec } from "@nabom/contract";
import type { PortService } from "@nabom/kernel";
import { Context } from "effect";

/** The `insight` plugin's published port. */
export class Insight extends Context.Service<Insight, PortService<typeof InsightSpec>>()(
  "@nabom/application/ports/insight",
) {}
