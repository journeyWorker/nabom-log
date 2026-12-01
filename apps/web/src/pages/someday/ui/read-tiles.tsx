import { m } from "~/shared/i18n/index.ts";
import { Button, Item, Skeleton } from "~/shared/ui/index.ts";
import { TILE, TILE_ROWS } from "./tile-group.tsx";

/**
 * The places of a group's lines while it is read, made of the line itself (`Item`), so a place is as tall as the line
 * that comes: 48px for a title, 56px with the quiet line under it (`described`), and the group's last line (the line that
 * writes a new one) at its own 48px. How many lines come is not known before the read: the list draws the groups under
 * a group only once it is read (`TodoList`), so a count that differs moves nothing on the screen.
 */
export function WaitingTiles({
  rows,
  described = false,
  withAddLine = false,
}: {
  readonly rows: number;
  /** The lines that come have a quiet line under their title (an event's day, a routine's weekdays). */
  readonly described?: boolean;
  /** The group's last line (the line that writes a new one) is there too, so that it does not come in after the read. */
  readonly withAddLine?: boolean;
}) {
  return (
    <ul className={TILE_ROWS}>
      {Array.from({ length: rows }, (_, row) => (
        <li key={row} aria-label={m.common_loading()} className={TILE}>
          <Item
            media={<Skeleton className="size-mark rounded-full" />}
            title={
              <span>
                <Skeleton className="inline-block h-4 w-40 max-w-full align-middle" />
              </span>
            }
            description={
              described ? <Skeleton className="inline-block h-3 w-24 align-middle" /> : undefined
            }
          />
        </li>
      ))}
      {withAddLine && <li aria-hidden className={`${TILE} min-h-row`} />}
    </ul>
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
    <div role="alert" className={`${TILE} flex min-h-row items-center gap-2 pl-4 pr-1`}>
      <span className="min-w-0 flex-1 text-label text-muted-foreground">{message}</span>
      <Button variant="ghost" size="touch" className="shrink-0 px-3" onClick={onRetry}>
        {m.day_reload()}
      </Button>
    </div>
  );
}
