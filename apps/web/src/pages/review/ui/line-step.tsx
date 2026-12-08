import type { EmotionState } from "@nabom/domain";
import { motion } from "motion/react";
import { EmotionFace, EmotionName, LineField } from "~/entities/day-record/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { FACE_LAYOUT } from "./face-layout.ts";
import { useReducedMotion } from "~/shared/ui/motion/index.ts";

/**
 * The one line: the chosen face in its small place at the top left (the big face of the step before flies here) with
 * its name, and the field of the line under it (100 characters, saved as it is written; empty is fine, `다음` goes on).
 * A day with no emotion chosen (the person went on without one) has no face here, only the field.
 */
export function LineStep({
  date,
  emotion,
  held,
  online,
}: {
  readonly date: LocalDate;
  readonly emotion: EmotionState | undefined;
  readonly held: string | undefined;
  readonly online: boolean;
}) {
  const reduce = useReducedMotion();
  return (
    <section className="flex flex-1 flex-col gap-6 py-2">
      {emotion !== undefined && (
        <div className="flex items-center gap-3">
          <motion.span
            {...(reduce ? {} : { layoutId: FACE_LAYOUT })}
            className="block rounded-full"
          >
            <EmotionFace emotion={emotion} size={44} decorative />
          </motion.span>
          <p className="min-w-0 text-title font-bold">
            <EmotionName name={emotion.name} />
          </p>
        </div>
      )}
      <LineField date={date} held={held} online={online} />
    </section>
  );
}
