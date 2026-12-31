/**
 * The draft of a page of its own (ADR 0008): what is typed there is kept on the device under the person who typed it,
 * so going back, a reload or a closed app does not take it. The rule is in `page-draft.ts`; this binds it to a screen.
 *
 * ```tsx
 * const draft = usePageDraft({ page: "token-new", schema: TokenFields, initial: { name: "" } });
 * if (!draft.ready) return <Skeleton />;   // the device has not been asked yet: no form drawn empty and filled after
 * <TextField value={draft.value.name} onChange={(name) => draft.patch({ name })} />
 * // saved, or dropped on purpose (a Cancel): draft.discard()
 * ```
 *
 * `initial` is what the fields are when nothing was typed (a new form's blanks, or a record's values on a page that
 * changes it). A draft that is there when the page opens takes the place of `initial`; fields that are the same as
 * `initial` leave no draft. The schema is a record of the page's fields: strings, booleans, `Schema.Finite` numbers,
 * arrays of them. What the device holds that is not that record is cleared and the page opens on `initial`.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Schema } from "effect";
import { useViewer } from "../auth/viewer.ts";
import { holdWhile } from "../pwa/index.ts";
import { clearDraft, loadDraft, saveDraft } from "./drafts.ts";
import { createPageDraftKeeper, pageDraftKey, type DraftFields } from "./page-draft.ts";

/* a page drawn again by itself waits for what is being kept (`in-flight.ts`) */
const holdDraft = (work: Promise<void>): void => void holdWhile(work);

export interface PageDraft<T extends DraftFields> {
  /** The device has been asked for the draft: only now is `value` the page's fields. */
  readonly ready: boolean;
  /** The draft when there is one, else `initial`, with what is typed since. */
  readonly value: T;
  /** The page opened on a draft of an earlier visit, and nothing was typed since: the page says so (`DraftNote`). */
  readonly restored: boolean;
  /**
   * Changes some fields; the draft is written once the typing rests, and when the page goes. Fields changed before the
   * device answered (`ready`) are put over what it had.
   */
  readonly patch: (fields: Partial<T>) => void;
  /** Puts the fields back to `initial` and lets go of the draft (what is typed after is kept as usual). */
  readonly revert: () => void;
  /** Writes at once what waits to be written (the field is left, a line was written). */
  readonly flush: () => void;
  /** The page is done with the draft (saved, or dropped on purpose): it is cleared and nothing is written after. */
  readonly discard: () => void;
}

/** What the draft of a page looks like in the page's state: whose page and which, with the fields. */
interface Held<T> {
  readonly id: string;
  readonly value: T;
  /** The fields are a draft the device had when the page opened, and nothing was typed since. */
  readonly restored: boolean;
}

export const usePageDraft = <T extends DraftFields>({
  page,
  schema,
  initial,
  handed,
}: {
  /** Names the page, and what it is for when it takes an id: `routine:<id>`, `schedule-new:2026-11-26`. */
  readonly page: string;
  /** A constant, not made at each render. */
  readonly schema: Schema.Codec<T, unknown>;
  readonly initial: NoInfer<T>;
  /**
   * Fields the page was opened with (a name typed on a list's last line): they are typed over the draft of an earlier
   * visit as the fields are first drawn, so the first frame of the form already holds them (handed in an effect after
   * that frame, a field was drawn empty and then filled).
   */
  readonly handed?: Partial<NoInfer<T>> | undefined;
}): PageDraft<T> => {
  const viewer = useViewer();
  const owner = viewer.data?.id;
  const viewerKnown = viewer.status !== "pending";
  const id = `${owner ?? ""}\u0000${pageDraftKey(page)}`;
  const [held, setHeld] = useState<Held<T> | undefined>(undefined);
  const latest = useRef<{
    initial: T;
    handed: Partial<T> | undefined;
    held: Held<T> | undefined;
    id: string;
    /** Fields typed on this page before the device answered: put over what it had. */
    early: Partial<T> | undefined;
  }>({ initial, handed, held, id, early: undefined });
  /* in the commit, before an effect below or a press on what it drew reads it */
  useLayoutEffect(() => {
    if (latest.current.id !== id) latest.current.early = undefined;
    latest.current = { ...latest.current, initial, handed, id };
  });

  const keeper = useMemo(
    () =>
      owner === undefined
        ? undefined
        : createPageDraftKeeper({
            store: { load: loadDraft, save: saveDraft, clear: clearDraft },
            owner,
            page,
            schema,
            hold: holdDraft,
          }),
    [owner, page, schema],
  );

  /* the draft of this person on this page, or `initial`, with what the page was handed, and what was typed before the device answered, over it: the page draws its fields after this, not before */
  useEffect(() => {
    const open = (found: T | undefined): void => {
      const over = { ...latest.current.handed, ...latest.current.early };
      latest.current.early = undefined;
      const base = found ?? latest.current.initial;
      const typed = Object.keys(over).length > 0;
      const opened = typed
        ? { id, value: { ...base, ...over }, restored: false }
        : { id, value: base, restored: found !== undefined };
      latest.current.held = opened;
      setHeld(opened);
      if (typed) keeper?.keep(opened.value, latest.current.initial);
    };
    if (keeper === undefined) {
      if (viewerKnown) open(undefined);
      return;
    }
    let current = true;
    void keeper.load(latest.current.initial).then((found) => {
      if (current) open(found);
    });
    return () => {
      current = false;
    };
  }, [keeper, viewerKnown, id]);

  /* the page going (closed, put in the background, left) writes what waits */
  useEffect(() => {
    if (keeper === undefined) return;
    const hidden = (): void => {
      if (document.visibilityState === "hidden") keeper.flush();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", keeper.flush);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", keeper.flush);
      keeper.flush();
    };
  }, [keeper]);

  const ready = held?.id === id;
  return {
    ready,
    value: ready ? held.value : initial,
    restored: ready && held.restored,
    patch: (fields) => {
      /* a page of before (another list, another person) is not this one: what it hands now is not kept for this */
      if (latest.current.id !== id) return;
      const now = latest.current.held;
      if (now?.id !== id) {
        latest.current.early = { ...latest.current.early, ...fields };
        return;
      }
      const next = { id, value: { ...now.value, ...fields }, restored: false };
      latest.current.held = next;
      setHeld(next);
      keeper?.keep(next.value, latest.current.initial);
    },
    revert: () => {
      const now = latest.current.held;
      if (now?.id !== id) return;
      const next = { id, value: latest.current.initial, restored: false };
      latest.current.held = next;
      setHeld(next);
      /* the fields are `initial` again: the keeper clears what the device holds, and keeps what is typed after */
      keeper?.keep(next.value, latest.current.initial);
    },
    flush: () => keeper?.flush(),
    discard: () => keeper?.drop(),
  };
};
