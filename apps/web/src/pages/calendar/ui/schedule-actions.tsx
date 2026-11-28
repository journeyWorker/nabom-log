import { m } from "~/shared/i18n/index.ts";
import { IconTrash } from "~/shared/ui/art/index.ts";
import { Button } from "~/shared/ui/index.ts";

/**
 * `미루기` and `삭제` under the fields of a plan, in the same two places whatever the plan is and whatever is typed:
 * they are enabled or not, and never drawn in or out. A plan that is done has nothing to postpone: its place is held
 * (the room of the button, empty), so `삭제` does not move for it either.
 */
export function ScheduleActions({
  canPostpone,
  placeHeld,
  onPostpone,
  onDelete,
}: {
  /** The plan is not done and not postponed: the button is on. */
  readonly canPostpone: boolean;
  /** The plan is done: the button is not drawn, its place is. */
  readonly placeHeld: boolean;
  readonly onPostpone: () => void;
  readonly onDelete: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-4">
      {placeHeld ? (
        <div aria-hidden className="h-11" />
      ) : (
        <Button
          variant="outline"
          size="touch"
          disabled={!canPostpone}
          onClick={onPostpone}
          className="w-full"
        >
          {m.day_postpone()}
        </Button>
      )}
      <Button variant="destructive-text" size="touch" onClick={onDelete} className="w-full">
        <IconTrash size={20} />
        {m.common_delete()}
      </Button>
    </div>
  );
}
