import type { EmotionState } from "@nabom/domain";
import { EmotionFace, useEmotions, useRecordActions } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { Button, MoveButtons, Pressable } from "~/shared/ui/index.ts";
import { MotionRow, MotionRows } from "~/shared/ui/motion/index.ts";

/** The emotions in the person's order, each to open (to change) and to move, and the way to add one. */
export function EmotionList({
  onAdd,
  onEdit,
}: {
  readonly onAdd: () => void;
  readonly onEdit: (emotion: EmotionState) => void;
}) {
  const { emotions } = useEmotions();
  const actions = useRecordActions();
  const move = (index: number, by: -1 | 1): void => {
    const order = emotions.map((emotion) => emotion.id);
    const [moved] = order.splice(index, 1);
    if (moved !== undefined) order.splice(index + by, 0, moved);
    void actions.reorderEmotions(order);
  };
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col">
        <MotionRows>
          {emotions.map((emotion, index) => (
            <MotionRow key={emotion.id} className="flex items-center border-b border-border">
              <Pressable
                aria-label={m.record_emotion_edit({ name: emotion.name })}
                onClick={() => onEdit(emotion)}
                className="flex h-row min-w-0 flex-1 items-center gap-3 rounded-none text-left"
              >
                <EmotionFace emotion={emotion} size={28} decorative />
                <span
                  className={`truncate text-body ${emotion.hidden ? "text-muted-foreground" : ""}`}
                >
                  {emotion.name}
                </span>
                {emotion.hidden && (
                  <span className="text-caption text-muted-foreground">{m.record_hidden()}</span>
                )}
              </Pressable>
              <MoveButtons
                first={index === 0}
                last={index === emotions.length - 1}
                upLabel={m.record_up({ name: emotion.name })}
                downLabel={m.record_down({ name: emotion.name })}
                onUp={() => move(index, -1)}
                onDown={() => move(index, 1)}
              />
            </MotionRow>
          ))}
        </MotionRows>
      </ul>
      <Button variant="outline" size="touch" className="w-full" onClick={onAdd}>
        {m.record_emotion_add()}
      </Button>
    </div>
  );
}
