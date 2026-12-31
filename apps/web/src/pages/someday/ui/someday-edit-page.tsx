import { Effect } from "effect";
import { Fade } from "~/shared/ui/motion/index.ts";
import { TITLE_MAX } from "@nabom/domain";
import { useId, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { MemoField, placeAddress, useScheduleActions } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import { encodeJsonSync, runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { IconTrash } from "~/shared/ui/art/index.ts";
import {
  Button,
  ConfirmDialog,
  DraftNote,
  ErrorState,
  LocalWait,
  ReadError,
  MissingLine,
  PageFoot,
  PageShell,
  Skeleton,
  Tile,
  Tiles,
  TitleTile,
  useLeaveAsk,
} from "~/shared/ui/index.ts";
import { SomedayEditFields } from "../model/drafts.ts";
import { useSomedayItems, type SomedayItem } from "../model/use-someday-items.ts";

/**
 * A to-do with no day, at the address of its id (`/someday/$id`): the page of a plan's form (its tiles, `저장` in the bar
 * at the foot, enabled once something is changed), with its title and its note, and under them `날짜에 놓기` (the day is
 * chosen on the place screen) and `삭제` (after one question). It stands in the column at the right of the 할 일 tab
 * from 600px and is the whole screen under it. Each of the three leaves the page, back to where it was opened from;
 * leaving with a change that was not saved asks first.
 */
export function SomedayEditPage({ id }: { readonly id: string }) {
  return (
    <PageShell
      title={m.common_tab_todo()}
      fallback={{ to: "/someday" }}
      foot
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
  if (item !== undefined && encodeJsonSync(item) !== encodeJsonSync(shown)) setShown(item);

  const body = () => {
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
      <ReadError title={m.someday_load_title()} onRetry={retry} />
    ) : (
      <Skeleton className="h-40 w-full" />
    );
  };
  return (
    <Fade
      face={
        shown !== undefined ? "item" : items !== undefined ? "gone" : isError ? "error" : "pending"
      }
    >
      {body()}
    </Fade>
  );
}

function Detail({ item }: { readonly item: SomedayItem }) {
  const { update, remove } = useScheduleActions();
  /* what is changed is kept on the device until it is saved: a reload or a closed app does not take it */
  const draft = usePageDraft({
    page: `someday:${item.id}`,
    schema: SomedayEditFields,
    initial: { title: item.title, memo: item.memo ?? "" },
  });
  const { title, memo } = draft.value;
  const navigate = useNavigate();
  const [discarding, setDiscarding] = useState(false);
  const [saving, setSaving] = useState(false);
  const formId = useId();

  const trimmed = title.trim();
  const changed = trimmed !== item.title || memo !== (item.memo ?? "");
  const savable = changed && trimmed !== "";
  const { leave, ask } = useLeaveAsk({ changed });

  const save = (): Promise<void> =>
    runBrowser(
      Effect.gen(function* () {
        if (!savable || saving) return;
        setSaving(true);
        /* a write the device could not keep says so and leaves what was typed where it is */
        if (!(yield* tryPromise(() => update(item.id, { title: trimmed, memo })))) {
          setSaving(false);
          return;
        }
        draft.discard();
        leave();
      }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
    );

  let body;
  if (!draft.ready) body = <LocalWait className="h-40 w-full" />;
  else {
    body = (
      <>
        <form
          id={formId}
          noValidate
          className="flex flex-col gap-group"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="flex flex-col gap-1">
            <Tiles>
              <TitleTile
                label={m.someday_title_label()}
                value={title}
                maxLength={TITLE_MAX}
                onValueChange={(next) => draft.patch({ title: next })}
              />
            </Tiles>
            <div className="flex justify-end">
              <DraftNote restored={draft.restored} onRevert={draft.revert} />
            </div>
          </div>
          <Tiles>
            <Tile className="px-4 py-3">
              <MemoField value={memo} onChange={(next) => draft.patch({ memo: next })} />
            </Tile>
          </Tiles>
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <Button
              variant="outline"
              size="touch"
              className="w-full"
              onClick={() => void navigate({ ...placeAddress([item.id]), replace: true })}
            >
              {m.someday_promote()}
            </Button>
            <Button
              variant="destructive-text"
              size="touch"
              className="w-full"
              onClick={() => setDiscarding(true)}
            >
              <IconTrash size={20} />
              {m.someday_discard()}
            </Button>
          </div>
        </form>

        <PageFoot>
          <div className="flex flex-col gap-1">
            {/* the place of the reason is held: the bar is the same height whether it says one or not */}
            <MissingLine>{trimmed === "" ? m.errors_title_required() : ""}</MissingLine>
            <Button type="submit" form={formId} size="primary" disabled={!savable} pending={saving}>
              {m.common_save()}
            </Button>
          </div>
        </PageFoot>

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
        {ask}
      </>
    );
  }
  return <Fade face={draft.ready ? "ready" : "pending"}>{body}</Fade>;
}
