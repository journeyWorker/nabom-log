/**
 * A text that saves itself: the line, the diary and the memo of a day. Typing writes nothing to the server. When the typing
 * stops for 1.5 seconds, or the focus leaves the field, or the screen is closed or hidden, the text is saved once (a
 * write on the device, sent by the outbox, which only keeps the last unsent write of each field). Drafts are kept
 * after a short pause under the person who wrote them, with a synchronous snapshot when the app is hidden.
 * The next open puts the draft back and saves it. A text the server refused
 * is kept as a draft too and is put back the same way, but it is not sent again until the person changes it.
 *
 * What is typed here is the truth of the field. The server's answer, a read again, the write coming back: none of
 * them replaces it, whether it is being typed, waiting to go, sent, refused or turned down. Only a field nobody has
 * typed in, which is empty and does not hold the focus, follows what the server says (a text written on another device).
 * The memo stands on a page that stays open (`follows`): once the server has what was typed in it, it follows again.
 */
import { Duration } from "effect";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type RefObject,
} from "react";
import { useViewer } from "~/shared/auth/index.ts";
import {
  clearDraft,
  keepSessionDraft,
  loadDraft,
  saveDraft,
  textOfWrite,
  useSettlingRows,
} from "~/shared/outbox/index.ts";
import { holdWhile } from "~/shared/pwa/index.ts";
import { afterDelay } from "~/shared/runtime/index.ts";

const SAVE_AFTER = Duration.millis(1500);
/** How long the typing rests before the text is saved. */
export const SAVE_AFTER_MS = Duration.toMillis(SAVE_AFTER);

const DRAFT_AFTER = Duration.millis(400);

/** Keep only the last draft operation waiting behind a write already in IndexedDB. */
const draftQueue = (owner: string, key: string) => {
  let waiting: string | null | undefined;
  let cancelTimer: (() => void) | undefined;
  let writing = false;
  let release: (() => void) | undefined;
  const flush = (): void => {
    cancelTimer?.();
    cancelTimer = undefined;
    if (writing || waiting === undefined) return;
    const next = waiting;
    waiting = undefined;
    writing = true;
    const work = next === null ? clearDraft(owner, key) : saveDraft(owner, key, next);
    // failure-policy: draft storage is best effort; a failure must not prevent typing or leaving.
    void work
      .catch(() => undefined)
      .finally(() => {
        writing = false;
        if (waiting === undefined) {
          release?.();
          release = undefined;
        } else if (cancelTimer === undefined) flush();
      });
  };
  const queue = (next: string | null): void => {
    waiting = next;
    if (release === undefined) {
      const { promise, resolve } = Promise.withResolvers<void>();
      release = resolve;
      void holdWhile(promise);
    }
    cancelTimer?.();
    cancelTimer = undefined;
    if (next === null) flush();
    else cancelTimer = afterDelay(DRAFT_AFTER, flush);
  };
  return { queue, flush };
};

/**
 * The text in `max` UTF-16 units (the rule's length), and where the caret stands in it then. What is over goes from before
 * the caret, where it was just written, and never from the words after it; no half of a surrogate pair is left.
 */
export const keepWithin = (
  text: string,
  max: number,
  caret = text.length,
): { readonly text: string; readonly caret: number } => {
  const over = text.length - max;
  if (over <= 0) return { text, caret };
  const end = Math.max(caret, over);
  const last = text.charCodeAt(end - over - 1);
  const start = end - over - (last >= 0xd800 && last <= 0xdbff ? 1 : 0);
  return { text: text.slice(0, start) + text.slice(end), caret: start };
};

/** Whether saving `next` over what is held would change the day: blanks only are the same as nothing. */
export const wouldChange = (held: string | undefined, next: string): boolean => {
  const was = held ?? "";
  return next.trim() === "" ? was.trim() !== "" : next !== was;
};

export interface AutosavedText {
  readonly text: string;
  /** The draft of this person has been looked for: the text is what to show. */
  readonly ready: boolean;
  /** Typed and not yet kept on the device as a write. */
  readonly typing: boolean;
  /** Goes on the box around the field: while the focus is inside it the server's answer does not touch the text. */
  readonly frame: RefObject<HTMLDivElement | null>;
  readonly onChange: (next: string) => void;
  /** Goes on the box around the field: the focus leaving the box saves what waits (a press elsewhere, the keyboard closed). */
  readonly onBlur: (event: FocusEvent) => void;
}

export const useAutosavedText = ({
  held,
  save,
  max,
  singleLine = false,
  draftKey,
  follows = false,
}: {
  /** What the day holds now, with the waiting writes applied. */
  readonly held: string | undefined;
  readonly save: (text: string) => Promise<boolean>;
  readonly max: number;
  readonly singleLine?: boolean;
  /** Keeps a draft under this key. */
  readonly draftKey: string;
  /** The field stands on a page that stays open: a text the server has and nobody is changing gives way to one written on another device. */
  readonly follows?: boolean;
}): AutosavedText => {
  const owner = useViewer().data?.id;
  const [text, setText] = useState(held ?? "");
  const [typing, setTyping] = useState(false);
  const [ready, setReady] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  /* a syllable is being put together in the field (the keyboard's own composition) */
  const composing = useRef(false);
  /* what the field shows of it over the limit: how much, and where it was taken out of the text */
  const over = useRef<{ readonly at: number; readonly by: number } | undefined>(undefined);
  const [caret, setCaret] = useState<{ readonly at: number; readonly text: string } | undefined>(
    undefined,
  );
  /* the person has typed here, or a draft of theirs was put back: from then on the text is theirs */
  const own = useRef(false);
  const latest = useRef({ text, held, save });
  /* what the day holds and how it is written, as the screen last drew them: the saves run later */
  useLayoutEffect(() => {
    latest.current.held = held;
    latest.current.save = save;
  });
  const dirty = useRef(false);
  const cancelSave = useRef<(() => void) | undefined>(undefined);
  const saving = useRef(0);
  const draftQueueForField = useMemo(
    () => (owner === undefined ? undefined : draftQueue(owner, draftKey)),
    [owner, draftKey],
  );

  const flush = useCallback((): void => {
    cancelSave.current?.();
    cancelSave.current = undefined;
    if (!dirty.current) return;
    dirty.current = false;
    setTyping(false);
    const { text: next, held: now, save: write } = latest.current;
    if (!wouldChange(now, next)) {
      // typed and taken back: it is as the day has it, and what another device writes next is followed
      if (follows) own.current = false;
      draftQueueForField?.queue(null);
      return;
    }
    saving.current++;
    const notKept = (): void => {
      dirty.current = true;
      setTyping(true);
    };
    void holdWhile(write(next))
      .then((saved) => {
        // A newer edit owns the draft, even if another save has already started for it.
        if (!saved) notKept();
        else if (!dirty.current && latest.current.text === next) draftQueueForField?.queue(null);
      }, notKept)
      .finally(() => {
        saving.current--;
      });
  }, [draftQueueForField, follows]);

  const arm = useCallback((): void => {
    dirty.current = true;
    setTyping(true);
    cancelSave.current?.();
    cancelSave.current = afterDelay(SAVE_AFTER, flush);
  }, [flush]);

  const take = useCallback((next: string | undefined): void => {
    setText(next ?? "");
    latest.current.text = next ?? "";
  }, []);

  /* the server has the text as it stands here: it is the day's again, and what another device writes next is followed */
  const applied = useSettlingRows(owner).findLast(
    (row) => follows && textOfWrite(row)?.key === draftKey,
  );
  useEffect(() => {
    if (applied === undefined || dirty.current || saving.current > 0) return;
    if (textOfWrite(applied)?.text === latest.current.text) own.current = false;
  }, [applied]);

  /* what the server says is followed only by a field that is nobody's yet, and not where the focus is; one that does not follow (`follows`) has to be empty too */
  useEffect(() => {
    if (
      own.current ||
      (!follows && latest.current.text.trim() !== "") ||
      frame.current?.contains(document.activeElement) === true
    )
      return;
    take(held);
  }, [held, follows, take]);

  /* the draft of this person, if the app was closed while they typed or the server refused the text: it is put back */
  useEffect(() => {
    if (owner === undefined) return;
    let current = true;
    // failure-policy: a device read failure must not leave the field disabled.
    void loadDraft(owner, draftKey)
      .catch(() => undefined)
      .then((draft) => {
        if (!current) return;
        if (draft !== undefined && !own.current) {
          if (draft.text === latest.current.held) draftQueueForField?.queue(null);
          else {
            own.current = true;
            setText(draft.text);
            latest.current.text = draft.text;
            // typed and not saved: it is saved now; a refused text is not sent again until it is changed
            if (!draft.refused) arm();
          }
        }
        setReady(true);
      });
    return () => {
      current = false;
    };
  }, [owner, draftKey, arm, draftQueueForField]);

  /* closing the screen, or the app going to the background, saves what is waiting */
  useEffect(() => {
    const leaving = (): void => {
      if (owner !== undefined && (dirty.current || saving.current > 0)) {
        keepSessionDraft(owner, draftKey, latest.current.text);
      }
      draftQueueForField?.flush();
      flush();
    };
    const hidden = (): void => {
      if (document.visibilityState === "hidden") leaving();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", leaving);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", leaving);
      draftQueueForField?.flush();
      flush();
    };
  }, [draftKey, draftQueueForField, flush, owner]);

  const onBlur = (event: FocusEvent): void => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    flush();
    /* what came while the focus was here, over a text nobody touched */
    if (follows && !own.current) take(latest.current.held);
  };

  const control = (): HTMLInputElement | HTMLTextAreaElement | null | undefined =>
    frame.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>("input, textarea");

  const onChange = (next: string): void => {
    const typed = singleLine ? next.replaceAll(/[\r\n]+/g, " ") : next;
    const field = control();
    const at = field?.value === next ? field.selectionEnd : null;
    const kept = keepWithin(typed, max, at ?? undefined);
    /* the field written over while a syllable is put together breaks it off: what is over stands until it is done, and is never saved */
    setText(composing.current ? typed : kept.text);
    const by = typed.length - kept.text.length;
    /* Chrome ends a composition by taking out what is over itself, with one more input: the place is kept until the end */
    if (composing.current && by > 0) over.current = { at: kept.caret, by };
    if (!composing.current && by > 0) setCaret({ at: kept.caret, text: kept.text });
    if (kept.text === latest.current.text) return;
    own.current = true;
    latest.current.text = kept.text;
    draftQueueForField?.queue(kept.text);
    arm();
  };

  /*
   * The text drawn again without what was over leaves the caret where the person was writing. Chrome moves the caret past the
   * syllable once more when the composition's events are over, as if it had gone in: it is put back after that.
   */
  useLayoutEffect(() => {
    if (caret === undefined) return;
    const place = (): void => {
      const field = control();
      if (field == null || field !== document.activeElement || field.value !== caret.text) return;
      field.setSelectionRange(caret.at, caret.at);
    };
    place();
    const timer = window.setTimeout(() => {
      if (!composing.current) place();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [caret]);

  const composed = useEffectEvent((event: CompositionEvent): void => {
    const field = control();
    if (field == null || event.target !== field) return;
    composing.current = event.type === "compositionstart";
    const was = over.current;
    over.current = undefined;
    if (composing.current || was === undefined) return;
    /* what was over is known from when it was written: a press elsewhere in the field ends the composition with the caret there */
    const { at, by } = was;
    const stands = field.selectionEnd ?? at;
    const { text: kept } = latest.current;
    setText(kept);
    setCaret({ at: stands <= at ? stands : Math.max(at, stands - by), text: kept });
  });
  useEffect(() => {
    const listener = (event: CompositionEvent): void => composed(event);
    document.addEventListener("compositionstart", listener);
    document.addEventListener("compositionend", listener);
    return () => {
      document.removeEventListener("compositionstart", listener);
      document.removeEventListener("compositionend", listener);
    };
  }, []);

  return { text, ready: ready || owner === undefined, typing, frame, onChange, onBlur };
};
