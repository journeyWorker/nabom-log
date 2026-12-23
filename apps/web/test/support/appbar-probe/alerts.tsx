/**
 * The `Alert` cards that have buttons beside their words, in a box whose width the test sets (`[data-alerts]`): the
 * column a card stands in, whatever the window is. A card of words and two buttons, in both shapes; the evening question is the card as the day draws it (a picture, one sentence, a button and `×`).
 */
import { characters } from "~/shared/brand/characters/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { IconClose } from "~/shared/ui/art/index.ts";
import { Alert, Button, IconButton } from "~/shared/ui/index.ts";
import { ImageFade } from "~/shared/ui/motion/index.ts";

export function AlertsScreen() {
  return (
    <div data-alerts="" className="flex flex-col gap-4">
      {[true, false].map((compact) => (
        <div key={String(compact)} data-card={compact ? "compact" : "full"}>
          <Alert
            role="alert"
            tone="error"
            title={m.record_photo_sheet_title()}
            compact={compact}
            action={
              <div className="flex flex-wrap justify-end gap-1">
                <Button variant="outline" size="touch">
                  {m.record_photo_retry()}
                </Button>
                <Button variant="ghost" size="touch">
                  {m.common_close()}
                </Button>
              </div>
            }
          >
            {m.record_photo_why_upload()}
          </Alert>
        </div>
      ))}
      <div data-card="ask">
        <Alert
          tone="brand"
          compact
          media={<ImageFade src={characters.ttottungi.wave} alt="" className="h-10 w-auto" />}
          action={
            <>
              <Button variant="outline" size="touch">
                {m.day_evening_write()}
              </Button>
              <IconButton variant="ghost" label={m.day_evening_skip()}>
                <IconClose size={20} />
              </IconButton>
            </>
          }
        >
          {m.day_evening_ask()}
        </Alert>
      </div>
    </div>
  );
}
