import { useNavigate } from "@tanstack/react-router";
import { useRef } from "react";
import type { MomentCard as Moment } from "@nabom/domain";
import {
  DayPhotoAdd,
  EmotionFaceById,
  PhotoStatusCell,
  PhotoThumb,
  useLargeText,
} from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { formatShortWeekday, type LocalDate } from "~/shared/lib/dates.ts";
import { openDayAnew } from "~/shared/lib/day-place.ts";
import { useDayPhotoStatus } from "~/shared/outbox/index.ts";
import { Card, MemoriesStack, Pressable } from "~/shared/ui/index.ts";

/**
 * A day with a photo or a diary, one brick of the album's wall (a `Card` on the tile face): the day's photos as a pile
 * (Avara's `memories-card`, the first in front and the next two tilted behind it, `+2장` for the rest), and under it the
 * date, its top mood and the first two lines of the diary (or the day's line when it has no diary). The pile opens the
 * photos large (`onView`, the first one shown); the words open the day's page. Even a day with just words can add photos.
 *
 * What becomes of the day's photos is said by a status cell laid over the card, so the card is as tall with it as
 * without: over the foot of the pile, where `+2장` gives way to it, or over the last line of a card of words.
 */
export function MomentCard({
  card,
  quiet,
  onView,
  onOpenSheet,
  onPick,
}: {
  readonly card: Moment;
  /** The head line speaks of this day: the card says nothing. */
  readonly quiet: boolean;
  /** The pile was pressed: the day's photos open large. */
  readonly onView: () => void;
  /** The cell was pressed: the sheet of `id`, which gives the focus back to what `add` finds. */
  readonly onOpenSheet: (
    day: LocalDate,
    id: string,
    add: () => HTMLElement | null | undefined,
  ) => void;
  /** Photos were picked on this card. */
  readonly onPick: (day: LocalDate) => void;
}) {
  const navigate = useNavigate();
  const large = useLargeText();
  const lines = card.diaryLines ?? (card.line === undefined ? [] : [card.line]);
  const date = formatShortWeekday(card.day);
  const { summary } = useDayPhotoStatus(card.day);
  const said = quiet ? undefined : summary;
  /* words with no button stand in from the card's edge */
  const plain = said !== undefined && said.kind !== "retry" && said.kind !== "failed";
  const add = useRef<HTMLDivElement>(null);
  const addButton = () => add.current?.querySelector("button");
  const status = (
    <PhotoStatusCell
      date={card.day}
      place="card"
      quiet={quiet}
      onOpenSheet={(id) => onOpenSheet(card.day, id, addButton)}
      onRetry={() => addButton()?.focus({ preventScroll: true })}
    />
  );
  return (
    <Card variant="flat" data-slot="moment-card" data-day={card.day} className="gap-1 p-2">
      {card.photos.length > 0 && (
        <div className="relative">
          <MemoriesStack
            label={m.growth_moments_photos({ date })}
            onOpen={onView}
            more={card.morePhotos}
            moreHidden={said !== undefined}
            className="w-full px-3 pt-3"
            pictures={card.photos.map((photo) => (
              <PhotoThumb key={photo} photoId={photo} size="fill" className="h-full" />
            ))}
          />
          <div
            data-slot="card-photo-status"
            className={cx(
              "pointer-events-none absolute inset-x-0 bottom-[5px] h-target",
              plain && !large && "pr-4",
            )}
          >
            {status}
          </div>
        </div>
      )}
      <div className="relative flex flex-col">
        <Pressable
          aria-label={m.growth_moments_open({ date })}
          onClick={() => {
            openDayAnew(card.day);
            void navigate({ to: "/day/$date", params: { date: card.day } });
          }}
          className="flex flex-col gap-1 rounded-control p-2 text-left transition-colors duration-instant ease-out hover:bg-accent active:bg-accent motion-reduce:transition-none"
        >
          <span className="flex min-h-7 items-center justify-between gap-2">
            <span className="tabular text-label font-bold text-muted-foreground">{date}</span>
            {card.mood !== undefined && <EmotionFaceById emotionId={card.mood} size={28} />}
          </span>
          {lines.map((line, index) => (
            <span key={index} title={line} className="line-clamp-2 break-words text-body">
              {line}
            </span>
          ))}
        </Pressable>
        {card.photos.length === 0 && (
          <div
            data-slot="card-photo-status"
            className={cx(
              "pointer-events-none absolute inset-x-0 -bottom-1 h-target",
              plain && "pr-2",
            )}
          >
            {/* the card's own face under what is said, so it does not read as one with the words below it */}
            <span
              aria-hidden
              className={cx(
                "absolute inset-x-0 bg-tile transition-opacity duration-fast motion-reduce:transition-none",
                large ? "bottom-0 h-9" : "inset-y-1",
                said === undefined && "opacity-0",
              )}
            />
            <div className="relative">{status}</div>
          </div>
        )}
      </div>
      <div ref={add} onChangeCapture={() => onPick(card.day)}>
        <DayPhotoAdd date={card.day} />
      </div>
    </Card>
  );
}
