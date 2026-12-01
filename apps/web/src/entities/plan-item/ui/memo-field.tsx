import { MEMO_MAX } from "@nabom/domain";
import { m } from "~/shared/i18n/index.ts";
import { ExternalLink, TextArea } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import { linksOf } from "../model/memo.ts";

/**
 * The note of a plan, standing in a tile of its page (`Tile`, as the place does): lines, 2,000 characters at most (the
 * field takes no more, whatever is typed or pasted). An address in it cannot be pressed inside a field, so the addresses
 * stand under it as a reading of the note: each opens in a new tab. A text that is not an `http(s)` address is not one
 * of them.
 */
export function MemoField({
  value,
  onChange,
}: {
  readonly value: string;
  readonly onChange: (memo: string) => void;
}) {
  const links = linksOf(value);
  return (
    <div className="flex flex-col gap-1">
      <TextArea
        label={m.day_memo_label()}
        value={value}
        onValueChange={onChange}
        maxLength={MEMO_MAX}
        maxLines={8}
        compact
        inTile
      />
      {/* the reading of the addresses comes as they are typed: it gives the fields under it room in 200ms and gives it back (D40) */}
      <Collapse show={links.length > 0} opens={0.2} closes={0.2}>
        <ul aria-label={m.day_memo_links()} className="flex flex-col">
          {links.map((address) => (
            <li key={address}>
              <ExternalLink href={address} label={m.day_memo_link_new_tab({ url: address })}>
                {address}
              </ExternalLink>
            </li>
          ))}
        </ul>
      </Collapse>
    </div>
  );
}
