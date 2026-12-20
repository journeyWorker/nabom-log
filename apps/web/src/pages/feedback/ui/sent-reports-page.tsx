import { Fade } from "~/shared/ui/motion/index.ts";
import { useNavigate } from "@tanstack/react-router";
import { m } from "~/shared/i18n/index.ts";
import { openerProps, useRememberOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import { useBackTo } from "~/shared/lib/history/index.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { Alert, Button, Item, ErrorState, AppBar, Pressable, Skeleton } from "~/shared/ui/index.ts";
import { useSentReports } from "../model/use-sent-reports.ts";
import { SentReportRow } from "./sent-report-row.tsx";

/** What names `제안·불편 보내기` for the focus to come back to after the page it opens is left. */
const SEND_OPENER = "send";

/** The green plus on the paper, as the day's `추가`: the way to write the first report from the empty list. */
function SendLine() {
  const navigate = useNavigate();
  const remember = useRememberOpener();
  return (
    <Pressable
      {...openerProps(SEND_OPENER)}
      onClick={() => {
        remember(SEND_OPENER);
        void navigate({ to: "/feedback" });
      }}
      className="group flex h-row items-center gap-3 rounded-full pr-4 text-body text-primary-text"
    >
      <span className="flex size-target items-center justify-center">
        <span className="flex size-mark items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform duration-75 ease-out group-active:scale-92 group-hover:brightness-95 motion-reduce:transition-none">
          <IconPlus size={20} />
        </span>
      </span>
      {m.feedback_entry()}
    </Pressable>
  );
}

export function SentReportsPage() {
  const { reports, unread, isError, isPending, reading, retry } = useSentReports();
  /* opened by address, back goes to the menu */
  const leave = useBackTo({ to: "/settings" });
  useRestoreOpener();
  return (
    <main className="w-full pb-6">
      <AppBar title={m.feedback_sent_list()} backLabel={m.common_back()} onBack={leave} />
      <div data-arrive>
        <Fade
          face={
            reports !== undefined
              ? reports.length > 0
                ? "list"
                : "empty"
              : isError
                ? "error"
                : "pending"
          }
          fit
          className="px-margin pt-4 [&>div]:flex [&>div]:flex-col [&>div]:gap-4"
        >
          {isPending && (
            <div aria-label={m.common_loading()} className="flex flex-col gap-3">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          )}
          {reports === undefined && isError && (
            <ErrorState
              title={m.feedback_state_load_title()}
              detail={m.errors_load_detail()}
              onRetry={retry}
            />
          )}
          {/* one line of what could not be read, with the way to try again when the read itself failed */}
          {reports !== undefined && isError && (
            <Alert
              role="alert"
              tone="error"
              title={m.feedback_state_load_title()}
              action={
                <Button variant="outline" size="touch" onClick={retry}>
                  {m.common_retry()}
                </Button>
              }
            >
              {m.feedback_state_load_detail()}
            </Alert>
          )}
          {unread && !isError && (
            <div className="flex flex-wrap items-center gap-x-3">
              <p role="status" className="text-label text-muted-foreground">
                {m.feedback_unread_note()}
              </p>
              {/* a way to read again, in words and not a band: off while it is being read (really off, and busy as every waiting button is) */}
              <Button
                variant="ghost"
                size="touch"
                className="px-2 text-muted-foreground"
                disabled={reading}
                pending={reading}
                onClick={retry}
              >
                {m.feedback_reread()}
              </Button>
            </div>
          )}
          {reports !== undefined && reports.length === 0 && (
            <Item variant="card" title={m.feedback_sent_empty()} actions={<SendLine />} />
          )}
          {reports !== undefined && reports.length > 0 && (
            <ul className="flex flex-col">
              {reports.map((report) => (
                <SentReportRow key={report.id} report={report} />
              ))}
            </ul>
          )}
        </Fade>
      </div>
    </main>
  );
}
