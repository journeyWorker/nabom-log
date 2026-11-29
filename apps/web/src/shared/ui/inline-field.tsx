import { Input } from "./input.tsx";

/**
 * A field that is written on the thing it names (D48): no edge, no face of its own, one line of text tall (the new
 * block of the time axis is the field). Its name is for a reader (`label`); the person sees where it stands.
 * The text is 16px at least (a smaller one makes iOS Safari zoom in).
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
      className="h-6 min-h-0 rounded-none border-0 bg-transparent p-0 text-body font-bold shadow-none focus-visible:border-0 focus-visible:ring-0 md:text-base"
    />
  );
}
