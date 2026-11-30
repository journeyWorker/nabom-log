import { Item } from "~/shared/ui/index.ts";

/**
 * A field that is chosen in a sheet, as an `Item` (a line in a tile): its name at the left, what it holds at the right,
 * 48px. `invalid` puts the name in the error colour (the `Item`'s own state); `locked` keeps it from
 * opening. A sheet gives the focus back to this row when it closes.
 */
export function PickRow({
  label,
  value,
  onPress,
  locked = false,
  invalid = false,
  indent = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly onPress: () => void;
  readonly locked?: boolean;
  readonly invalid?: boolean;
  /** A line under another (the start and the end of a time stand under `시간`). */
  readonly indent?: boolean;
}) {
  return (
    <Item
      aria-label={`${label} ${value}`}
      title={label}
      actions={value}
      invalid={invalid}
      disabled={locked}
      onClick={onPress}
      className={indent ? "pl-8" : undefined}
    />
  );
}
