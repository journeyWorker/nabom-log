import type { ScheduleSpec } from "@nabom/contract";
import type { PortService } from "@nabom/kernel";
import { Context } from "effect";

/** The `schedule` plugin's published port. */
export class Schedule extends Context.Service<Schedule, PortService<typeof ScheduleSpec>>()(
  "@nabom/application/ports/schedule",
) {}
