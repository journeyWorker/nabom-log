import { cn } from "../lib/classes/index.ts";
import { m } from "../i18n/index.ts";

/**
 * Avara's `loader` (spinner) in the product's tokens: a thin ring in the colour of the text around it with one bright arc
 * that turns. It is for a press that is waited for (inside a button, at the end of a line), a file going up, and the
 * nameless sign of a long wait while the app opens (`WaitMark`, over the empty body of `PendingBody`; `index.html` draws
 * the same ring before the app's script has come). What a screen reads waits in its own place, not under it. It stands
 * still with reduced motion.
 */
function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <svg
      data-slot="spinner"
      role="status"
      aria-label={m.common_loading()}
      viewBox="0 0 24 24"
      fill="none"
      className={cn("size-4 animate-spin motion-reduce:animate-none", className)}
      {...props}
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
      <path
        d="M22 12a10 10 0 0 0-10-10"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export { Spinner };
