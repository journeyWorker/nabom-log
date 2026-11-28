import type { AppSpec } from "@nabom/contract";
import type { PortService } from "@nabom/kernel";
import { Context } from "effect";

/** The `app` plugin's published port: what its spec asks for, one method for each operation. */
export class App extends Context.Service<App, PortService<typeof AppSpec>>()(
  "@nabom/application/ports/app",
) {}
