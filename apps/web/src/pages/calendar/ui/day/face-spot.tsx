import { EmotionFace, useDayRecord, useEmotions } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { IconFace } from "~/shared/ui/art/index.ts";
import { Button } from "~/shared/ui/index.ts";

/** What the door is made of: the face (a drawn one while there is no emotion) and the word, in a pill that is 44px tall. */
const DOOR = "pr-3 pl-2 font-bold";

/**
 * The door to the look back, at the right end of the date line: an outline pill (`Button`) with the day's face and the
 * word `돌아보기`, 44px tall. The face is the emotion of the day once there is one and a drawn face before. Today and the
 * days gone by have it; a day ahead holds the place and draws nothing, so the line does not change between days.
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
      <div
        aria-hidden
        inert
        className={`${DOOR} invisible flex h-target shrink-0 items-center gap-2 border text-sm`}
      >
        <span className="size-7" />
        {m.day_review_door()}
      </div>
    );
  const mood = record.record.mood;
  const emotion = mood === undefined ? undefined : emotions.byId.get(mood);
  return (
    <Button
      data-slot="face-slot"
      variant="outline"
      size="touch"
      aria-label={
        emotion === undefined ? m.day_face_add() : m.day_face_open({ name: emotion.name })
      }
      onClick={onPress}
      className={DOOR}
    >
      {emotion === undefined ? (
        <span
          aria-hidden
          className="flex size-7 items-center justify-center rounded-full bg-tile text-muted-foreground"
        >
          <IconFace size={20} className="size-5" />
        </span>
      ) : (
        <EmotionFace emotion={emotion} size={28} decorative />
      )}
      <span aria-hidden>{m.day_review_door()}</span>
    </Button>
  );
}
