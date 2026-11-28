import { motion } from "motion/react";
import type { EmotionState } from "@nabom/domain";
import { EmotionFace } from "../emotion-face.tsx";
import { m } from "~/shared/i18n/index.ts";
import { Choice, ChoiceGroup } from "~/shared/ui/index.ts";

/**
 * The faces to choose the day's emotion from, five to a row, each with its name. The chosen one has a ring and a bold
 * name; pressing it again takes the choice off, pressing another changes it. The face grows by 6% in 100ms when it is
 * chosen (`motion`; none when motion is reduced).
 */
export function MoodFaces({
  emotions,
  selectedId,
  onChoose,
}: {
  readonly emotions: ReadonlyArray<EmotionState>;
  readonly selectedId: string | undefined;
  readonly onChoose: (emotion: EmotionState) => void;
}) {
  return (
    <ChoiceGroup
      aria-label={m.record_mood_group()}
      value={selectedId ?? null}
      onValueChange={(next) => {
        const chosen = emotions.find((emotion) => emotion.id === next);
        if (chosen !== undefined) onChoose(chosen);
      }}
      className="grid w-full grid-cols-5 gap-x-2 gap-y-2"
    >
      {emotions.map((emotion) => {
        const selected = selectedId === emotion.id;
        return (
          <Choice
            key={emotion.id}
            value={emotion.id}
            // the chosen one pressed again takes the choice off: a radio does not change then, so this is its own press
            onClick={() => {
              if (selected) onChoose(emotion);
            }}
            className="group flex h-auto flex-col items-center justify-start gap-1 rounded-surface px-0 py-1 font-normal"
          >
            <motion.span
              animate={{ scale: selected ? 1.06 : 1 }}
              transition={{ duration: 0.1, ease: "easeOut" }}
              className="rounded-full ring-offset-2 ring-offset-background transition-transform duration-100 ease-out group-active:scale-95 group-data-checked:ring-2 group-data-checked:ring-primary motion-reduce:transition-none"
            >
              <EmotionFace emotion={emotion} size={52} decorative />
            </motion.span>
            <span className="max-w-full truncate text-caption text-foreground group-data-checked:font-bold group-data-checked:text-primary-text">
              {emotion.name}
            </span>
          </Choice>
        );
      })}
    </ChoiceGroup>
  );
}
