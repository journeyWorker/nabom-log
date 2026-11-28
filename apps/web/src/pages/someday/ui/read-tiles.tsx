import type { ReactNode } from "react";
import { m } from "~/shared/i18n/index.ts";
import { Button, Skeleton } from "~/shared/ui/index.ts";
import { TILE } from "./tile-group.tsx";

/** The places of a group's tiles while it is read, the height the tiles will have. */
export function WaitingTiles({ rows = 2 }: { readonly rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, row) => (
        <li
          key={row}
          aria-label={m.common_loading()}
          className={`${TILE} flex min-h-row items-center gap-3 bg-tile px-4`}
        >
          <Skeleton className="size-mark rounded-full" />
          <Skeleton className="h-4 w-40" />
        </li>
      ))}
    </>
  );
}

/** What a group says when it could not be read: one line and the way to read it again. */
export function ReadFailedTile({
  message,
  onRetry,
}: {
  readonly message: string;
  readonly onRetry: () => void;
}) {
  return (
    <li role="alert" className={`${TILE} flex min-h-row items-center gap-2 bg-tile pl-4 pr-1`}>
      <span className="min-w-0 flex-1 text-label text-muted-foreground">{message}</span>
      <Button variant="ghost" size="touch" className="shrink-0 px-3" onClick={onRetry}>
        {m.day_reload()}
      </Button>
    </li>
  );
}

/** A group with nothing in it yet says so in a tile of its own, so the group has the same place whether it has tiles or not. */
export function EmptyTile({ children }: { readonly children: ReactNode }) {
  return (
    <li
      className={`${TILE} flex min-h-row items-center bg-tile px-4 text-label text-muted-foreground`}
    >
      {children}
    </li>
  );
}
