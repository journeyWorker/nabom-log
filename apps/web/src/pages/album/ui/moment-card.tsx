import { useNavigate } from "@tanstack/react-router";
import type { MomentCard as Moment } from "@nabom/domain";
import { DayPhotoAdd, EmotionFaceById, PhotoThumb } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday } from "~/shared/lib/dates.ts";
import { openDayAnew } from "~/shared/lib/day-place.ts";
import { Card, MemoriesStack, Pressable } from "~/shared/ui/index.ts";

/**
 * A day with a photo or a diary, one brick of the album's wall (a `Card` on the tile face): the day's photos as a pile
 * (Avara's `memories-card`, the first in front and the next two tilted behind it, `+2장` for the rest), and under it the
 * date, its top mood and the first two lines of the diary (or the day's line when it has no diary). The pile opens the
 * photos large (`onView`, the first one shown); the words open the day's page. Even a day with just words can add photos.
 */
export function MomentCard({
  card,
  onView,
}: {
  readonly card: Moment;
  /** The pile was pressed: the day's photos open large. */
  readonly onView: () => void;
}) {
  const navigate = useNavigate();
  const lines = card.diaryLines ?? (card.line === undefined ? [] : [card.line]);
  const date = formatShortWeekday(card.day);
  return (
    <Card variant="flat" data-slot="moment-card" className="gap-1 p-2">
      {card.photos.length > 0 && (
        <MemoriesStack
          label={m.growth_moments_photos({ date })}
          onOpen={onView}
          more={card.morePhotos}
          className="w-full px-3 pt-3"
          pictures={card.photos.map((photo) => (
            <PhotoThumb key={photo} photoId={photo} size="fill" className="h-full" />
          ))}
        />
      )}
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
      <DayPhotoAdd date={card.day} alertAlign="stretch" />
    </Card>
  );
}
