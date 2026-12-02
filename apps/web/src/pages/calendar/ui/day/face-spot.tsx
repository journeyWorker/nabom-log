import { useState } from "react";
import { EmotionFace, useDayRecord, useEmotions } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { IconFace } from "~/shared/ui/art/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { Button } from "~/shared/ui/index.ts";

/**
 * What names the door to the look back (this one, or the evening question's `돌아보기` while it stands in its place), for
 * the focus to come back to when the look back closes over the day (J-5 and J-8 of the design review of 2026.12.02-7).
 */
export const REVIEW_OPENER = "face-spot";
/** What the door is made of: the face (a drawn one while there is no emotion) and the word, in a pill that is 44px tall. */
const DOOR = "pr-3 pl-2 font-bold";

/**
 * The door to the look back, at the right end of the date line: an outline pill (`Button`) with the day's face and the
 * word `돌아보기`, 44px tall. The face is the emotion of the day once there is one and a drawn face before. Today and the
 * days gone by have it; a day ahead holds the place and draws nothing, so the line does not change between days.
 *
 * While the evening question stands (`aside`) its `돌아보기` is the day's one door to the look back: this one holds its
 * place and draws nothing, as on a day ahead, and comes back in that place (fading in, 200ms) when the question is closed
 * with `×` (C-4 of the design review of 2026.12.02-3: two buttons of one name 140px apart, for one thing).
 */
export function FaceSpot({
  date,
  aside = false,
  onPress,
}: {
  readonly date: LocalDate;
  /** The evening question stands and is the door: this one holds its place only. */
  readonly aside?: boolean;
  readonly onPress: () => void;
}) {
  const record = useDayRecord(date);
  const emotions = useEmotions();
  /* it was aside on this page: when it comes back it fades in where it stood, the door the question left */
  const [wasAside, setWasAside] = useState(aside);
  if (aside && !wasAside) setWasAside(true);
  if (date > todayOf() || aside)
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
      {...openerProps(REVIEW_OPENER)}
      variant="outline"
      size="touch"
      aria-label={
        emotion === undefined ? m.day_face_add() : m.day_face_open({ name: emotion.name })
      }
      onClick={onPress}
      className={cx(
        DOOR,
        wasAside && "animate-in fade-in-0 duration-base motion-reduce:animate-none",
      )}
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
