import { cn } from "../lib/classes/index.ts";
import type { CSSProperties, ReactNode } from "react";
import { m } from "../i18n/index.ts";
import { IconAlert, IconInfo } from "./art/index.ts";
import { Button } from "./waiting-button.tsx";

/**
 * The colour each tone tints the card with, a role of `tokens.css`: `brand` is the squirrel speaking (the evening question,
 * a word under a plan), `info` a plain fact, `success` what went well, `warning` what stands in the way and can pass (no
 * place to keep records, an app out of date), `error` what failed and needs the person.
 */
const TINT = {
  brand: "var(--primary)",
  info: "var(--notice-foreground)",
  success: "var(--brand)",
  warning: "var(--warning-mark)",
  error: "var(--destructive)",
} as const;

/** The mark of a tone, and its colour: a meaning is never in the colour alone, so a warning and an error have a shape. */
const MARK = {
  brand: { icon: null, text: "text-primary-text" },
  info: { icon: <IconInfo size={20} />, text: "text-notice-foreground" },
  success: { icon: null, text: "text-primary-text" },
  warning: { icon: <IconAlert size={20} />, text: "text-warning-mark" },
  error: { icon: <IconAlert size={20} />, text: "text-destructive" },
} as const;

export type AlertTone = keyof typeof TINT;

/** Avara's soft face: the tone comes in from the left corners over the card, the way light comes in from one side. */
const SOFT =
  "[background-image:radial-gradient(75%_130%_at_0%_100%,color-mix(in_oklch,var(--alert-tone)_22%,transparent),transparent_70%),radial-gradient(45%_100%_at_0%_0%,color-mix(in_oklch,var(--alert-tone)_14%,transparent),transparent_70%)]";

/**
 * Avara's `alert` (soft) in the product's tokens: one card that says what is so and what can be done. A mark or a
 * picture in front (`media`; each tone has its own mark, `null` draws none), the title, the sentence under it
 * (`children`), and what can be done (`action`: one or two 44px buttons), which stands beside the words from 640px and
 * under them on a phone. Every band, question, notice and failed read of the app is this card: the same grammar.
 *
 * `action` stays beside the words on a phone too, where the column has room for it, when it is `compact` (one row of 64px
 * or so: a picture, one sentence and its buttons, for a question that stands over a screen and should take as little of it
 * as it can).
 *
 * The words are never squeezed for the buttons: where the column the card stands in (not the window) cannot keep 9rem
 * for the mark and the words beside them (13rem for a title with a sentence under it, which is more to read), the buttons
 * stand under the words, at the end of their row. The width is of the two together, so a picture that has not loaded yet
 * does not decide where the buttons are (D40).
 *
 * It has no entrance of its own: a card that comes because the person did something opens in its place (the caller's
 * `Collapse`); one that comes on its own (a late read, the connection) is not drawn in the flow at all (D40). `role`:
 * an error is an `alert`; a band that says a state that changes is a `status`; a question is neither.
 */
export function Alert({
  tone = "info",
  media,
  title,
  children,
  action,
  role = tone === "error" ? "alert" : undefined,
  className,
  compact = false,
}: {
  readonly tone?: AlertTone;
  readonly media?: ReactNode;
  readonly title?: ReactNode;
  readonly children?: ReactNode;
  readonly action?: ReactNode;
  readonly role?: "alert" | "status";
  readonly className?: string | undefined;
  readonly compact?: boolean;
}) {
  const mark = media === undefined ? MARK[tone].icon : media;
  const toned: CSSProperties & { "--alert-tone": string } = { "--alert-tone": TINT[tone] };
  return (
    <div
      role={role}
      data-slot="alert"
      data-tone={tone}
      style={toned}
      className={cn(
        "flex w-full flex-wrap gap-3 rounded-surface bg-card text-card-foreground shadow-raised ring-1 ring-border",
        compact ? "items-center p-3" : "items-start p-4",
        SOFT,
        className,
      )}
    >
      {/* the mark and the words are one item of the row: the buttons go under both, never under the mark alone */}
      <div
        className={cn(
          "flex min-w-0 gap-3",
          title !== undefined && children !== undefined ? "flex-[1_1_13rem]" : "flex-[1_1_9rem]",
          compact ? "items-center" : "items-start",
        )}
      >
        {mark !== null && (
          <span
            aria-hidden
            data-slot="alert-media"
            className={cn("flex shrink-0 items-center justify-center", MARK[tone].text)}
          >
            {mark}
          </span>
        )}
        <div className="min-w-0 flex-1">
          {title !== undefined && (
            <p data-slot="alert-title" className="text-body font-bold text-foreground">
              {title}
            </p>
          )}
          {children !== undefined && (
            <div
              data-slot="alert-description"
              className={cn(
                "text-foreground",
                title === undefined ? "text-body font-medium" : "text-label text-foreground/80",
              )}
            >
              {children}
            </div>
          )}
        </div>
      </div>
      {action !== undefined && (
        <div
          data-slot="alert-action"
          className={cn(
            "ms-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2",
            compact ? "" : "max-sm:w-full sm:self-center",
          )}
        >
          {action}
        </div>
      )}
    </div>
  );
}

/** The one way out of a failed read: try it again (`onRetry`, `다시 시도`), or go where it was (`exit`, a short verb). */
export type Way =
  | { readonly onRetry: () => void; readonly exit?: undefined }
  | {
      readonly exit: { readonly label: string; readonly onClick: () => void };
      readonly onRetry?: undefined;
    };

/**
 * A read that failed, or a page of something that is not there (a row deleted on another device): the `error` card
 * with the cause in a title and a line, and the one thing to do. It is `Alert`, with the rule of that case: always a
 * way out, always one.
 */
export function ErrorState({
  title,
  detail,
  onRetry,
  exit,
  className,
}: {
  readonly title: string;
  readonly detail?: string;
  readonly className?: string;
} & Way) {
  return (
    <Alert
      tone="error"
      title={title}
      className={className}
      action={
        <Button variant="outline" size="touch" onClick={exit?.onClick ?? onRetry}>
          {exit?.label ?? m.common_retry()}
        </Button>
      }
    >
      {detail}
    </Alert>
  );
}
