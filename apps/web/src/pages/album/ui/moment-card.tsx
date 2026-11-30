import { useNavigate } from "@tanstack/react-router";
import type { MomentCard as Moment } from "@nabom/domain";
import { EmotionFaceById, PhotoThumb } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday } from "~/shared/lib/dates.ts";
import { Item } from "~/shared/ui/index.ts";

/**
 * A day with a photo or a diary: its date, its top mood, the first two lines of the diary (or the day's line when it
 * has no diary), the first three photos and how many more there are. The whole card is one press, and it opens the
 * day's page. Nothing on it judges the day.
 */
export function MomentCard({ card }: { readonly card: Moment }) {
  const navigate = useNavigate();
  const lines = card.diaryLines ?? (card.line === undefined ? [] : [card.line]);
  return (
    <li>
      <Item
        variant="card"
        aria-label={m.growth_moments_open({ date: formatShortWeekday(card.day) })}
        onClick={() => void navigate({ to: "/day/$date", params: { date: card.day } })}
        className="py-1"
        title={
          <span className="flex flex-col gap-2">
            <span className="flex items-center justify-between gap-3">
              <span className="tabular text-label font-medium text-muted-foreground">
                {formatShortWeekday(card.day)}
              </span>
              {card.mood !== undefined && <EmotionFaceById emotionId={card.mood} size={28} />}
            </span>
            {lines.length > 0 && (
              <span className="flex flex-col">
                {lines.map((line, index) => (
                  <span key={index} title={line} className="line-clamp-2 break-words text-body">
                    {line}
                  </span>
                ))}
              </span>
            )}
            {card.photos.length > 0 && (
              <span className="flex items-center gap-2">
                {card.photos.map((photo) => (
                  <PhotoThumb key={photo} photoId={photo} size={64} />
                ))}
                {card.morePhotos > 0 && (
                  <span className="tabular text-label text-muted-foreground">
                    {m.growth_moments_more_photos({ count: card.morePhotos })}
                  </span>
                )}
              </span>
            )}
          </span>
        }
      />
    </li>
  );
}
