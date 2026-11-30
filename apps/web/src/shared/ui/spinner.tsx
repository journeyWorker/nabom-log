import { cn } from "../lib/classes/index.ts";
import { m } from "../i18n/index.ts";

/**
 * Avara's `loader` (spinner) in the product's tokens: a thin ring in the colour of the text around it with one bright arc
 * that turns. It is for a press that is waited for (inside a button, at the end of a line) and a file going up; a screen
 * that is read is held by its skeleton. It stands still with reduced motion.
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
