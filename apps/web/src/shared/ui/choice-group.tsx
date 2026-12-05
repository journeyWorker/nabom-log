import { cn } from "../lib/classes/index.ts";
import { RadioGroup } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";

/**
 * One choice of several that a screen draws its own way (the emotion faces): Radix `RadioGroup` and its radios, with no
 * look of their own but the focus ring and the 44px a target has. A screen reader hears "n of m"; Tab enters the group
 * once and the arrow keys choose the next one. `Segmented` is the same thing drawn as a row of buttons.
 */
export function ChoiceGroup({ className, ...props }: ComponentProps<typeof RadioGroup.Root>) {
  return <RadioGroup.Root className={cn("outline-none", className)} {...props} />;
}

/** A choice in a `ChoiceGroup`. `data-state="checked"` is on the chosen one, for the look to follow. */
export function Choice({ className, ...props }: ComponentProps<typeof RadioGroup.Item>) {
  return (
    <RadioGroup.Item
      className={cn(
        "min-h-target cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      {...props}
    />
  );
}

/**
 * A choice drawn as Avara's `radio-button` (icon-cards): a card on the `tile` face with its picture above its name, at
 * least 44px; the chosen one is `selected-mark` (the card face and the ink's inner line, D60) and its name bold, the
 * same chosen look as everywhere in the app (Avara's purple edge and check are not taken). A press sinks it a little.
 * A name too long for one line (`그럭저럭괜찮음` in a phone's four columns, emotion-more-2 F1) takes a second line and is
 * cut only past it, so the whole of the name is read. The room is kept for the name in bold, so choosing a card never
 * makes its row taller; the cards of a row start at the top, so their pictures stand on one line when one name takes two.
 */
export function ChoiceCard({
  icon,
  label,
  className,
  ...props
}: Omit<ComponentProps<typeof RadioGroup.Item>, "children"> & {
  readonly icon: ReactNode;
  /** The name under the picture (up to two lines). */
  readonly label: ReactNode;
}) {
  const name = "col-start-1 row-start-1 line-clamp-2 text-center text-label";
  return (
    <Choice
      data-slot="choice-card"
      className={cn(
        "group/card flex min-w-0 flex-col items-center justify-start gap-1 rounded-surface bg-tile px-1 py-2 transition-transform duration-instant ease-out active:scale-[0.97] data-[state=checked]:selected-mark motion-reduce:transition-none",
        className,
      )}
      {...props}
    >
      <span aria-hidden className="flex items-center justify-center">
        {icon}
      </span>
      <span className="grid w-full">
        <span aria-hidden className={cn(name, "invisible font-bold")}>
          {label}
        </span>
        <span className={cn(name, "group-data-[state=checked]/card:font-bold")}>{label}</span>
      </span>
    </Choice>
  );
}
