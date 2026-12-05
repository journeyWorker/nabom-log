import { Fade } from "~/shared/ui/motion/index.ts";
import { useSearch } from "@tanstack/react-router";
import { useState } from "react";
import type { IssuedToken, TokenMode } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { useSingleFlight } from "~/shared/lib/use-single-flight.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import {
  Button,
  PageShell,
  Segmented,
  LocalWait,
  DraftNote,
  TextField,
  useLeaveAsk,
  usePageBack,
} from "~/shared/ui/index.ts";
import { useOnline } from "~/widgets/app-shell/index.ts";
import { TokenFields } from "../model/drafts.ts";
import { TokenFailure, useTokens } from "../model/use-tokens.ts";
import { IssuedView } from "./issued-view.tsx";

const NAME_MAX = 20;

/**
 * `/settings/tokens/new`: an access token to make: a name (up to 20 letters) and a mode, then the server's answer on
 * the same page. The name is a device draft until the token is made or the page is dropped; leaving with a name typed
 * asks as every form does (`useLeaveAsk`). The value of the made token is held in this page's state only: it is in no
 * cache and no draft, and it is gone when the page is. Leaving the page that shows it (the back arrow, 닫기, the
 * browser's back, a reload) without having copied it asks once, and says what is lost.
 */
export function TokenNewPage() {
  const [issued, setIssued] = useState<IssuedToken | undefined>(undefined);
  return (
    <PageShell title={m.tokens_form_title()} fallback={{ to: "/settings/tokens" }}>
      {issued === undefined ? <NewForm onIssued={setIssued} /> : <Issued issued={issued} />}
    </PageShell>
  );
}

/** The made token's value and, while it is not copied, the question before it is left. */
function Issued({ issued }: { readonly issued: IssuedToken }) {
  const [copied, setCopied] = useState(false);
  const leave = usePageBack();
  const { ask } = useLeaveAsk({
    changed: !copied,
    unload: true,
    copy: {
      title: m.tokens_leave_title(),
      detail: m.tokens_leave_detail(),
      go: m.tokens_leave_close(),
      stay: m.tokens_leave_stay(),
    },
  });
  return (
    <>
      <IssuedView issued={issued} onCopied={() => setCopied(true)} onClose={leave} />
      {ask}
    </>
  );
}

function NewForm({ onIssued }: { readonly onIssued: (issued: IssuedToken) => void }) {
  const { create } = useTokens();
  const online = useOnline();
  /* a name typed on the list's last line is the name, over a draft of an earlier visit */
  const { name: given } = useSearch({ strict: false }) as { name?: string };
  const draft = usePageDraft({
    page: "token-new",
    schema: TokenFields,
    initial: { name: "" },
    handed: given === undefined ? undefined : { name: given },
  });
  const [mode, setMode] = useState<TokenMode>("read");
  const [error, setError] = useState<string | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const once = useSingleFlight();
  const { ask } = useLeaveAsk({ changed: draft.ready && draft.value.name !== (given ?? "") });
  let body;
  if (!draft.ready) body = <LocalWait className="h-40 w-full" />;
  else {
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

    body = (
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
        <Button
          type="submit"
          size="primary"
          className="w-full"
          disabled={!online}
          pending={pending}
        >
          {m.tokens_form_submit()}
        </Button>
        {!online && (
          <p role="status" className="text-center text-label text-muted-foreground">
            {m.tokens_offline()}
          </p>
        )}
        {ask}
      </form>
    );
  }
  return <Fade face={draft.ready ? "ready" : "pending"}>{body}</Fade>;
}
