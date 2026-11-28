import { IconArrowDown, IconArrowUp } from "./art/index.ts";
import { IconButton } from "./icon-button.tsx";

/**
 * 위로 and 아래로 of a row in a list the person orders: an arrow up and an arrow down of 44px each. The first row has no 위로 and the
 * last no 아래로; their place stays so the rows line up. The labels name the row (`뿌듯함 위로`).
 */
export function MoveButtons({
  first,
  last,
  upLabel,
  downLabel,
  onUp,
  onDown,
}: {
  readonly first: boolean;
  readonly last: boolean;
  readonly upLabel: string;
  readonly downLabel: string;
  readonly onUp: () => void;
  readonly onDown: () => void;
}) {
  return (
    <>
      <span className="size-target shrink-0">
        {!first && (
          <IconButton variant="ghost" label={upLabel} onClick={onUp}>
            <IconArrowUp />
          </IconButton>
        )}
      </span>
      <span className="size-target shrink-0">
        {!last && (
          <IconButton variant="ghost" label={downLabel} onClick={onDown}>
            <IconArrowDown />
          </IconButton>
        )}
      </span>
    </>
  );
}
