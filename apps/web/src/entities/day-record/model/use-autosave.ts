/**
 * A text that saves itself: the line and the diary of a day. Typing writes nothing to the server. When the typing
 * stops for 1.5 seconds, or the focus leaves the field, or the screen is closed or hidden, the text is saved once (a
 * write on the device, sent by the outbox, which keeps of the writes of one field that have not gone only the last). A draft is kept on the device at each pause (`draftKey`), under the person who wrote it, so an app closed
 * without warning still has what was typed; the next open puts the draft back and saves it. A text the server refused
 * is kept as a draft too and is put back the same way, but it is not sent again until the person changes it.
 *
 * What is typed here is the truth of the field. The server's answer, a read again, the write coming back: none of
 * them replaces it, whether it is being typed, waiting to go, sent, refused or turned down. Only a field nobody has
 * typed in, which is empty and does not hold the focus, follows what the server says (a text written on another device).
 */
import { useCallback, useEffect, useRef, useState, type FocusEvent, type RefObject } from "react";
import { useViewer } from "~/shared/auth/index.ts";
import { clearDraft, loadDraft, saveDraft } from "~/shared/outbox/index.ts";
import { holdWhile } from "~/shared/pwa/index.ts";

/** How long the typing rests before the text is saved. */
export const SAVE_AFTER_MS = 1500;
/** How long the typing rests before the draft is written to the device. */
const DRAFT_AFTER_MS = 300;

/** The text cut to `max` UTF-16 units (the rule's length) without leaving half of a surrogate pair. */
export const clampText = (text: string, max: number): string => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const last = cut.charCodeAt(max - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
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
}: {
  /** What the day holds now, with the waiting writes applied. */
  readonly held: string | undefined;
  readonly save: (text: string) => Promise<boolean>;
  readonly max: number;
  readonly singleLine?: boolean;
  /** Keeps a draft under this key. */
  readonly draftKey: string;
}): AutosavedText => {
  const owner = useViewer().data?.id;
  const [text, setText] = useState(held ?? "");
  const [typing, setTyping] = useState(false);
  const [ready, setReady] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  /* the person has typed here, or a draft of theirs was put back: from then on the text is theirs */
  const own = useRef(false);
  const latest = useRef({ text, held, save });
  latest.current = { text: latest.current.text, held, save };
  const dirty = useRef(false);
  const saveTimer = useRef<number | undefined>(undefined);
  const draftTimer = useRef<number | undefined>(undefined);

  const flush = useCallback((): void => {
    clearTimeout(saveTimer.current);
    clearTimeout(draftTimer.current);
    if (!dirty.current) return;
    dirty.current = false;
    setTyping(false);
    const { text: next, held: now, save: write } = latest.current;
    const forget = (): void => {
      if (owner !== undefined) void holdWhile(clearDraft(owner, draftKey));
    };
    if (!wouldChange(now, next)) {
      forget();
      return;
    }
    void holdWhile(write(next)).then((saved) => {
      // a text typed while this one was being kept is the person's now and has its draft: this one's is not the draft to clear
      if (saved) {
        if (!dirty.current && latest.current.text === next) forget();
        return;
      }
      // not kept on the device: the text is a draft at once (the flush cleared the timer that would have written it, and a
      // screen that is left now has nothing else), and the next change saves again
      if (owner !== undefined && !dirty.current) void holdWhile(saveDraft(owner, draftKey, next));
      dirty.current = true;
      setTyping(true);
    });
  }, [owner, draftKey]);

  const arm = useCallback(
    (next: string): void => {
      dirty.current = true;
      setTyping(true);
      clearTimeout(saveTimer.current);
      clearTimeout(draftTimer.current);
      saveTimer.current = window.setTimeout(flush, SAVE_AFTER_MS);
      if (owner !== undefined)
        draftTimer.current = window.setTimeout(
          () => void holdWhile(saveDraft(owner, draftKey, next)),
          DRAFT_AFTER_MS,
        );
    },
    [flush, owner, draftKey],
  );

  /* what the server says is followed only by a field that is nobody's yet: empty, and not where the focus is */
  useEffect(() => {
    if (
      own.current ||
      latest.current.text.trim() !== "" ||
      frame.current?.contains(document.activeElement) === true
    )
      return;
    setText(held ?? "");
    latest.current.text = held ?? "";
  }, [held]);

  /* the draft of this person, if the app was closed while they typed or the server refused the text: it is put back */
  useEffect(() => {
    if (owner === undefined) return;
    let current = true;
    void loadDraft(owner, draftKey).then((draft) => {
      if (!current) return;
      if (draft !== undefined && !own.current) {
        if (draft.text === latest.current.held) void holdWhile(clearDraft(owner, draftKey));
        else {
          own.current = true;
          setText(draft.text);
          latest.current.text = draft.text;
          // typed and not saved: it is saved now; a refused text is not sent again until it is changed
          if (!draft.refused) arm(draft.text);
        }
      }
      setReady(true);
    });
    return () => {
      current = false;
    };
  }, [owner, draftKey, arm]);

  /* closing the screen, or the app going to the background, saves what is waiting */
  useEffect(() => {
    const hidden = (): void => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  const onBlur = (event: FocusEvent): void => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    flush();
  };

  const onChange = (next: string): void => {
    own.current = true;
    const kept = clampText(singleLine ? next.replaceAll(/[\r\n]+/g, " ") : next, max);
    setText(kept);
    latest.current.text = kept;
    arm(kept);
  };

  return { text, ready: ready || owner === undefined, typing, frame, onChange, onBlur };
};
