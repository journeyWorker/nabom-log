import { useState } from "react";
import { settleLogout } from "~/shared/auth/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { Button } from "~/shared/ui/index.ts";
import { afterSignIn } from "../model/after-sign-in.ts";

const PERSONAS = ["ttottungi", "journey", "empty"] as const;
type Persona = (typeof PERSONAS)[number];

const PERSONA_NAMES: Readonly<Record<Persona, Say>> = {
  ttottungi: m.qa_ttottungi,
  journey: m.qa_journey,
  empty: m.qa_empty,
};

/** Signs a test account in through the dev Worker (`POST /api/qa/login`: better-auth's own email sign-in) and opens the address asked for, or the app. */
const enter = async (persona: Persona, redirect: string | undefined): Promise<void> => {
  // a sign-out still waiting for the server is finished first, as the sign-in with Google does
  if (!(await settleLogout())) throw new Error("qa-login");
  const response = await fetch("/api/qa/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ persona }),
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error("qa-login");
  window.location.assign(afterSignIn(redirect));
};

/**
 * The test sign-in of the dev build (docs/agents/qa.md): one button for each test account. It is in the build only when
 * `VITE_QA_LOGIN=1` (`bun run deploy:dev`); the production build has neither this file nor the route it calls.
 */
export function QaLogin({ redirect }: { readonly redirect?: string | undefined }) {
  const [pending, setPending] = useState<Persona | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  return (
    <section aria-labelledby="qa-login-title" className="flex w-full flex-col gap-2 border-t pt-4">
      <h2 id="qa-login-title" className="text-title font-bold">
        {m.qa_title()}
      </h2>
      <p className="text-label text-muted-foreground">{m.qa_hint()}</p>
      {failed && (
        <p role="alert" className="text-label">
          {m.qa_failed()}
        </p>
      )}
      {PERSONAS.map((persona) => (
        <Button
          key={persona}
          variant="outline"
          size="touch"
          className="w-full"
          pending={pending === persona}
          disabled={pending !== undefined}
          onClick={() => {
            setPending(persona);
            setFailed(false);
            // failure-policy: the test sign-in failing is shown as the failed line and the buttons are usable again
            enter(persona, redirect).catch(() => {
              setFailed(true);
              setPending(undefined);
            });
          }}
        >
          {PERSONA_NAMES[persona]()}
        </Button>
      ))}
    </section>
  );
}
