import type { EmotionState } from "@nabom/domain";
import { useLineDraft } from "~/shared/outbox/index.ts";
import { useEffect, useMemo, useRef } from "react";
import {
  EmotionFace,
  EmotionName,
  useEmotions,
  useRecordActions,
} from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { AddLine, Badge, Item, ReorderList } from "~/shared/ui/index.ts";

/** The key of the line to add on, when the focus is to go there. */
export const ADD_LINE = "add";

/** Where the focus goes once the list is drawn again: a row's id or `ADD_LINE`; `n` asks again for the same place. */
export interface ListFocus {
  readonly key: string;
  readonly n: number;
}

/**
 * The emotions in the person's order, each to open (to change) and to carry to another place by its handle (or 위로 and
 * 아래로 from the keyboard), and at the end the line to write the next one on. A deleted emotion is not on it: it is
 * read only for the days that were given it. The row that leaves is folded away as any row of a `ReorderList` is.
 */
export function EmotionList({
  focus,
  onAdd,
  onEdit,
}: {
  readonly focus?: ListFocus | undefined;
  /** A name typed on the last line: the form that adds an emotion opens with it (it asks the emoji too). */
  readonly onAdd: (name: string) => void;
  readonly onEdit: (emotion: EmotionState) => void;
}) {
  const { emotions: all } = useEmotions();
  const emotions = useMemo(() => all.filter((emotion) => emotion.deleted !== true), [all]);
  const actions = useRecordActions();
  const writing = useLineDraft("emotions");
  const list = useRef<HTMLDivElement>(null);
  /* after the form's page has gone and given the focus back to the row that opened it, which is leaving */
  useEffect(() => {
    if (focus === undefined) return;
    const target =
      focus.key === ADD_LINE
        ? list.current?.querySelector<HTMLElement>("input")
        : list.current?.querySelector<HTMLElement>(
            `[data-key="${CSS.escape(focus.key)}"] [data-slot="item"]`,
          );
    target?.focus();
  }, [focus]);
  return (
    <div ref={list} className="flex flex-col">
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
            title={<EmotionName name={emotion.name} className="line-clamp-2 text-foreground" />}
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
          draft={writing}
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
