import { MEMO_MAX } from "@nabom/domain";
import { m } from "~/shared/i18n/index.ts";
import { TextArea } from "~/shared/ui/index.ts";
import { MemoLinks } from "./memo-links.tsx";

/**
 * The note of a plan, standing in a tile of its page (`Tile`, as the place does): lines, 2,000 characters at most (the
 * field takes no more, whatever is typed or pasted), and the addresses in it (`MemoLinks`).
 */
export function MemoField({
  value,
  onChange,
}: {
  readonly value: string;
  readonly onChange: (memo: string) => void;
}) {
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
      <MemoLinks text={value} />
    </div>
  );
}
