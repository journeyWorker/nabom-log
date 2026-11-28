import { useState } from "react";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import type { SomedayItem } from "../model/use-someday-items.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShort } from "~/shared/lib/dates.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { StickerSlot } from "~/shared/ui/art/index.ts";
import { ListRow, Pressable } from "~/shared/ui/index.ts";
import { MotionRow } from "~/shared/ui/motion/index.ts";
import { TILE } from "./tile-group.tsx";

/** The dotted place of a to-do not done yet, the same as an open line of the day. */
const MARK = 28;

/** What stands under the title in quiet letters: the day it was put off from, and the first line of its note. */
const noteOf = (item: SomedayItem): string | undefined => {
  const first = item.memo
    ?.split("\n")
    .find((line) => line.trim() !== "")
    ?.trim();
  const parts = [
    ...(item.from === undefined ? [] : [m.someday_from({ date: formatShort(item.from) })]),
    ...(first === undefined ? [] : [first]),
  ];
  return parts.length === 0 ? undefined : parts.join(" · ");
};

/**
 * One to-do with no day, a mint tile: the dotted circle (a press leaves it as what was done today and the line leaves the
 * list), the title (opens the to-do's page; two lines at most, and the day it was put off from in quiet letters under it),
 * and `날짜에 놓기` at the end.
 */
export function SomedayRow({
  item,
  selected,
  onOpen,
  onPlace,
}: {
  readonly item: SomedayItem;
  readonly selected: boolean;
  readonly onOpen: () => void;
  readonly onPlace: () => void;
}) {
  const { checkSomeday } = useScheduleActions();
  const [checking, setChecking] = useState(false);
  const check = (): void => {
    if (checking) return;
    setChecking(true);
    /* a write the device could not keep leaves the line where it is, to be pressed again */
    void checkSomeday(item).finally(() => setChecking(false));
  };
  return (
    <MotionRow
      className={`${TILE} bg-kind-todo-soft ${selected ? "outline-2 -outline-offset-2 outline-selected-outline" : ""}`}
    >
      <div className="flex items-center">
        <Pressable
          aria-label={m.someday_check({ title: item.title })}
          disabled={checking}
          onClick={check}
          className="group flex size-target shrink-0 items-center justify-center rounded-full focus-visible:ring-inset"
        >
          <span className="flex size-mark items-center justify-center transition-transform duration-75 ease-out group-active:scale-92 motion-reduce:transition-none">
            <StickerSlot size={MARK} />
          </span>
        </Pressable>
        <ListRow
          {...openerProps(item.id)}
          aria-label={m.someday_detail({ title: item.title })}
          onClick={onOpen}
          className="min-w-0 flex-1 px-1"
          title={item.title}
          subtitle={noteOf(item)}
        />
        <Pressable
          aria-label={m.someday_place({ title: item.title })}
          onClick={onPlace}
          className="mr-2 shrink-0 rounded-full px-3 text-label font-medium text-primary-text hover:bg-card active:bg-card focus-visible:ring-inset"
        >
          {m.someday_promote()}
        </Pressable>
      </div>
    </MotionRow>
  );
}
