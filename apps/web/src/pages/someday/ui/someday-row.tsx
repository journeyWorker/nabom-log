import type { SomedayItem } from "../model/use-someday-items.ts";
import { m } from "~/shared/i18n/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { StickerSlot } from "~/shared/ui/art/index.ts";
import { ListRow } from "~/shared/ui/index.ts";
import { subtitleOf } from "../model/subtitle.ts";

/** The dotted place of a plan not done yet, the same as an open line of the day. */
const MARK = 28;

/**
 * One plan waiting in 언젠가, a pencil-ruled line like a line of the day: the dotted place, the title (two lines at
 * most), the category and the day it was put off from in quiet letters, and the way in.
 */
export function SomedayRow({
  item,
  onOpen,
}: {
  readonly item: SomedayItem;
  readonly onOpen: () => void;
}) {
  return (
    <li className="border-b border-border">
      <ListRow
        {...openerProps(item.id)}
        aria-label={m.someday_detail({ title: item.title })}
        onClick={onOpen}
        leading={<StickerSlot size={MARK} />}
        title={item.title}
        subtitle={subtitleOf(item)}
      />
    </li>
  );
}
