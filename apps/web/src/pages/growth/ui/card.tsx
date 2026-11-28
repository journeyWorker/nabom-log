import type { ReactNode } from "react";
import { Skeleton } from "~/shared/ui/index.ts";

/**
 * A card of the month: its label, and its body. The frame stays while the body is read, as tall as the body will be
 * (`placeholder` is its height), so reading it moves nothing. A card that cannot be read is not drawn: the screen says
 * so once, for all of them.
 */
export function Card({
  title,
  pending,
  placeholder,
  children,
}: {
  readonly title: string;
  readonly pending: boolean;
  /** The height of the body while it is read: a class of the spacing scale. */
  readonly placeholder: string;
  readonly children?: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-group bg-tile px-4 py-3">
      <h2 className="text-label font-medium text-muted-foreground">{title}</h2>
      {pending ? <Skeleton aria-hidden className={`${placeholder} w-full`} /> : children}
    </section>
  );
}
