import { Effect } from "effect";
import { Fade } from "~/shared/ui/motion/index.ts";
import { useState } from "react";
import { DEFAULT_EMOTION_MAP, type EmotionState } from "@nabom/domain";
import { EmotionFace, emotionErrors, useRecordActions } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import {
  Button,
  ConfirmDialog,
  DraftNote,
  LocalWait,
  SaveSlot,
  showToast,
  TextField,
  useLeaveAsk,
} from "~/shared/ui/index.ts";
import { EmotionFields } from "../model/drafts.ts";

/**
 * One emotion to add or to change: a name and an emoji, and for one that exists, to hide it or bring it back. 저장 is
 * there once the name or the emoji was changed (a new emotion has it from the start). `onBack` returns to the list.
 * One the person added can also be deleted, after a question (D130): it leaves the list for good and the days given it
 * keep it; `onDeleted` returns to the list with the focus on the row that took its place.
 * What is typed is kept on the device (a draft of this emotion, or of the new one) until it is saved, or dropped on
 * purpose with 취소, by hiding or showing the emotion, or by deleting it; the head's way back and a reload keep it, and
 * leaving with something typed since the form opened asks first (`useLeaveAsk`).
 */
export function EmotionForm({
  emotion,
  name: given,
  onBack,
  onDeleted,
}: {
  readonly emotion: EmotionState | undefined;
  /** A name typed on the list's last line: the form opens with it, over a draft of an earlier visit. */
  readonly name?: string | undefined;
  readonly onBack: () => void;
  readonly onDeleted: () => void;
}) {
  const actions = useRecordActions();
  const [deleting, setDeleting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const draft = usePageDraft({
    page: `moods:${emotion?.id ?? "new"}`,
    schema: EmotionFields,
    initial: { name: emotion?.name ?? "", emoji: emotion?.emoji ?? "" },
    handed: given === undefined ? undefined : { name: given },
  });
  const { name, emoji } = draft.value;
  const [tried, setTried] = useState(false);
  /* a built-in face is drawn, not typed: its emoji is not on any screen, so only its name is changed */
  const ownEmoji = emotion?.face !== "builtin";
  const errors = emotionErrors({ name, emoji });
  /* a name over the limit says so as it is typed; what is missing says so once a save is tried */
  const nameError = errors.name === m.record_name_too_long || tried ? errors.name : undefined;
  const emojiProblem = ownEmoji ? errors.emoji : undefined;
  const emojiError = tried ? emojiProblem : undefined;
  const changed =
    emotion === undefined ||
    name.trim() !== emotion.name ||
    (ownEmoji && emoji.trim() !== emotion.emoji);
  const { ask } = useLeaveAsk({
    changed:
      draft.ready && (name !== (given ?? emotion?.name ?? "") || emoji !== (emotion?.emoji ?? "")),
  });

  /* a write the device could not keep says so and leaves what was typed where it is */
  const save = (): Promise<void> =>
    runBrowser(
      Effect.gen(function* () {
        setTried(true);
        if (errors.name !== undefined || emojiProblem !== undefined) return;
        const next = { name: name.trim(), emoji: emoji.trim() };
        if (emotion === undefined) {
          if (!(yield* tryPromise(() => actions.addEmotion(next)))) return;
        } else {
          const patch = {
            ...(next.name === emotion.name ? {} : { name: next.name }),
            ...(!ownEmoji || next.emoji === emotion.emoji ? {} : { emoji: next.emoji }),
          };
          if (
            Object.keys(patch).length > 0 &&
            !(yield* tryPromise(() => actions.reviseEmotion(emotion.id, patch)))
          )
            return;
        }
        draft.discard();
        onBack();
      }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
    );

  const toggleHidden = (): Promise<void> =>
    runBrowser(
      Effect.gen(function* () {
        if (emotion === undefined) return;
        const kept = yield* tryPromise(() =>
          emotion.hidden ? actions.showEmotion(emotion.id) : actions.hideEmotion(emotion.id),
        );
        if (!kept) return;
        draft.discard();
        onBack();
      }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
    );

  /* the emotion goes once the device has kept its deleting, as a save does: one it could not keep says why and leaves the
     question, the form and what was typed where they are */
  const remove = (): Promise<void> =>
    runBrowser(
      Effect.gen(function* () {
        if (emotion === undefined || removing) return;
        /* the saved name, not one being typed: it is the emotion that goes, and what was typed goes with it */
        const { id, name: saved } = emotion;
        setRemoving(true);
        const sent = yield* tryPromise(() => actions.deleteEmotion(id));
        setRemoving(false);
        if (!sent) return;
        setDeleting(false);
        showToast({ message: m.record_deleted_toast({ name: saved }) });
        draft.discard();
        onDeleted();
      }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
    );

  let body;
  if (!draft.ready) body = <LocalWait className="h-40 w-full" />;
  else {
    body = (
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (changed) void save();
        }}
        className="flex flex-col gap-3"
      >
        {/* the face that is changed, over its name: what the form is about is seen, and an emoji typed below is seen on it (C-10 of the design review of 2026.12.02-7) */}
        {emotion !== undefined && (
          <div className="flex justify-center">
            <EmotionFace
              emotion={{ ...emotion, emoji: ownEmoji ? emoji : emotion.emoji }}
              size={64}
              decorative
            />
          </div>
        )}
        <TextField
          label={m.record_name_label()}
          note={<DraftNote restored={draft.restored} onRevert={draft.revert} />}
          value={name}
          onValueChange={(next) => draft.patch({ name: next })}
          error={nameError === undefined ? undefined : nameError()}
          autoFocus={emotion === undefined}
        />
        {ownEmoji && (
          <TextField
            label={m.record_emoji_label()}
            value={emoji}
            onValueChange={(next) => draft.patch({ emoji: next })}
            error={emojiError === undefined ? undefined : emojiError()}
          />
        )}
        {/* the place is held while nothing is changed: what is under it does not move when 저장 comes */}
        <SaveSlot show={changed} gap={3}>
          <Button type="submit" size="primary" className="w-full">
            {m.common_save()}
          </Button>
        </SaveSlot>
        {emotion !== undefined && (
          <Button
            variant="outline"
            size="touch"
            className="w-full"
            onClick={() => void toggleHidden()}
          >
            {emotion.hidden ? m.record_show() : m.record_hide()}
          </Button>
        )}
        {/* the one act of this screen that cannot be undone, so the red word as a plan's 삭제 (a face the app gives is only hidden) */}
        {emotion !== undefined && !DEFAULT_EMOTION_MAP.has(emotion.id) && (
          <Button
            variant="destructive-text"
            size="touch"
            className="w-full"
            onClick={() => setDeleting(true)}
          >
            {m.common_delete()}
          </Button>
        )}
        <Button
          variant="ghost"
          size="touch"
          className="w-full"
          onClick={() => {
            draft.discard();
            onBack();
          }}
        >
          {m.common_cancel()}
        </Button>
        {ask}
        {emotion !== undefined && (
          <ConfirmDialog
            open={deleting}
            onOpenChange={setDeleting}
            title={m.record_delete_title({ name: emotion.name })}
            detail={m.record_delete_detail()}
            actions={[
              {
                label: m.common_delete(),
                pending: removing,
                onClick: () => void remove(),
              },
            ]}
            cancelLabel={m.common_cancel()}
          />
        )}
      </form>
    );
  }
  return <Fade face={draft.ready ? "ready" : "pending"}>{body}</Fade>;
}
