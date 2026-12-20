import { AnimatePresence } from "motion/react";
import { Fade } from "~/shared/ui/motion/index.ts";
import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { EmotionState } from "@nabom/domain";
import { useEmotions } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { AppBar, ErrorState, PageShell, Skeleton } from "~/shared/ui/index.ts";
import { EmotionForm } from "./emotion-form.tsx";
import { ADD_LINE, EmotionList, type ListFocus } from "./emotion-list.tsx";

type View =
  | { readonly kind: "list" }
  | { readonly kind: "form"; readonly emotion?: EmotionState; readonly name?: string };

/**
 * `/moods`: the emotion list of the person: add one, change a name or an emoji, hide one or bring it back, move one up
 * or down, and delete one they added (D130): a hidden one leaves the choice, a deleted one leaves the list for good, and
 * the days that were given either keep it.
 * The list is a screen to look at, so the tab bar is under it; the form of one emotion is one to write in, so it is a
 * page of its own over the tabs (`PageShell`), whose way back and 취소 both return to the list.
 */
export function MoodsPage() {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const [view, setView] = useState<View>({ kind: "list" });
  const [focus, setFocus] = useState<ListFocus | undefined>(undefined);
  const { emotions, status, refetch } = useEmotions();
  /* whether the last thing the person did was a key: the line to add on raises the soft keyboard, so a press never lands there (D119, D131) */
  const keyed = useRef(false);
  useEffect(() => {
    const key = (): void => {
      keyed.current = true;
    };
    const press = (): void => {
      keyed.current = false;
    };
    document.addEventListener("keydown", key, true);
    document.addEventListener("pointerdown", press, true);
    return () => {
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("pointerdown", press, true);
    };
  }, []);

  const nextFocus = useRef<ListFocus>(undefined);
  /* the row that opened the form is gone: the focus goes to the row under it; from the last row, by a key to the line to
     add on, by a press to the row above (D131). The default emotions are never deleted, so there is always a row above */
  const deleted = (id: string): void => {
    const rows = emotions.filter((each) => each.deleted !== true);
    const at = rows.findIndex((each) => each.id === id);
    const key = rows[at + 1]?.id ?? (keyed.current ? ADD_LINE : rows[at - 1]?.id);
    if (key !== undefined) nextFocus.current = { key, n: (focus?.n ?? 0) + 1 };
    setView({ kind: "list" });
  };
  return (
    <>
      <main className="w-full pb-6">
        <AppBar
          title={m.record_manage_title()}
          backLabel={m.common_back()}
          onBack={() => (canGoBack ? router.history.back() : void router.navigate({ to: "/" }))}
        />
        <div data-arrive>
          <Fade
            face={status}
            fit
            className="px-margin pt-4 [&>div]:flex [&>div]:flex-col [&>div]:gap-4"
          >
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
                focus={focus}
                onAdd={(name) => setView({ kind: "form", name })}
                onEdit={(emotion) => setView({ kind: "form", emotion })}
              />
            )}
          </Fade>
        </div>
      </main>
      <AnimatePresence
        initial={false}
        onExitComplete={() => {
          const next = nextFocus.current;
          if (next === undefined) return;
          nextFocus.current = undefined;
          setFocus(next);
        }}
      >
        {view.kind === "form" && (
          <PageShell
            key="emotion-form"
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
              onDeleted={() => {
                if (view.emotion !== undefined) deleted(view.emotion.id);
              }}
            />
          </PageShell>
        )}
      </AnimatePresence>
    </>
  );
}
