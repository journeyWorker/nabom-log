import { useBlocker, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { IssuedToken, TokenMode } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { useSingleFlight } from "~/shared/lib/use-single-flight.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import {
  Button,
  ConfirmDialog,
  PageShell,
  Segmented,
  LocalWait,
  DraftNote,
  TextField,
  usePageBack,
} from "~/shared/ui/index.ts";
import { useOnline } from "~/widgets/app-shell/index.ts";
import { TokenFields } from "../model/drafts.ts";
import { TokenFailure, useTokens } from "../model/use-tokens.ts";
import { IssuedView } from "./issued-view.tsx";

const NAME_MAX = 20;

/**
 * `/settings/tokens/new`: an access token to make: a name (up to 20 letters) and a mode, then the server's answer on
 * the same page. The name is a device draft until the token is made or the page is dropped. The value of the made
 * token is held in this page's state only: it is in no cache and no draft, and it is gone when the page is. Leaving
 * the page that shows it (the back arrow, 닫기, the browser's back) without having copied it asks once.
 */
export function TokenNewPage() {
  const [issued, setIssued] = useState<IssuedToken | undefined>(undefined);
  const [copied, setCopied] = useState(false);
  /* the question put by the page's own way out (the back arrow, 닫기); the browser's back is the blocker's */
  const [asking, setAsking] = useState(false);
  /* set when the question was answered 닫기: the leave that follows is let through */
  const allowed = useRef(false);
  const unsaved = issued !== undefined && !copied;
  const blocker = useBlocker({
    shouldBlockFn: () => unsaved && !allowed.current,
    disabled: !unsaved,
    enableBeforeUnload: unsaved,
    withResolver: true,
  });

  return (
    <PageShell
      title={m.tokens_form_title()}
      fallback={{ to: "/settings/tokens" }}
      beforeLeave={() => {
        if (!unsaved || allowed.current) return false;
        setAsking(true);
        return true;
      }}
    >
      {issued === undefined ? (
        <NewForm onIssued={setIssued} />
      ) : (
        <Issued
          issued={issued}
          onCopied={() => setCopied(true)}
          asking={asking || blocker.status === "blocked"}
          onStay={() => {
            setAsking(false);
            if (blocker.status === "blocked") blocker.reset();
          }}
          onLeave={() => {
            setAsking(false);
            allowed.current = true;
            if (blocker.status === "blocked") blocker.proceed();
          }}
          byBrowser={blocker.status === "blocked"}
        />
      )}
    </PageShell>
  );
}

/** The made token's value and, when it is left uncopied, the question (inside the shell, to leave by its way). */
function Issued({
  issued,
  onCopied,
  asking,
  byBrowser,
  onStay,
  onLeave,
}: {
  readonly issued: IssuedToken;
  readonly onCopied: () => void;
  readonly asking: boolean;
  /** The question came from the browser's back (the router holds that navigation), not from the page's own way out. */
  readonly byBrowser: boolean;
  readonly onStay: () => void;
  /** The question answered 닫기: lets the leave go. */
  readonly onLeave: () => void;
}) {
  const leave = usePageBack();
  return (
    <>
      <IssuedView issued={issued} onCopied={onCopied} onClose={leave} />
      <ConfirmDialog
        open={asking}
        onOpenChange={(open) => !open && onStay()}
        title={m.tokens_leave_title()}
        detail={m.tokens_leave_detail()}
        actions={[
          {
            label: m.tokens_leave_close(),
            onClick: () => {
              onLeave();
              if (!byBrowser) leave();
            },
          },
        ]}
        cancelLabel={m.tokens_leave_stay()}
      />
    </>
  );
}

function NewForm({ onIssued }: { readonly onIssued: (issued: IssuedToken) => void }) {
  const { create } = useTokens();
  const online = useOnline();
  const draft = usePageDraft({ page: "token-new", schema: TokenFields, initial: { name: "" } });
  /* a name typed on the list's last line is the name, over a draft of an earlier visit: once, when the form is there */
  const { name: given } = useSearch({ strict: false }) as { name?: string };
  const handed = useRef(false);
  useEffect(() => {
    if (!draft.ready || handed.current || given === undefined) return;
    handed.current = true;
    draft.patch({ name: given });
  }, [draft, given]);
  const [mode, setMode] = useState<TokenMode>("read");
  const [error, setError] = useState<string | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const once = useSingleFlight();
  if (!draft.ready) return <LocalWait className="h-40 w-full" />;

  const submit = (): void => {
    if (!online || pending) return;
    const name = draft.value.name.trim();
    if (name === "") return setError(m.tokens_error_name_required());
    setError(undefined);
    // held in the handler too: a second Enter or press can come before the first is drawn as waiting
    void once("create", () => {
      setPending(true);
      return create(name, mode).then(
        (made) => {
          setPending(false);
          /* made: the name is no longer a draft; the value goes to the page's state and nowhere else */
          draft.discard();
          onIssued(made);
        },
        (failure: unknown) => {
          setPending(false);
          setError(failure instanceof TokenFailure ? failure.say() : m.tokens_error_create());
        },
      );
    });
  };

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <TextField
        autoFocus
        label={m.tokens_form_name()}
        note={<DraftNote restored={draft.restored} onRevert={draft.revert} />}
        value={draft.value.name}
        maxLength={NAME_MAX}
        onValueChange={(name) => {
          draft.patch({ name });
          setError(undefined);
        }}
        error={error}
      />
      <Segmented
        aria-label={m.tokens_mode_label()}
        value={mode}
        onValueChange={setMode}
        options={[
          { value: "read", label: m.tokens_mode_read() },
          { value: "write", label: m.tokens_mode_write() },
        ]}
      />
      <Button type="submit" size="primary" className="w-full" disabled={!online} pending={pending}>
        {m.tokens_form_submit()}
      </Button>
      {!online && (
        <p role="status" className="text-center text-label text-muted-foreground">
          {m.tokens_offline()}
        </p>
      )}
    </form>
  );
}
