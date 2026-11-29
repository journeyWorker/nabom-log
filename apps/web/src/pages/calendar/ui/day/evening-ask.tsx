import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { m } from "~/shared/i18n/index.ts";
import { characters } from "~/shared/brand/index.ts";
import { IconClose } from "~/shared/ui/art/index.ts";
import { Button, IconButton } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import type { EveningState } from "../../model/use-evening-ask.ts";

function Line({
  floating,
  onWrite,
  onSkip,
}: {
  readonly floating: boolean;
  readonly onWrite: () => void;
  readonly onSkip: () => void;
}) {
  return (
    <div
      data-slot="evening-ask"
      className={`flex items-center gap-2 rounded-surface bg-tile py-1 pr-1 pl-3 ${floating ? "mx-auto max-w-md shadow-raised" : "mx-page mb-2"}`}
    >
      <img src={characters.ttottungi.wave} alt="" draggable={false} className="h-10 w-auto" />
      <p className="min-w-0 flex-1 text-body font-medium">{m.day_evening_ask()}</p>
      <Button variant="outline" size="touch" className="rounded-full" onClick={onWrite}>
        {m.day_evening_write()}
      </Button>
      <IconButton variant="ghost" label={m.day_evening_skip()} onClick={onSkip}>
        <IconClose size={20} />
      </IconButton>
    </div>
  );
}

/**
 * The evening question: Ttottungi's face, `오늘 하루 어땠어요?`, `적기` (it opens the look back) and `×` (it is not asked
 * again that day). It is Ttottungi's one word on the page. It is drawn one of two ways, and the way is the day's from the
 * moment it was opened (`useEveningAsk`): `inline` under the date line, a place the page has from its first frame, which
 * gives the room back in 200ms when the person closes it (D40); or `float` over the foot of the day, in no place of the
 * page's own (the emotion was read after the day was opened), which fades in and out and moves nothing under it.
 */
export function EveningAsk({
  state,
  onWrite,
  onSkip,
}: {
  readonly state: EveningState;
  readonly onWrite: () => void;
  readonly onSkip: () => void;
}) {
  const reduce = useReducedMotion() === true;
  return (
    <>
      <Collapse show={state === "inline"} opens={0.2} closes={0.2}>
        <Line floating={false} onWrite={onWrite} onSkip={onSkip} />
      </Collapse>
      <AnimatePresence>
        {state === "float" && (
          <motion.div
            key="float"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: reduce ? 0 : 0.2, ease: "easeOut" } }}
            exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.15, ease: "easeIn" } }}
            className="absolute inset-x-page bottom-2 z-20"
          >
            <Line floating onWrite={onWrite} onSkip={onSkip} />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
