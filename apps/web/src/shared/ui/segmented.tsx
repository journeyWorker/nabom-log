import { cn } from "../lib/classes/index.ts";
import { RadioGroup } from "radix-ui";
import { useEffect, useRef } from "react";
import { GlideMark } from "./motion/glide.tsx";

export interface SegmentedProps<Value extends string> {
  readonly options: ReadonlyArray<{ readonly value: Value; readonly label: string }>;
  /** The chosen one, or `null` before one is chosen (nothing is selected then). */
  readonly value: Value | null;
  readonly onValueChange: (value: Value) => void;
  readonly "aria-label"?: string;
  readonly "aria-labelledby"?: string;
  /** The focus goes to the chosen one when the group is drawn (the first when none is chosen), as a field's `autoFocus` does. */
  readonly autoFocus?: boolean;
  /** The choice cannot be changed now (it does not apply to what is chosen above it): it is drawn faded and takes no press. */
  readonly disabled?: boolean;
  readonly className?: string;
}

/**
 * One choice of a few, as a row of 44px choices: a radio group (Radix `RadioGroup`), which is what it is (one selection
 * that cannot be emptied). Tab enters it once, and the arrow keys move to the next one and choose it, as the browser's
 * own radios do. Its shape is Avara's `toggle-group` (segmented): a concave band (`tile`) with the choices on it and one
 * mark that glides to the chosen one (D86). The mark is the app's one mark of a choice, the card face with one 2px line of
 * ink inside its edge (`selected-mark`, D60), not Avara's white pill. The filled `primary` is the one button that does
 * the act, and a choice never looks like it. The shape of a choice is decided here and nowhere else.
 */
export function Segmented<Value extends string>({
  options,
  value,
  onValueChange,
  className,
  autoFocus = false,
  disabled = false,
  ...aria
}: SegmentedProps<Value>) {
  const group = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!autoFocus) return;
    const radios = [...(group.current?.querySelectorAll<HTMLElement>("[role=radio]") ?? [])];
    (radios.find((radio) => radio.getAttribute("aria-checked") === "true") ?? radios[0])?.focus({
      preventScroll: true,
    });
  }, [autoFocus]);
  return (
    <RadioGroup.Root
      {...aria}
      ref={group}
      disabled={disabled}
      // nothing is chosen yet: a value that no choice has (Radix reads `undefined` as a group that holds its own)
      value={value ?? ""}
      orientation="horizontal"
      onValueChange={(next) => {
        const chosen = options.find((option) => option.value === next);
        if (chosen !== undefined) onValueChange(chosen.value);
      }}
      className={cn(
        "relative flex w-full gap-1 rounded-full bg-tile p-1",
        disabled && "opacity-50",
        className,
      )}
    >
      {/* the one `selected-mark` of the group: it glides to the chosen one (a group that is faded away stands at its new one) */}
      <GlideMark
        target="[role=radio][aria-checked=true]"
        still={disabled}
        className="selected-mark rounded-full"
      />
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          className="flex h-target flex-1 cursor-pointer items-center justify-center rounded-full text-body font-medium text-muted-foreground transition-colors duration-instant outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-disabled:cursor-default data-[state=checked]:font-bold data-[state=checked]:text-foreground motion-reduce:transition-none"
        >
          {/* the words are drawn over the mark that is under the chosen one */}
          <span className="relative">{option.label}</span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
