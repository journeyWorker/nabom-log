import { FeedbackForm } from "~/features/feedback-form/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { PageShell, usePageBack } from "~/shared/ui/index.ts";
import { useOnline } from "~/widgets/app-shell/index.ts";

/** `/feedback`: a report to write, on a page of its own (what is typed is a device draft until it is sent). */
export function FeedbackPage() {
  return (
    <PageShell title={m.feedback_title()} fallback={{ to: "/settings" }}>
      <Send />
    </PageShell>
  );
}

/** The form with the page's way out: a report the server has, or the device holds, leaves by it. */
function Send() {
  const leave = usePageBack();
  return <FeedbackForm onSent={leave} online={useOnline()} />;
}
