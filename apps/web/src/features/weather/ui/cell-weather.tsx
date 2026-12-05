import { AnimatePresence, motion } from "motion/react";
import type { RainKind } from "@nabom/domain";
import { IconSnow, IconUmbrella } from "~/shared/ui/art/index.ts";
import { DURATIONS, EASES, useReducedMotion } from "~/shared/ui/motion/index.ts";

/** The mark a day of the calendar gets when the forecast says rain or snow for it (the ten days from today). It takes no room and no press, and reads nothing itself: the month reads the forecast once (`useCellWeather`). */
export function CellWeather({ kind }: { readonly kind: RainKind | undefined }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {kind !== undefined && (
        <motion.span
          key={kind}
          aria-hidden
          data-slot="cell-weather"
          className="pointer-events-none absolute bottom-0.5 left-1 text-muted-foreground"
          initial={{ opacity: 0 }}
          animate={{
            opacity: 1,
            transition: { duration: reduce ? DURATIONS.fast : DURATIONS.base, ease: EASES.enter },
          }}
          exit={{
            opacity: 0,
            transition: { duration: reduce ? DURATIONS.instant : DURATIONS.fast, ease: EASES.exit },
          }}
        >
          {kind === "snow" ? <IconSnow size={14} /> : <IconUmbrella size={14} />}
        </motion.span>
      )}
    </AnimatePresence>
  );
}
