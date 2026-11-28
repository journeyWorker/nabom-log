import type { RoutineSpec } from "@nabom/contract";
import type { PortService } from "@nabom/kernel";
import { Context } from "effect";

/** The `routine` plugin's published port. */
export class Routine extends Context.Service<Routine, PortService<typeof RoutineSpec>>()(
  "@nabom/application/ports/routine",
) {}
