import { useId, useState } from "react";
import { settleLogout } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { Button, Input } from "~/shared/ui/index.ts";
import { afterSignIn } from "../model/after-sign-in.ts";

const PERSONAS = ["ttottungi", "journey", "empty"] as const;
type Persona = (typeof PERSONAS)[number];

type Issue = "invalid" | "not-found" | "not-selected" | "not-ready" | "seed-failed" | "unavailable";

const enter = async (
  runId: string,
  persona: Persona,
  redirect: string | undefined,
): Promise<Issue | undefined> => {
  if (!(await settleLogout())) return "unavailable";
  const response = await fetch("/api/qa/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ runId, persona }),
    credentials: "same-origin",
  });
  if (response.status === 400) return "invalid";
  if (response.status === 404 || response.status === 409) {
    const body: unknown = await response.json();
    const code =
      typeof body === "object" && body !== null && "error" in body ? body.error : undefined;
    switch (code) {
      case "QA_PERSONA_NOT_FOUND":
        return "not-found";
      case "QA_PERSONA_NOT_SELECTED":
        return "not-selected";
      case "QA_PERSONA_NOT_READY":
        return "not-ready";
      case "QA_PERSONA_FAILED":
        return "seed-failed";
    }
  }
  if (!response.ok) return "unavailable";
  window.location.assign(afterSignIn(redirect));
  return undefined;
};

/**
 * The test sign-in of the dev build (docs/agents/qa.md): one button for each test account. It is in the build only when
 * `VITE_QA_LOGIN=1` (`bun run deploy:dev`); the production build has neither this file nor the route it calls.
 */
export function QaLogin({ redirect }: { readonly redirect?: string | undefined }) {
  const inputId = useId();
  const helpId = useId();
  const [runId, setRunId] = useState(() =>
    (new URLSearchParams(window.location.search).get("run") ?? "").toLowerCase(),
  );
  const [pending, setPending] = useState<Persona | undefined>(undefined);
  const [issue, setIssue] = useState<Issue | undefined>(undefined);
  let help = "";
  switch (issue) {
    case "invalid":
      help = m.qa_run_invalid();
      break;
    case "not-found":
      help = m.qa_not_found();
      break;
    case "not-selected":
      help = m.qa_not_selected();
      break;
    case "not-ready":
      help = m.qa_not_ready();
      break;
    case "seed-failed":
      help = m.qa_seed_failed();
      break;
    case "unavailable":
      help = m.qa_failed();
      break;
    case undefined:
      if (runId === "") help = m.qa_run_required();
      break;
  }
  return (
    <section aria-labelledby="qa-login-title" className="flex w-full flex-col gap-2 border-t pt-4">
      <h2 id="qa-login-title" className="text-title font-bold">
        {m.qa_title()}
      </h2>
      <label className="text-label" htmlFor={inputId}>
        {m.qa_run_label()}
      </label>
      <Input
        id={inputId}
        name="run"
        value={runId}
        aria-describedby={helpId}
        aria-invalid={issue === "invalid"}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        disabled={pending !== undefined}
        onChange={(event) => {
          setRunId(event.currentTarget.value);
          setIssue(undefined);
        }}
      />
      <p id={helpId} aria-live="polite" className="h-10 text-label text-muted-foreground">
        {help}
      </p>
      {PERSONAS.map((persona) => (
        <Button
          key={persona}
          variant="outline"
          size="touch"
          className="w-full"
          pending={pending === persona}
          type="button"
          disabled={runId === "" || pending !== undefined}
          onClick={() => {
            setIssue(undefined);
            setPending(persona);
            // failure-policy: a transport failure uses the existing dev sign-in error message.
            void enter(runId, persona, redirect)
              .catch((): Issue => "unavailable")
              .then((next) => {
                if (next === undefined) return;
                setIssue(next);
                setPending(undefined);
              });
          }}
        >
          {persona === "ttottungi"
            ? m.qa_ttottungi()
            : persona === "journey"
              ? m.qa_journey()
              : m.qa_empty()}
        </Button>
      ))}
    </section>
  );
}
