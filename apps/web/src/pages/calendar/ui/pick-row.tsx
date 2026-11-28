import { ListRow } from "~/shared/ui/index.ts";

/**
 * A field that is chosen in a sheet: its name at the left, what it holds at the right, 48px and the
 * width of the page, with a rule under it. `invalid` puts the value in the error colour; `locked` keeps it from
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
    <ListRow
      aria-label={`${label} ${value}`}
      title={label}
      trailing={value}
      invalid={invalid}
      disabled={locked}
      onClick={onPress}
      className={indent ? "border-b border-border px-0 pl-4" : "border-b border-border px-0"}
    />
  );
}
