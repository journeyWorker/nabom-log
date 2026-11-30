import { useLayoutEffect, useRef } from "react";
import type * as React from "react";
import { cn } from "../lib/classes/index.ts";
import { lockForm, scopeOf } from "../lib/form-lock.ts";
import { Button as BaseButton } from "./button.tsx";
import { Spinner } from "./spinner.tsx";

type BaseProps = React.ComponentProps<typeof BaseButton>;

/**
 * The button of the screens: `button.tsx`'s, with the look of a wait. A button whose click begins something to be
 * waited for is given `pending` (true or false: a button that is given it is one that waits) and is `pending` while it
 * is waited for. It then takes no click and no Enter in a field of its form, keeps its place and its focus (a disabled
 * one drops the focus), tells a reader it is busy (`aria-busy`) and unavailable (`aria-disabled`) and looks it: the fill
 * and the label at 40%, a turning mark beside the label, no face of a press. The mark has no room of its own, beside the
 * label and outside its width, so the label does not move when the wait begins and ends. Every screen's button is this
 * one; a screen does not draw a wait of its own on a button.
 *
 * The wait is not the native `disabled` (which drops the focus): the button stays in the tab order with `aria-disabled`,
 * and its click is cancelled here, which also cancels the submit of its form (Enter in a field clicks the form's
 * submit button, and a cancelled click submits nothing).
 *
 * The wait is the form's, not the button's alone: while a button of a `<form>` (or of a `data-form-scope`, for a screen
 * that is one form without being a `<form>`) is waited for, the other fields and buttons of it are locked at half
 * strength and take nothing (`lib/form-lock.ts`); what was typed stays.
 */
export function Button({
  className,
  children,
  pending,
  onClick,
  ...props
}: BaseProps & {
  /** Something begun by this button is being waited for. Leave it out on a button that begins nothing to wait for. */
  readonly pending?: boolean;
}) {
  const waiting = pending === true;
  const own = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    const button = own.current;
    const scope = waiting && button !== null ? scopeOf(button) : null;
    return scope === null ? undefined : lockForm(scope);
  }, [waiting]);
  return (
    <BaseButton
      {...props}
      ref={(element) => {
        own.current = element;
        if (typeof props.ref === "function") props.ref(element);
        else if (props.ref !== undefined && props.ref !== null) props.ref.current = element;
      }}
      onClick={(event) => {
        if (waiting) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
      aria-disabled={waiting ? true : props["aria-disabled"]}
      aria-busy={waiting ? true : undefined}
      data-pending={waiting ? "" : undefined}
      className={cn("data-pending:pointer-events-none data-pending:opacity-40", className)}
    >
      {pending === undefined ? (
        children
      ) : (
        <span className="relative inline-flex items-center justify-center gap-2">
          {children}
          <Spinner
            aria-hidden
            role="presentation"
            aria-label={undefined}
            className={cn(
              "absolute top-1/2 left-full ml-1.5 size-3.5 -translate-y-1/2 transition-opacity duration-fast motion-reduce:transition-none",
              !waiting && "opacity-0",
            )}
          />
        </span>
      )}
    </BaseButton>
  );
}
