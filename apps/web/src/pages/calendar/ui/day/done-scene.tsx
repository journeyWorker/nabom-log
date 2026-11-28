import { useEffect, useRef } from "react";
import { characters } from "~/shared/brand/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { Button } from "~/shared/ui/index.ts";

/**
 * The scene that covers the day when its last plan is checked (once a day): Ttottungi and what he saw, in a line, and the
 * way into the look back. Under 600px it covers the whole page; from 600px it covers the day's column and the card is
 * 480px at most. On a day whose emotion is already left there is one button, `닫기`; otherwise `오늘 어땠는지 적기`
 * and `나중에`. What is behind it is inert (the page puts that on it), and Esc closes it.
 */
export function DoneScene({
  text,
  written,
  onWrite,
  onClose,
}: {
  readonly text: string;
  /** The day's emotion is already left. */
  readonly written: boolean;
  readonly onWrite: () => void;
  readonly onClose: () => void;
}) {
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => primary.current?.focus(), []);
  return (
    <div
      data-slot="done-scene"
      role="dialog"
      aria-modal="true"
      aria-label={text}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      className="absolute inset-0 z-40 flex items-center justify-center bg-background px-page"
    >
      <div className="flex w-full max-w-[480px] flex-col items-center gap-6 text-center">
        <img src={characters.ttottungi.jump} alt="" draggable={false} className="h-40 w-auto" />
        <p className="text-title font-bold">{text}</p>
        <div className="flex w-full flex-col gap-2">
          <Button
            ref={primary}
            size="primary"
            className="w-full"
            onClick={written ? onClose : onWrite}
          >
            {written ? m.common_close() : m.day_done_write()}
          </Button>
          {!written && (
            <Button variant="ghost" size="touch" className="w-full" onClick={onClose}>
              {m.day_done_later()}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
