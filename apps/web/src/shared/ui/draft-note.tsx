import { m } from "../i18n/index.ts";
import { Fade } from "./motion/fade.tsx";
import { Button } from "./waiting-button.tsx";

/**
 * The words a page of its own says on the right end of its first field's label when it opened on what was typed on an
 * earlier visit (a `usePageDraft` that is `restored`): it says whose words these are, and `되돌리기` puts the fields back
 * to what they were. It is in the label's line and as tall as the label (14px; the button's 44px overlaps the room
 * around it), so it is there or not there and the field under it stands where it stood: every form's first field
 * starts at the same place. Give it to the first field (`TextField` `note`, or the end of the label of the field).
 */
export function DraftNote({
  restored,
  onRevert,
}: {
  readonly restored: boolean;
  readonly onRevert: () => void;
}) {
  return (
    <Fade inline face={restored && "draft"}>
      <span className="flex h-3.5 min-w-0 items-center justify-end gap-2 text-caption text-muted-foreground">
        <span className="truncate">{m.common_draft_restored()}</span>
        <Button
          variant="link"
          size="touch"
          className="-my-4.5 h-target shrink-0 px-2"
          onClick={onRevert}
        >
          {m.common_undo()}
        </Button>
      </span>
    </Fade>
  );
}
