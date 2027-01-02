import { cx } from "../lib/classes/index.ts";
import { Input } from "./input.tsx";

/**
 * A field that is written on the thing it names (D48): no edge, no face of its own, one line of text tall (the new
 * block of the time axis is the field), or as tall as the row it is the line of (`row`: the line a list is written on).
 * Its name is for a reader (`label`); the person sees where it stands. The text is 16px at least (a smaller one makes iOS
 * Safari zoom in).
 */
export function InlineField({
  label,
  value,
  onValueChange,
  onBlur,
  maxLength,
  autoFocus = false,
  enterKeyHint,
  placeholder,
  height = "line",
  disabled = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly onBlur?: () => void;
  readonly maxLength?: number;
  readonly autoFocus?: boolean;
  readonly enterKeyHint?: "enter" | "done" | "send";
  /** What stands in the empty field, seen only (the name is `label`). */
  readonly placeholder?: string;
  /** `line`: one line of text tall, on a block; `row`: as tall as the 48px row it fills, so the whole row is its target. */
  readonly height?: "line" | "row";
  readonly disabled?: boolean;
}) {
  return (
    <Input
      aria-label={label}
      value={value}
      onChange={(event) => onValueChange(event.target.value)}
      onBlur={onBlur}
      maxLength={maxLength}
      autoFocus={autoFocus}
      autoComplete="off"
      enterKeyHint={enterKeyHint}
      placeholder={placeholder}
      disabled={disabled}
      className={cx(
        "min-h-0 rounded-none border-0 bg-transparent p-0 text-body font-bold shadow-none focus-visible:border-0 focus-visible:ring-0 md:text-base",
        height === "row" ? "h-row" : "h-6",
      )}
    />
  );
}
