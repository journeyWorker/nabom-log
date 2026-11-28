import type { WeatherSpec } from "@nabom/contract";
import type { PortService } from "@nabom/kernel";
import { Context } from "effect";

/** The `weather` plugin's published port. */
export class Weather extends Context.Service<Weather, PortService<typeof WeatherSpec>>()(
  "@nabom/application/ports/weather",
) {}
