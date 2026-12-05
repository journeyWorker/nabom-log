import { Fade } from "~/shared/ui/motion/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { dateOf, formatShort } from "~/shared/lib/dates.ts";
import { ErrorState, PageShell, Skeleton, Spinner } from "~/shared/ui/index.ts";
import { useOnline } from "~/widgets/app-shell/index.ts";
import { useExport } from "../model/use-export.ts";
import { PhotoBlock } from "./photo-block.tsx";
import { OfflineLine, StartButton } from "./start-button.tsx";

/**
 * 내보내기: `기록 내보내기` asks for the export, which the server makes in steps (the screen says so and reads again
 * until it can be received); a ready one gives its files: `기록 파일 받기` (the records, the file the import takes),
 * `사진 받기` (a zip made here, which the import takes with it), `캘린더 파일 받기` and `언젠가 파일 받기` (iCalendar).
 * Each says under it what the file is for and, once saved, that it was; the records' file is the main button and a new
 * export the quietest. One that could not be made says so with `다시 시도`; one older than the seven days it is kept
 * says to ask again. With no connection none of it can begin, and it says why.
 */
export function ExportPage() {
  const exported = useExport();
  const online = useOnline();
  const { view } = exported;
  const requestError = exported.requestError ? m.backup_export_request_error() : undefined;
  return (
    <PageShell title={m.backup_export_title()} fallback={{ to: "/settings" }}>
      <Fade face={view.kind} fit className="[&>div]:flex [&>div]:flex-col [&>div]:gap-4">
        {view.kind === "loading" && <Skeleton aria-label={m.common_loading()} className="h-24" />}
        {view.kind === "unreadable" && (
          <ErrorState
            title={m.backup_export_load_title()}
            detail={m.backup_export_load_detail()}
            onRetry={exported.retry}
          />
        )}
        {(view.kind === "none" || view.kind === "expired") && (
          <>
            {view.kind === "expired" ? (
              <p role="status" className="text-body">
                {m.backup_export_expired()}
              </p>
            ) : (
              <p className="text-body text-muted-foreground">{m.backup_export_intro()}</p>
            )}
            <StartButton
              label={m.backup_export_request()}
              onClick={() => void exported.request()}
              pending={exported.requesting}
              online={online}
              error={requestError}
            />
          </>
        )}
        {view.kind === "failed" && (
          <>
            <div role="alert" className="flex flex-col gap-1">
              <p className="text-title font-bold">{m.backup_export_build_failed_title()}</p>
              <p className="text-body text-muted-foreground">
                {m.backup_export_build_failed_detail()}
              </p>
            </div>
            <StartButton
              label={m.common_retry()}
              onClick={() => void exported.request()}
              pending={exported.requesting}
              online={online}
              error={requestError}
            />
          </>
        )}
        {view.kind === "pending" && (
          <p role="status" className="flex items-center gap-3 text-body">
            <Spinner aria-hidden role="presentation" />
            {m.backup_export_pending()}
          </p>
        )}
        {view.kind === "ready" && (
          <>
            {view.export.expiresAt !== undefined && (
              <p className="text-label text-muted-foreground">
                {m.backup_export_ready_until({
                  date: formatShort(dateOf(new Date(view.export.expiresAt))),
                })}
              </p>
            )}
            <StartButton
              label={m.backup_export_receive()}
              onClick={() => void exported.receive("bundle")}
              pending={exported.receiving === "bundle"}
              online={online}
              explain={false}
              help={m.backup_export_help_bundle()}
              done={exported.received.has("bundle") ? m.backup_export_received_bundle() : undefined}
            />
            <PhotoBlock
              status={exported.photos.status}
              waiting={exported.pendingPhotos}
              online={online}
              onClick={() => void exported.photos.press()}
              onCancel={exported.photos.cancel}
            />
            <StartButton
              variant="outline"
              label={m.backup_export_calendar()}
              onClick={() => void exported.receive("calendar")}
              pending={exported.receiving === "calendar"}
              online={online}
              explain={false}
              help={m.backup_export_help_calendar()}
              done={
                exported.received.has("calendar") ? m.backup_export_received_calendar() : undefined
              }
            />
            <StartButton
              variant="outline"
              label={m.backup_export_someday()}
              onClick={() => void exported.receive("someday")}
              pending={exported.receiving === "someday"}
              online={online}
              explain={false}
              help={m.backup_export_help_someday()}
              done={
                exported.received.has("someday") ? m.backup_export_received_someday() : undefined
              }
            />
            {exported.receiveError && (
              <p role="alert" className="text-center text-label text-destructive">
                {m.backup_export_receive_error()}
              </p>
            )}
            <StartButton
              variant="ghost"
              label={m.backup_export_request_again()}
              onClick={() => void exported.request()}
              pending={exported.requesting}
              online={online}
              explain={false}
              error={requestError}
            />
            {!online && <OfflineLine />}
          </>
        )}
      </Fade>
    </PageShell>
  );
}
