import { EmotionFace, useDayRecord, useEmotions } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { IconFace } from "~/shared/ui/art/index.ts";
import { Pressable } from "~/shared/ui/index.ts";

/** What the door is made of: the day's face (a drawn one while there is no emotion on the day) and the word `돌아보기`. */
const DOOR =
  "flex h-target shrink-0 items-center gap-2 rounded-chip bg-tile pr-3 pl-2 text-label font-bold";

/**
 * The door to the look back, at the right end of the date line: the day's face and the word `돌아보기`, 44px tall. The
 * face is the emotion of the day once there is one and a drawn face before. Today and the days gone by have it; a day
 * ahead holds the place and draws nothing, so the line does not change between days.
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
  if (date > todayOf())
    return (
      <div aria-hidden inert className={`${DOOR} invisible`}>
        <span className="size-7" />
        {m.day_review_door()}
      </div>
    );
  const mood = record.record.mood;
  const emotion = mood === undefined ? undefined : emotions.byId.get(mood);
  return (
    <Pressable
      data-slot="face-slot"
      aria-label={
        emotion === undefined ? m.day_face_add() : m.day_face_open({ name: emotion.name })
      }
      onClick={onPress}
      className={DOOR}
    >
      {emotion === undefined ? (
        <span
          aria-hidden
          className="flex size-7 items-center justify-center rounded-full bg-card text-muted-foreground"
        >
          <IconFace size={22} />
        </span>
      ) : (
        <EmotionFace emotion={emotion} size={28} decorative />
      )}
      <span aria-hidden>{m.day_review_door()}</span>
    </Pressable>
  );
}
