import { EmotionFace, useDayRecord, useEmotions } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { Pressable } from "~/shared/ui/index.ts";

/**
 * The door to the look back, at the right end of the date line: a circle of 44px. It is a dashed `＋` on a day that has
 * no emotion, and the day's face once there is one. Today and the days gone by have it; a day ahead holds the place and
 * draws nothing, so the weather beside it does not move between days.
 */
export function FaceSpot({
  date,
  onPress,
}: {
  readonly date: LocalDate;
  readonly onPress: () => void;
}) {
  const record = useDayRecord(date);
  const emotions = useEmotions();
  if (date > todayOf()) return <div aria-hidden className="size-target shrink-0" />;
  const mood = record.record.mood;
  const emotion = mood === undefined ? undefined : emotions.byId.get(mood);
  return (
    <Pressable
      data-slot="face-slot"
      aria-label={
        emotion === undefined ? m.day_face_add() : m.day_face_open({ name: emotion.name })
      }
      onClick={onPress}
      className="flex size-target shrink-0 items-center justify-center rounded-full"
    >
      {emotion === undefined ? (
        <span
          aria-hidden
          className="flex size-9 items-center justify-center rounded-full border-2 border-dashed border-muted-foreground/50 text-muted-foreground"
        >
          <IconPlus size={20} />
        </span>
      ) : (
        <EmotionFace emotion={emotion} size={44} decorative />
      )}
    </Pressable>
  );
}
