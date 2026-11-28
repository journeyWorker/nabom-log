import type { RecordSpec } from "@nabom/contract";
import type { PortService } from "@nabom/kernel";
import { Context } from "effect";

/** The `record` plugin's published port. */
export class Record extends Context.Service<Record, PortService<typeof RecordSpec>>()(
  "@nabom/application/ports/record",
) {}
