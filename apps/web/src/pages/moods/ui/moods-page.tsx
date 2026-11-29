import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import type { EmotionState } from "@nabom/domain";
import { useEmotions } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { AppBar, ErrorState, PageShell, Skeleton } from "~/shared/ui/index.ts";
import { EmotionForm } from "./emotion-form.tsx";
import { EmotionList } from "./emotion-list.tsx";

type View =
  | { readonly kind: "list" }
  | { readonly kind: "form"; readonly emotion?: EmotionState; readonly name?: string };

/**
 * `/moods`: the emotion list of the person: add one, change a name or an emoji, hide one or bring it back, move one up
 * or down. Nothing here deletes an emotion: a hidden one leaves the choice and the days that were given it keep it.
 * The list is a screen to look at, so the tab bar is under it; the form of one emotion is one to write in, so it is a
 * page of its own over the tabs (`PageShell`), whose way back and 취소 both return to the list.
 */
export function MoodsPage() {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const [view, setView] = useState<View>({ kind: "list" });
  const { status, refetch } = useEmotions();
  return (
    <>
      <main className="w-full pb-6">
        <AppBar
          title={m.record_manage_title()}
          backLabel={m.common_back()}
          onBack={() => (canGoBack ? router.history.back() : void router.navigate({ to: "/" }))}
        />
        <div className="flex flex-col gap-4 px-page pt-4">
          {status === "pending" && <Skeleton className="h-40 w-full" />}
          {status === "error" && (
            <ErrorState
              title={m.errors_load_title()}
              detail={m.errors_load_detail()}
              onRetry={refetch}
            />
          )}
          {status === "success" && (
            <EmotionList
              onAdd={(name) => setView({ kind: "form", name })}
              onEdit={(emotion) => setView({ kind: "form", emotion })}
            />
          )}
        </div>
      </main>
      {view.kind === "form" && (
        <PageShell
          title={(view.emotion === undefined
            ? m.record_emotion_form_add
            : m.record_emotion_form_edit)()}
          fallback={{ to: "/moods" }}
          beforeLeave={() => {
            setView({ kind: "list" });
            return true;
          }}
        >
          <EmotionForm
            key={view.emotion?.id ?? "new"}
            emotion={view.emotion}
            name={view.name}
            onBack={() => setView({ kind: "list" })}
          />
        </PageShell>
      )}
    </>
  );
}
