import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { m } from "~/shared/i18n/index.ts";
import { characters } from "~/shared/brand/index.ts";
import { IconClose } from "~/shared/ui/art/index.ts";
import { Alert, Button, IconButton } from "~/shared/ui/index.ts";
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
    /* the room around the card is the wrapper's: `Collapse` cuts what is outside its box, and the card's lift and edge are drawn outside the card's own */
    <div data-slot="evening-ask" className={floating ? "mx-auto max-w-md" : "px-page pt-1 pb-3"}>
      <Alert
        tone="brand"
        media={
          <img src={characters.ttottungi.wave} alt="" draggable={false} className="h-10 w-auto" />
        }
        action={
          <>
            <Button variant="outline" size="touch" onClick={onWrite}>
              {m.day_evening_write()}
            </Button>
            <IconButton variant="ghost" label={m.day_evening_skip()} onClick={onSkip}>
              <IconClose size={20} />
            </IconButton>
          </>
        }
      >
        {m.day_evening_ask()}
      </Alert>
    </div>
  );
}

/**
 * The evening question: an `Alert` of Ttottungi's (`brand`) with his waving picture, `오늘 하루 어땠어요?`, `적기` (it opens
 * the look back) and `×` (it is not asked again that day). It is Ttottungi's one word on the page. It is drawn one of two
 * ways, and the way is the day's from the moment it was opened (`useEveningAsk`): `inline` under the date line, a place
 * the page has from its first frame, which gives the room back in 200ms when the person closes it (D40); or `float` over
 * the foot of the day, in no place of the page's own (the emotion was read after the day was opened), which fades in and
 * out and moves nothing under it.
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
