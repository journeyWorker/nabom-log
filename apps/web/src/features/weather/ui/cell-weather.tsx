import type { RainKind } from "@nabom/domain";
import { SnowMark, UmbrellaMark } from "./marks.tsx";

/** The mark a day of the calendar gets when the forecast says rain or snow for it (the ten days from today). It takes no room and no press, and reads nothing itself: the month reads the forecast once (`useCellWeather`). */
export function CellWeather({ kind }: { readonly kind: RainKind | undefined }) {
  if (kind === undefined) return null;
  return (
    <span
      aria-hidden
      data-slot="cell-weather"
      className="pointer-events-none absolute bottom-0.5 left-1 text-muted-foreground"
    >
      {kind === "snow" ? <SnowMark /> : <UmbrellaMark />}
    </span>
  );
}
