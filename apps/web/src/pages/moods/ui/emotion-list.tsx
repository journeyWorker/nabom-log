import type { EmotionState } from "@nabom/domain";
import { EmotionFace, useEmotions, useRecordActions } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { AddLine, Badge, Item, ReorderList } from "~/shared/ui/index.ts";

/**
 * The emotions in the person's order, each to open (to change) and to carry to another place by its handle (or 위로 and
 * 아래로 from the keyboard), and at the end the line to write the next one on.
 */
export function EmotionList({
  onAdd,
  onEdit,
}: {
  /** A name typed on the last line: the form that adds an emotion opens with it (it asks the emoji too). */
  readonly onAdd: (name: string) => void;
  readonly onEdit: (emotion: EmotionState) => void;
}) {
  const { emotions } = useEmotions();
  const actions = useRecordActions();
  return (
    <div className="flex flex-col">
      <ReorderList
        items={emotions}
        keyOf={(emotion) => emotion.id}
        nameOf={(emotion) => emotion.name}
        onReorder={(order) => actions.reorderEmotions(order)}
        rowClassName="border-b border-border"
      >
        {(emotion) => (
          <Item
            aria-label={m.record_emotion_edit({ name: emotion.name })}
            onClick={() => onEdit(emotion)}
            className="min-w-0 flex-1"
            media={<EmotionFace emotion={emotion} size={28} decorative />}
            title={emotion.name}
            actions={
              emotion.hidden ? <Badge variant="secondary">{m.record_hidden()}</Badge> : undefined
            }
          />
        )}
      </ReorderList>
      {/* the line under the list's last line is the list's, straight to its ends (the line's own face is rounded for its focus) */}
      <ul className="border-b border-border">
        <AddLine
          label={m.record_emotion_add()}
          rows={emotions.length}
          onAdd={(name) => {
            onAdd(name);
            return true;
          }}
        />
      </ul>
    </div>
  );
}
