import { useEffect, useRef, useState, type ComponentProps } from "react";
import { IconCheck, IconCopy } from "./art/index.ts";
import { Button } from "./waiting-button.tsx";

/** How long the button says it has copied before it is the copy button again (Avara's 2s). */
const COPIED_MS = 2000;

/**
 * Avara's `copy-button` on the app's button: the mark of a copy and its word; once the value is on the clipboard the
 * mark is a check and the word is `copiedLabel` for two seconds, said to a reader as it changes. A copy the browser
 * refused is told to `onCopy` (false), and the screen says what to do instead.
 */
export function CopyButton({
  value,
  label,
  copiedLabel,
  onCopy,
  ...button
}: Omit<ComponentProps<typeof Button>, "children" | "onClick" | "onCopy"> & {
  readonly value: string;
  readonly label: string;
  readonly copiedLabel: string;
  readonly onCopy?: (ok: boolean) => void;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Button
      {...button}
      data-copied={copied ? "" : undefined}
      onClick={() => {
        // failure-policy: no clipboard (an insecure page, a closed web view) is a refused copy
        if (navigator.clipboard?.writeText === undefined) {
          onCopy?.(false);
          return;
        }
        void navigator.clipboard.writeText(value).then(
          () => {
            setCopied(true);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => setCopied(false), COPIED_MS);
            onCopy?.(true);
          },
          // failure-policy: the clipboard refused; the caller says how to copy by hand
          () => onCopy?.(false),
        );
      }}
    >
      {copied ? <IconCheck size={20} /> : <IconCopy size={20} />}
      <span aria-live="polite">{copied ? copiedLabel : label}</span>
    </Button>
  );
}
