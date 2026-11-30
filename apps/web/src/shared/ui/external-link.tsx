import { cn } from "../lib/classes/index.ts";
import type { ReactNode } from "react";
import { IconExternal } from "./art/index.ts";

/**
 * An address of another site, in a line of 44px: it opens in a new tab and the page it opens cannot reach this one
 * (`noopener noreferrer`). Only `http(s)` addresses are given to it (the caller checks); the text is what the person
 * sees of the address, and `label` is what a reader says (it names the new tab).
 */
export function ExternalLink({
  href,
  label,
  className,
  children,
}: {
  readonly href: string;
  readonly label: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className={cn(
        "flex min-h-target items-center gap-2 rounded-md text-body text-primary-text underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <span className="min-w-0 flex-1 break-all">{children}</span>
      <IconExternal size={20} className="shrink-0" />
    </a>
  );
}
