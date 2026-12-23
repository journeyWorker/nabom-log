import { Fade } from "~/shared/ui/motion/index.ts";
import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { openDayAnew } from "~/shared/lib/day-place.ts";
import { ConfirmDialog, Item, ErrorState, AppBar, Skeleton } from "~/shared/ui/index.ts";
import { useRecords, type RecordView } from "../model/use-records.ts";
import { RecordRow } from "./record-row.tsx";
import { MotionRows } from "~/shared/ui/motion/index.ts";

/**
 * The records the person wrote that are not on the server: the ones still waiting to go, in the order they go (nothing
 * to press: there is no cancel), and the ones the server refused, the latest first, each with its reason and what can
 * be done. The app deletes and sends again nothing by itself; the person does, one record at a time.
 */
export function RejectedPage() {
  const records = useRecords();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const navigate = useNavigate();
  /* the record whose deletion is asked about; it stays while the question leaves, so the words do not change under it */
  const [asked, setAsked] = useState<{ readonly view: RecordView; readonly open: boolean }>();
  /* opened by address, back goes to the menu */
  const leave = () =>
    canGoBack ? router.history.back() : void router.navigate({ to: "/settings" });
  const nothing =
    records.status === "ready" && records.waiting.length === 0 && records.refused.length === 0;
  return (
    <main className="w-full pb-6">
      <AppBar title={m.rejected_title()} backLabel={m.common_back()} onBack={leave} />
      <div data-arrive>
        <Fade
          face={nothing ? "empty" : records.status}
          fit
          className="px-margin pt-4 [&>div]:flex [&>div]:flex-col [&>div]:gap-6"
        >
          {records.status === "loading" && (
            <div aria-label={m.common_loading()} className="flex flex-col gap-3">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          )}
          {records.status === "unreadable" && (
            <ErrorState
              title={m.rejected_load_title()}
              detail={m.rejected_load_detail()}
              onRetry={records.retry}
            />
          )}
          {nothing && <Item variant="card" title={m.rejected_empty()} />}
          {records.waiting.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-label font-medium text-muted-foreground">
                {m.rejected_pending_title({ count: records.waiting.length })}
              </h2>
              <ul className="flex flex-col">
                <MotionRows>
                  {records.waiting.map((view) => (
                    <RecordRow key={view.key} view={view} />
                  ))}
                </MotionRows>
              </ul>
            </section>
          )}
          {records.refused.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-label font-medium text-muted-foreground">
                {m.rejected_rejected_title({ count: records.refused.length })}
              </h2>
              <ul className="flex flex-col">
                <MotionRows>
                  {records.refused.map((view) => (
                    <RecordRow
                      key={view.key}
                      view={view}
                      actions={{
                        onResend: (each) =>
                          each.rejectedId !== undefined && records.resend(each.rejectedId),
                        onCopy: records.copy,
                        onDelete: (each) => setAsked({ view: each, open: true }),
                        onOpenDay: (day) => {
                          openDayAnew(day);
                          void navigate({ to: "/day/$date", params: { date: day } });
                        },
                      }}
                    />
                  ))}
                </MotionRows>
              </ul>
            </section>
          )}
        </Fade>
      </div>
      <ConfirmDialog
        open={asked?.open === true}
        onOpenChange={(open) => setAsked((was) => (was === undefined ? was : { ...was, open }))}
        title={m.rejected_delete_title({ kind: asked?.view.kind ?? "" })}
        detail={(asked?.view.text === undefined
          ? m.rejected_delete_detail
          : m.rejected_delete_detail_text)()}
        cancelLabel={m.common_cancel()}
        actions={[
          {
            label: m.rejected_delete(),
            onClick: () => {
              if (asked?.view.rejectedId !== undefined) records.remove(asked.view.rejectedId);
              setAsked((was) => (was === undefined ? was : { ...was, open: false }));
            },
          },
        ]}
      />
    </main>
  );
}
