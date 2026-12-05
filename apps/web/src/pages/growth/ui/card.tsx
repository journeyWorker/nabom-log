import type { ReactNode } from "react";
import { IconChevronRight } from "~/shared/ui/art/index.ts";
import { Card as Surface, Pressable, Skeleton } from "~/shared/ui/index.ts";
import { Fade } from "~/shared/ui/motion/index.ts";

/**
 * A card of the month, the shared `Card` on the tile face (`flat`): its label, and its body. The frame stays while the
 * body is read, as tall as the body will be (`placeholder` is its height), so reading it moves nothing. A card that
 * cannot be read is not drawn: the screen says so once, for all of them.
 */
export function Card({
  title,
  pending,
  placeholder,
  onOpen,
  children,
}: {
  readonly title: string;
  readonly pending: boolean;
  /** The height of the body while it is read: a class of the spacing scale. */
  readonly placeholder: string;
  /** The card opens a screen of its own (the routines): its head is the button that does. */
  readonly onOpen?: () => void;
  readonly children?: ReactNode;
}) {
  const head = <h2 className="text-label font-bold text-muted-foreground">{title}</h2>;
  return (
    <section>
      <Surface variant="flat" className="gap-3 px-4 py-3">
        {onOpen === undefined ? (
          head
        ) : (
          <Pressable
            onClick={onOpen}
            className="-my-2 flex items-center justify-between rounded-chip"
          >
            {head}
            <IconChevronRight size={20} aria-hidden className="text-muted-foreground" />
          </Pressable>
        )}
        <Fade face={pending ? "pending" : "loaded"} fit>
          {pending ? <Skeleton aria-hidden className={`${placeholder} w-full`} /> : children}
        </Fade>
      </Surface>
    </section>
  );
}
