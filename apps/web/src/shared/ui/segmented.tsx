import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { cn } from "cn";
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
 * One choice of a few, as a row of 44px buttons: a radio group, which is what it is (one selection that cannot be
 * emptied). Tab enters it once, and the arrow keys move to the next one and choose it, as the browser's own radios
 * do (a group of toggle buttons moved the focus only, so a keyboard needed Space after every arrow). The chosen one
 * is the card face with one 2px line of ink inside its edge (`selected-mark`, D60), and that mark is one for the group:
 * it glides to the one that is chosen (D86). The filled `primary` is the one button that does the act, and a choice
 * never looks like it. The shape of a choice is decided here and nowhere else.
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
    if (!autoFocus) return undefined;
    // Base UI numbers its radios after the first commit; a focus before that is taken for the item at -1, which leaves
    // the group with no tab stop and no arrow keys. So the focus waits one microtask, until they are numbered.
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const radios = [...(group.current?.querySelectorAll<HTMLElement>("[role=radio]") ?? [])];
      (radios.find((radio) => radio.getAttribute("aria-checked") === "true") ?? radios[0])?.focus({
        preventScroll: true,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [autoFocus]);
  return (
    <RadioGroup
      {...aria}
      ref={group}
      disabled={disabled}
      value={value}
      onValueChange={(next) => {
        const chosen = options.find((option) => option.value === next);
        if (chosen !== undefined) onValueChange(chosen.value);
      }}
      className={cn("relative flex w-full gap-2", disabled && "opacity-50", className)}
    >
      {/* the one `selected-mark` of the group: it glides to the chosen one (a group that is faded away stands at its new one) */}
      <GlideMark
        target="[role=radio][aria-checked=true]"
        still={disabled}
        className="selected-mark rounded-md"
      />
      {options.map((option) => (
        <Radio.Root
          key={option.value}
          value={option.value}
          className="flex h-target flex-1 cursor-pointer data-disabled:cursor-default items-center justify-center rounded-md border border-input bg-card text-body font-medium transition-colors outline-none hover:bg-muted data-checked:border-transparent data-checked:font-bold data-checked:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {/* the words are drawn over the mark that is under the chosen one */}
          <span className="relative">{option.label}</span>
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
