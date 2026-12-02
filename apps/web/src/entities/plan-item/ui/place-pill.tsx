import type { ComponentProps } from "react";
import { m } from "~/shared/i18n/index.ts";
import { Pressable } from "~/shared/ui/index.ts";

/**
 * `날짜에 놓기` at the end of a to-do's line that has no day: a 44px target holding a smaller pill on the tile face, so it
 * reads as a button and not as a second line. It is the one way a line says it can be put on a day, the same on the 할 일
 * tab's 언젠가 and in the 언젠가 column beside the day (C-2 of the design review of 2026.12.02-3); what a press does is
 * the screen's (the place screen opens, or the to-do is in hand beside the day). Its name says which to-do it is.
 */
export function PlacePill(props: Omit<ComponentProps<typeof Pressable>, "children" | "className">) {
  return (
    <Pressable
      {...props}
      className="group mr-1 flex shrink-0 items-center rounded-full px-1 focus-visible:ring-inset"
    >
      <span className="rounded-full bg-tile px-3 py-1.5 text-label font-medium text-foreground transition-transform duration-75 ease-out group-active:scale-95 motion-reduce:transition-none">
        {m.someday_promote()}
      </span>
    </Pressable>
  );
}
