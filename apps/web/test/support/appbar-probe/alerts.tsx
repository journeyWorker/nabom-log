/**
 * The `Alert` cards that have buttons beside their words, in a box whose width the test sets (`[data-alerts]`): the
 * column a card stands in, whatever the window is. The photo that did not go up is the app's own strip, in both shapes;
 * the evening question is the card as the day draws it (a picture, one sentence, a button and `×`).
 */
import { PhotoFailure } from "~/entities/day-record/ui/photo-diary/photo-failure.tsx";
import { characters } from "~/shared/brand/characters/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { IconClose } from "~/shared/ui/art/index.ts";
import { Alert, Button, IconButton } from "~/shared/ui/index.ts";
import { ImageFade } from "~/shared/ui/motion/index.ts";

const nothing = (): void => {};

export function AlertsScreen() {
  return (
    <div data-alerts="" className="flex flex-col gap-4">
      {[true, false].map((compact) => (
        <div key={String(compact)} data-card={compact ? "compact" : "full"}>
          <PhotoFailure
            compact={compact}
            message={m.record_photo_upload_failed({ count: 4 })}
            why={m.record_photo_why_upload()}
            onRetry={nothing}
            onClose={nothing}
          />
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
