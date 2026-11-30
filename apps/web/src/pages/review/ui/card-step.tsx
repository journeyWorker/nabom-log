import type { EmotionState } from "@nabom/domain";
import {
  EmotionFace,
  emotionTint,
  PhotoThumb,
  type DayPhoto,
} from "~/entities/day-record/index.ts";
import { characters } from "~/shared/brand/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, type LocalDate } from "~/shared/lib/dates.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { Card, MemoriesStack, Pressable } from "~/shared/ui/index.ts";
import type { DaySticker } from "../model/use-day-stickers.ts";
import type { Step } from "../model/use-review-flow.ts";
import { StickerLine } from "./sticker-line.tsx";

/** How many photos the card's pile shows (the rest are a count, and all of them are in the diary's step). */
const STACK = 3;

/**
 * The day's one card: the date, the face, the line, the stickers of the day and the photos on one tile, and the diary's
 * first lines. The face, the line, the diary and the photos are each pressed to go to their step and change them (`go`);
 * a card that was just made says so in Ttottungi's one line.
 */
export function CardStep({
  date,
  emotion,
  line,
  diary,
  photos,
  stickers,
  fresh,
  onGo,
}: {
  readonly date: LocalDate;
  readonly emotion: EmotionState | undefined;
  readonly line: string | undefined;
  readonly diary: string | undefined;
  readonly photos: ReadonlyArray<DayPhoto>;
  readonly stickers: ReadonlyArray<DaySticker>;
  readonly fresh: boolean;
  readonly onGo: (step: Step) => void;
}) {
  return (
    <section
      aria-label={m.record_step_card()}
      className="flex flex-1 flex-col items-center gap-4 py-2"
    >
      {fresh && (
        <div className="flex w-full items-center gap-2">
          <img src={characters.ttottungi.sit} alt="" draggable={false} className="h-12 w-auto" />
          <p className="text-body font-medium">{m.record_card_done()}</p>
        </div>
      )}
      <Card data-slot="day-card" className="w-full gap-4 p-5">
        <div className="flex items-center gap-3">
          <Pressable
            aria-label={
              emotion === undefined
                ? m.record_card_mood_add()
                : m.record_card_edit_mood({ name: emotion.name })
            }
            onClick={() => onGo("mood")}
            style={emotion === undefined ? undefined : { backgroundColor: emotionTint(emotion) }}
            className="flex shrink-0 items-center justify-center rounded-full p-1"
          >
            {emotion === undefined ? (
              <span
                aria-hidden
                className="flex size-14 items-center justify-center rounded-full border-2 border-dashed border-muted-foreground/50 text-muted-foreground"
              >
                <IconPlus size={20} />
              </span>
            ) : (
              <EmotionFace emotion={emotion} size={64} decorative />
            )}
          </Pressable>
          <div className="min-w-0 flex-1">
            <p className="text-label text-muted-foreground">{formatFullDate(date)}</p>
            {emotion !== undefined && (
              <p className="truncate text-title font-bold">{emotion.name}</p>
            )}
          </div>
        </div>
        {line !== undefined && line.trim() !== "" && (
          <Pressable
            aria-label={m.record_card_edit_line()}
            onClick={() => onGo("line")}
            className="rounded-chip text-left text-body"
          >
            {line}
          </Pressable>
        )}
        {stickers.length > 0 && <StickerLine stickers={stickers} size={28} />}
        {photos.length > 0 && (
          <MemoriesStack
            label={m.record_card_edit_photos()}
            onOpen={() => onGo("diary")}
            more={Math.max(0, photos.length - STACK)}
            className="w-40 self-center"
            pictures={photos.slice(0, STACK).map((photo) => (
              <PhotoThumb
                key={photo.id}
                photoId={photo.id}
                size="fill"
                className="h-full rounded-none"
                waiting={photo.waiting === true}
              />
            ))}
          />
        )}
        {diary !== undefined && diary.trim() !== "" && (
          <Pressable
            aria-label={m.record_card_edit_diary()}
            onClick={() => onGo("diary")}
            className="rounded-chip text-left text-label"
          >
            <span className="line-clamp-3 whitespace-pre-line">{diary}</span>
          </Pressable>
        )}
      </Card>
    </section>
  );
}
