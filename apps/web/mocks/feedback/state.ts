import type { FeedbackReport } from "@nabom/contract";
import type { FeedbackContext } from "@nabom/domain";

/**
 * A report as the server keeps it: whose it is, what the person wrote and the context that went with it, beside the
 * report as the list gives it back, and the state of its issue (none until the runner made it). The mock server holds
 * what it was sent so a test can say "what the server got".
 */
export interface FeedbackMockRow {
  readonly owner: string;
  readonly report: FeedbackReport;
  readonly text: string;
  readonly context: FeedbackContext;
  /** A state kept in `localStorage` has no key for one that is not made yet. */
  readonly issue?: "open" | "closed" | undefined;
}
