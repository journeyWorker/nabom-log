import type { ReactNode, Ref } from "react";
import { cx } from "../lib/classes/index.ts";
import { MotionRow } from "./motion/index.ts";
import { Button } from "./waiting-button.tsx";

/**
 * One line of what lets someone in as the person (an access key, a login): its name with what marks it beside it, the
 * quiet lines under it (`children`), and the one button that ends it. The button's name carries the line's name, so the
 * lines are not all called the same; a line that is not ended from here has no button. What was ended folds shut: the
 * height and the padding are inside the fold so that nothing holds it open.
 */
export function AccessRow({
  name,
  marks,
  quiet = false,
  end,
  children,
  ref,
}: {
  readonly ref?: Ref<HTMLLIElement> | undefined;
  readonly name: string;
  /** Small words beside the name. */
  readonly marks?: ReactNode;
  /** It lets nobody in any more: nothing in the line asks to be read first. */
  readonly quiet?: boolean;
  readonly end?:
    | {
        readonly label: string;
        /** What a reader is told: the label with the line's name. */
        readonly named: string;
        readonly disabled: boolean;
        /** It was asked of the server, which has not answered. */
        readonly pending: boolean;
        readonly onClick: () => void;
      }
    | undefined;
  readonly children: ReactNode;
}) {
  return (
    <MotionRow ref={ref} className="border-b border-border last:border-b-0">
      <div className="flex min-h-row items-center gap-2 py-2 pl-4 pr-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="flex flex-wrap items-baseline gap-x-2 text-body">
            <span className={cx("break-all", quiet ? "text-muted-foreground" : "font-bold")}>
              {name}
            </span>
            {marks}
          </p>
          {children}
        </div>
        {end !== undefined && (
          <Button
            variant="ghost"
            size="touch"
            disabled={end.disabled}
            pending={end.pending}
            aria-label={end.named}
            onClick={end.onClick}
          >
            {end.label}
          </Button>
        )}
      </div>
    </MotionRow>
  );
}
