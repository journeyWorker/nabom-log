import type { ReactNode } from "react";
import { cn } from "cn";
import { Alert, AlertDescription, AlertTitle } from "./alert.tsx";

/**
 * The face of each tone is the colour role of the same name (`tokens.css`): the surface, the text on it, and for
 * `warning` the mark of its icon. `warning` is a condition that stands in the way and can pass (no connection, an app
 * that is out of date), `error` is what failed and needs the person (the writes the server refused), `success` is what
 * went well, `info` is a plain fact. The same roles colour the status slot's disc.
 */
const TONES = {
  warning: "bg-warning text-warning-foreground [&_[data-slot=banner-icon]]:text-warning-mark",
  error: "bg-error text-error-foreground",
  success: "bg-success text-success-foreground",
  info: "bg-info text-info-foreground",
} as const;

export type BannerTone = keyof typeof TONES;

/**
 * A strip that states a condition in the flow of the screen it is about (an install guide, a note under a list) with at
 * most one action. It is shadcn's `Alert` laid out as a row: shadcn pins the action at the top corner for a small button,
 * and here the action is a 44px one beside the words. What is true about the device (no connection, writes waiting,
 * writes refused) is not said by a banner: that is the status slot of the head (`StatusSlot`), which moves nothing.
 */
export function Banner({
  icon,
  title,
  children,
  action,
  tone = "info",
  role,
}: {
  readonly icon?: ReactNode;
  /** The condition in a few words, when the sentence under it needs one. */
  readonly title?: string;
  readonly children?: ReactNode;
  readonly action?: ReactNode;
  readonly tone?: BannerTone;
  readonly role?: "status" | "alert";
}) {
  return (
    <Alert
      role={role}
      className={cn(
        "flex min-h-target items-center gap-3 border-0 px-page",
        /* a line of words is the 44px of the band; one with a title and an action is as tall as they are */
        title === undefined ? "py-0" : "py-2",
        TONES[tone],
      )}
    >
      {icon !== undefined && (
        <span aria-hidden data-slot="banner-icon" className="shrink-0">
          {icon}
        </span>
      )}
      <div className="min-w-0 flex-1">
        {title !== undefined && <AlertTitle>{title}</AlertTitle>}
        {children !== undefined && (
          <AlertDescription className={cn("text-inherit", title !== undefined && "text-caption")}>
            {children}
          </AlertDescription>
        )}
      </div>
      {action}
    </Alert>
  );
}
