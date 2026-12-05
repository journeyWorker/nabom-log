import { Fade } from "~/shared/ui/motion/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { Alert, Button, ErrorState, PageShell, Skeleton, StepperDots } from "~/shared/ui/index.ts";
import { useOnline } from "~/widgets/app-shell/index.ts";
import { useImport } from "../model/use-import.ts";
import { ApplyingView } from "./applying-view.tsx";
import { PickBlock } from "./pick-block.tsx";
import { PreviewView, PROBLEMS } from "./preview-view.tsx";
import { ResultView } from "./result-view.tsx";
import { StartButton } from "./start-button.tsx";

/** The steps of 가져오기, one screen each (Avara's `wizard`, its head drawn as the stepper's dots): the file, what it would add, the adding, the end. */
const STEPS = { pick: 0, previewed: 1, applying: 2, failed: 3, done: 3 } as const;

/**
 * 가져오기: a file is chosen and looked at on the device; what it would add is the preview; `가져오기` adds it (never over
 * what is there), progress is a count, and the end says what came in and what did not. The state is the server's, so
 * leaving and coming back finds the same preview, or the restore as far as it got. With no connection nothing begins,
 * and it says why. The dots over the steps say how far along the four it is; they stand still, and a step that comes
 * by itself (the end of the adding) moves nothing but itself.
 */
export function ImportPage() {
  const imported = useImport();
  const online = useOnline();
  const { view } = imported;
  const chosen =
    imported.pack === undefined
      ? undefined
      : { name: imported.pack.name, count: imported.pack.ids.length };
  return (
    <PageShell title={m.backup_import_title()} fallback={{ to: "/settings" }}>
      <Fade face={view.kind} fit className="[&>div]:flex [&>div]:flex-col [&>div]:gap-4">
        {view.kind in STEPS && (
          <StepperDots
            at={STEPS[view.kind as keyof typeof STEPS]}
            total={4}
            label={m.backup_import_step({
              at: STEPS[view.kind as keyof typeof STEPS] + 1,
              total: 4,
            })}
            className="mx-auto mb-2 w-full max-w-40"
          />
        )}
        {view.kind === "loading" && <Skeleton aria-label={m.common_loading()} className="h-24" />}
        {view.kind === "unreadable" && (
          <ErrorState
            title={m.backup_import_load_title()}
            detail={m.backup_import_load_detail()}
            onRetry={imported.retry}
          />
        )}
        {view.kind === "pick" && (
          <PickBlock
            notice={imported.notice}
            checking={imported.checking}
            online={online}
            onPick={(file) => void imported.pick(file)}
          />
        )}
        {view.kind === "previewed" && (
          <PreviewView
            preview={view.import}
            online={online}
            asking={imported.asking}
            problem={imported.problem}
            pack={chosen}
            packError={imported.packError}
            onPickPack={(file) => void imported.pickPack(file)}
            onRestore={(confirm) => void imported.apply(confirm)}
            onClose={() => void imported.close()}
          />
        )}
        {view.kind === "applying" && (
          <ApplyingView
            done={view.import.progress?.done ?? 0}
            total={view.import.progress?.total ?? 0}
            lost={!online}
          />
        )}
        {view.kind === "failed" && (
          <>
            <Alert tone="error" title={m.backup_import_failed_title()}>
              {m.backup_import_failed_detail()}
            </Alert>
            <StartButton
              label={m.backup_import_restore_again()}
              onClick={() => void imported.apply(view.import.otherAccount)}
              pending={imported.asking}
              online={online}
              error={imported.problem === undefined ? undefined : PROBLEMS[imported.problem]()}
            />
            <Button
              size="touch"
              variant="ghost"
              className="w-full"
              disabled={imported.asking}
              onClick={() => void imported.close()}
            >
              {m.backup_import_close()}
            </Button>
          </>
        )}
        {view.kind === "done" && view.import.result !== undefined && (
          <ResultView
            result={view.import.result}
            hasPhotos={view.import.adds.photos > 0}
            pack={chosen}
            packError={imported.packError}
            tally={imported.tally}
            sending={imported.sending}
            online={online}
            onPickPack={(file) => void imported.pickPack(file)}
            onRetryPhotos={imported.retryPhotos}
            onClose={() => void imported.close()}
          />
        )}
      </Fade>
    </PageShell>
  );
}
