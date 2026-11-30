import type { ReactNode } from "react";
import { cx } from "../lib/classes/index.ts";

/**
 * The name of a section of a screen (the day's schedule, the routines, the mood): `text-subtitle` (17px), bold, and nothing
 * drawn around or under it. A heading of level two; `id` is for the `aria-labelledby` of the section it names.
 */
export function SectionTitle({
  id,
  className,
  children,
}: {
  readonly id?: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <h2 id={id} className={cx("text-subtitle font-bold text-foreground", className)}>
      {children}
    </h2>
  );
}
