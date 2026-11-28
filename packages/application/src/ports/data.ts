import type { DataSpec } from "@nabom/contract";
import type { PortService } from "@nabom/kernel";
import { Context } from "effect";

/** The `data` plugin's published port. */
export class Data extends Context.Service<Data, PortService<typeof DataSpec>>()(
  "@nabom/application/ports/data",
) {}
