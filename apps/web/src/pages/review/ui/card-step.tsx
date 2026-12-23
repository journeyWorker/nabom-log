import { ImageFade } from "~/shared/ui/motion/index.ts";
import type { EmotionState } from "@nabom/domain";
import {
  EmotionFace,
  EmotionName,
  emotionTint,
  PhotoThumb,
  type DayPhoto,
} from "~/entities/day-record/index.ts";
import { characters } from "~/shared/brand/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { IconPen, IconPlus } from "~/shared/ui/art/index.ts";
import { Card, MemoriesStack, Pressable } from "~/shared/ui/index.ts";
import type { DaySticker } from "../model/use-day-stickers.ts";
import type { Step } from "../model/use-review-flow.ts";
import { StickerLine } from "./sticker-line.tsx";

/** How many photos the card's pile shows (the rest are a count, and all of them are in the diary's step). */
const STACK = 3;

/**
 * The pen on the corner of the face and of the photos: they are pressed to change, as the lines with a pen at their end
 * are. The face's stands past the round of its button and takes the press itself, as a part of it.
 */
const PEN_BADGE =
  "absolute flex size-6 items-center justify-center rounded-full bg-card text-muted-foreground shadow-raised";

/**
 * The day's one card: the face, the line, the stickers of the day and the photos on one tile, and the diary's
 * first lines; the date is the head's and the card does not say it again. The face, the line, the diary and the photos
 * are each pressed to go to their step and change them (`go`),
 * and each says so with a pen (a badge on the corner of the face and of the photos, the end of the line and the diary);
 * a card that was just made says so in the squirrel's one line.
 */
export function CardStep({
  emotion,
  line,
  diary,
  photos,
  stickers,
  fresh,
  onGo,
}: {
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
          <ImageFade
            src={characters.squirrel.sit}
            /* the file's own size holds its place, so the words beside it do not move when it comes */
            width={250}
            height={256}
            alt=""
            draggable={false}
            className="h-12 w-auto"
          />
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
            className="relative flex shrink-0 items-center justify-center rounded-full p-1"
          >
            {emotion === undefined ? (
              <span
                aria-hidden
                className="flex size-14 items-center justify-center rounded-full border-2 border-dashed border-muted-foreground/50 text-muted-foreground"
              >
                <IconPlus size={20} />
              </span>
            ) : (
              <>
                <EmotionFace emotion={emotion} size={64} decorative />
                <span aria-hidden className={`${PEN_BADGE} -right-1 -bottom-1`}>
                  <IconPen size={14} />
                </span>
              </>
            )}
          </Pressable>
          <div className="min-w-0 flex-1">
            {emotion !== undefined && (
              <p className="text-title font-bold">
                <EmotionName name={emotion.name} />
              </p>
            )}
          </div>
        </div>
        {line !== undefined && line.trim() !== "" && (
          <Pressable
            aria-label={m.record_card_edit_line()}
            onClick={() => onGo("line")}
            className="flex items-start gap-2 rounded-chip text-left text-body"
          >
            <span className="min-w-0 flex-1">{line}</span>
            <IconPen size={16} className="mt-1 shrink-0 text-muted-foreground" />
          </Pressable>
        )}
        {stickers.length > 0 && <StickerLine stickers={stickers} size={28} />}
        {photos.length > 0 && (
          <div className="relative w-40 self-center">
            <MemoriesStack
              label={m.record_card_edit_photos()}
              onOpen={() => onGo("diary")}
              more={Math.max(0, photos.length - STACK)}
              className="w-full"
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
            <span aria-hidden className={`${PEN_BADGE} pointer-events-none top-0 right-0`}>
              <IconPen size={14} />
            </span>
          </div>
        )}
        {diary !== undefined && diary.trim() !== "" && (
          <Pressable
            aria-label={m.record_card_edit_diary()}
            onClick={() => onGo("diary")}
            className="flex items-start gap-2 rounded-chip text-left text-label"
          >
            <span className="line-clamp-3 min-w-0 flex-1 whitespace-pre-line">{diary}</span>
            <IconPen size={16} className="mt-0.5 shrink-0 text-muted-foreground" />
          </Pressable>
        )}
      </Card>
    </section>
  );
}
