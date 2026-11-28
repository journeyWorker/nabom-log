import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { MemoField } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import { IconTrash } from "~/shared/ui/art/index.ts";
import {
  Button,
  ConfirmDialog,
  DraftNote,
  ErrorState,
  LocalWait,
  PageShell,
  SaveSlot,
  Skeleton,
  TextField,
  usePageBack,
} from "~/shared/ui/index.ts";
import { SomedayEditFields } from "../model/drafts.ts";
import { useSomedayItems, type SomedayItem } from "../model/use-someday-items.ts";
import { PlaceSheet } from "./place-sheet.tsx";

/**
 * A to-do with no day, at the address of its id (`/someday/$id`): its title and its note, and under them `날짜에 놓기`
 * (the day is chosen in a sheet) and `버리기` (after one question). It stands in the column at the right of the 할 일 tab
 * from 600px and is the whole screen under it. Each of the three leaves the page, back to where it was opened from.
 */
export function SomedayEditPage({ id }: { readonly id: string }) {
  return (
    <PageShell
      title={m.common_tab_todo()}
      fallback={{ to: "/someday" }}
      placement="side"
      sideLabel={m.common_tab_todo()}
    >
      <ItemLoader id={id} />
    </PageShell>
  );
}

function ItemLoader({ id }: { readonly id: string }) {
  const { items, isError, retry } = useSomedayItems();
  const navigate = useNavigate();
  const item = items?.find((each) => each.id === id);
  /* the to-do stays on the page while it leaves: a placed or discarded one is no longer in the list, and the page is
     not "gone" for that. The read hands out new objects at every render, so a to-do is the same one when its fields are. */
  const [shown, setShown] = useState(item);
  if (item !== undefined && JSON.stringify(item) !== JSON.stringify(shown)) setShown(item);

  if (shown !== undefined) return <Detail key={shown.id} item={shown} />;
  if (items !== undefined)
    return (
      <ErrorState
        title={m.someday_gone()}
        detail={m.someday_gone_detail()}
        exit={{
          label: m.someday_gone_back(),
          /* the page is not left in the history: the way back from the list is not this page again */
          onClick: () => void navigate({ to: "/someday", replace: true }),
        }}
      />
    );
  return isError ? (
    <ErrorState title={m.someday_load_title()} detail={m.errors_load_detail()} onRetry={retry} />
  ) : (
    <Skeleton className="h-40 w-full" />
  );
}

function Detail({ item }: { readonly item: SomedayItem }) {
  const { update, remove } = useScheduleActions();
  const leave = usePageBack();
  /* what is changed is kept on the device until it is saved: back, a reload or a closed app does not take it */
  const draft = usePageDraft({
    page: `someday:${item.id}`,
    schema: SomedayEditFields,
    initial: { title: item.title, memo: item.memo ?? "" },
  });
  const { title, memo } = draft.value;
  const [error, setError] = useState<string | undefined>(undefined);
  const [placing, setPlacing] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  /* 저장 is there only once the title or the note was changed */
  const changed = title.trim() !== item.title || memo !== (item.memo ?? "");

  const save = async (): Promise<void> => {
    const trimmed = title.trim();
    if (trimmed === "") return setError(m.errors_title_required());
    if (!changed || (await update(item.id, { title: trimmed, memo }))) {
      draft.discard();
      leave();
    }
  };

  if (!draft.ready) return <LocalWait className="h-40 w-full" />;

  return (
    <>
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="flex flex-col gap-4">
          <TextField
            label={m.someday_title_label()}
            note={<DraftNote restored={draft.restored} onRevert={draft.revert} />}
            value={title}
            onValueChange={(next) => {
              draft.patch({ title: next });
              setError(undefined);
            }}
            error={error}
          />
          <MemoField value={memo} onChange={(next) => draft.patch({ memo: next })} />
        </div>
        {/* the place is held while nothing is changed: what is under it does not move when 저장 comes */}
        <SaveSlot show={changed} gap={5}>
          <Button type="submit" size="primary" className="w-full">
            {m.common_save()}
          </Button>
        </SaveSlot>
      </form>
      <div className="flex flex-col gap-2 border-t border-border pt-4">
        <Button variant="outline" size="touch" className="w-full" onClick={() => setPlacing(true)}>
          {m.someday_promote()}
        </Button>
        <Button variant="ghost" size="touch" className="w-full" onClick={() => setDiscarding(true)}>
          <IconTrash size={20} />
          {m.someday_discard()}
        </Button>
      </div>

      <PlaceSheet
        placing={placing ? { id: item.id, title: item.title } : undefined}
        onClose={() => setPlacing(false)}
        onPlaced={() => {
          draft.discard();
          leave();
        }}
      />
      <ConfirmDialog
        open={discarding}
        onOpenChange={setDiscarding}
        title={m.someday_discard_title({ title: item.title })}
        detail={m.someday_discard_detail()}
        cancelLabel={m.common_cancel()}
        actions={[
          {
            label: m.someday_discard(),
            onClick: () =>
              void remove(item.id).then((sent) => {
                if (!sent) return;
                draft.discard();
                leave();
              }),
          },
        ]}
      />
    </>
  );
}
