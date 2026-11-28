import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import { IconTrash } from "~/shared/ui/art/index.ts";
import {
  BottomSheet,
  Button,
  ConfirmDialog,
  DatePicker,
  DrawerTitle,
  ErrorState,
  PageShell,
  LocalWait,
  DraftNote,
  SaveSlot,
  Skeleton,
  usePageBack,
} from "~/shared/ui/index.ts";
import { SomedayEditFields } from "../model/drafts.ts";
import { subtitleOf } from "../model/subtitle.ts";
import { useSomedayItems, type SomedayItem } from "../model/use-someday-items.ts";
import { SomedayFields } from "./someday-fields.tsx";

/**
 * `/someday/$id`: a plan waiting in 언젠가: change its title and category, send it to a day (the day is chosen in a
 * sheet), or throw it away after one question. Each of the three leaves the page, back to where it was opened from.
 */
export function SomedayEditPage({ id }: { readonly id: string }) {
  return (
    <PageShell title={m.someday_title()} fallback={{ to: "/someday" }}>
      <ItemLoader id={id} />
    </PageShell>
  );
}

function ItemLoader({ id }: { readonly id: string }) {
  const { items, isError, retry } = useSomedayItems();
  const navigate = useNavigate();
  const item = items?.find((each) => each.id === id);
  /* the plan stays on the page while it leaves: a promoted or discarded one is no longer in the list, and the page is
     not "gone" for that. The read hands out new objects at every render, so a plan is the same one when its fields are. */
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
  const { update, promote, remove } = useScheduleActions();
  const leave = usePageBack();
  /* what is changed is kept on the device until it is saved: back, a reload or a closed app does not take it */
  const draft = usePageDraft({
    page: `someday:${item.id}`,
    schema: SomedayEditFields,
    initial: { title: item.title, category: item.category, memo: item.memo ?? "" },
  });
  const { title, category, memo } = draft.value;
  const [error, setError] = useState<string | undefined>(undefined);
  const [promoting, setPromoting] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  /* 저장 is there only once the title, the category or the note was changed */
  const changed =
    title.trim() !== item.title || category !== item.category || memo !== (item.memo ?? "");

  const save = async (): Promise<void> => {
    const trimmed = title.trim();
    if (trimmed === "") return setError(m.errors_title_required());
    if (!changed || (await update(item.id, { title: trimmed, category, memo }))) {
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
        <p className="tabular text-label text-muted-foreground">{subtitleOf(item)}</p>
        <SomedayFields
          note={<DraftNote restored={draft.restored} onRevert={draft.revert} />}
          title={title}
          category={category}
          memo={memo}
          error={error}
          onTitle={(next) => {
            draft.patch({ title: next });
            setError(undefined);
          }}
          onCategory={(next) => draft.patch({ category: next })}
          onMemo={(next) => draft.patch({ memo: next })}
        />
        {/* the place is held while nothing is changed: what is under it does not move when 저장 comes */}
        <SaveSlot show={changed} gap={5}>
          <Button type="submit" size="primary" className="w-full">
            {m.common_save()}
          </Button>
        </SaveSlot>
      </form>
      <div className="flex flex-col gap-2 border-t border-border pt-4">
        <Button
          variant="outline"
          size="touch"
          className="w-full"
          onClick={() => setPromoting(true)}
        >
          {m.someday_promote()}
        </Button>
        <Button variant="ghost" size="touch" className="w-full" onClick={() => setDiscarding(true)}>
          <IconTrash size={20} />
          {m.someday_discard()}
        </Button>
      </div>

      <BottomSheet open={promoting} onOpenChange={setPromoting}>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <DrawerTitle className="text-title font-bold">{m.someday_promote()}</DrawerTitle>
            <p className="line-clamp-2 break-words text-label text-muted-foreground">
              {item.title}
            </p>
          </div>
          <DatePicker
            onSelect={(date) =>
              void promote(item.id, date).then((sent) => {
                if (!sent) return;
                setPromoting(false);
                draft.discard();
                leave();
              })
            }
          />
        </div>
      </BottomSheet>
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
