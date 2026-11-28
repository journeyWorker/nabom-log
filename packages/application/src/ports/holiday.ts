import type { HolidaySpec } from "@nabom/contract";
import type { PortService } from "@nabom/kernel";
import { Context } from "effect";

/** The `holiday` plugin's published port. */
export class Holiday extends Context.Service<Holiday, PortService<typeof HolidaySpec>>()(
  "@nabom/application/ports/holiday",
) {}
