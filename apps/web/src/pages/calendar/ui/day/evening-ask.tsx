import { m } from "~/shared/i18n/index.ts";
import { characters } from "~/shared/brand/index.ts";
import { IconClose } from "~/shared/ui/art/index.ts";
import { Button, IconButton } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import type { EveningState } from "../../model/use-evening-ask.ts";

/**
 * The evening question under the date line: Ttottungi's face, `오늘 하루 어땠어요?`, `적기` (it opens the look back) and
 * `×` (it is not asked again that day). It is Ttottungi's one word on the page, and a line of the page's width. Its
 * place is there from the moment the day is opened (`held`, drawn but not seen while the emotion is read) so that
 * saying it moves nothing, and it gives the room back in 200ms when it is closed (D40).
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
  const held = state === "held";
  return (
    <Collapse show={state !== "off"} opens={0.2} closes={0.2}>
      <div
        data-slot="evening-ask"
        aria-hidden={held || undefined}
        inert={held}
        className={`mx-page mb-2 flex items-center gap-2 rounded-surface bg-tile py-1 pr-1 pl-3 ${held ? "invisible" : ""}`}
      >
        <img src={characters.ttottungi.wave} alt="" draggable={false} className="h-10 w-auto" />
        <p className="min-w-0 flex-1 text-body font-medium">{m.day_evening_ask()}</p>
        <Button variant="secondary" size="touch" onClick={onWrite}>
          {m.day_evening_write()}
        </Button>
        <IconButton variant="ghost" label={m.day_evening_skip()} onClick={onSkip}>
          <IconClose size={20} />
        </IconButton>
      </div>
    </Collapse>
  );
}
