import { Navigate, useCanGoBack, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { AddLine, Button, ErrorState, AppBar, Skeleton } from "~/shared/ui/index.ts";
import { useInvites } from "../model/use-invites.ts";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Invites are the operator's: anyone else is sent back to the menu. */
export function InvitesPage() {
  const viewer = useViewer();
  const { invites, isError, retry, add, revoke } = useInvites();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const [error, setError] = useState<string | undefined>(undefined);

  if (viewer.data === undefined) return null;
  if (!viewer.data.operator) return <Navigate to="/settings" replace />;

  /* a refused address says why in the line and stays typed; one that goes is the next invite */
  const submit = (value: string): Promise<boolean> | boolean => {
    const next = value.trim().toLowerCase();
    if (!EMAIL.test(next)) {
      setError(m.auth_invite_invalid());
      return false;
    }
    if (invites?.some((invite) => invite.email.toLowerCase() === next) === true) {
      setError(m.auth_invite_duplicate());
      return false;
    }
    setError(undefined);
    return add(next);
  };

  return (
    <main className="w-full pb-6">
      <AppBar
        title={m.auth_invites()}
        backLabel={m.common_back()}
        onBack={() =>
          canGoBack ? router.history.back() : void router.navigate({ to: "/settings" })
        }
      />
      <div className="flex flex-col gap-4 px-page pt-4">
        {invites === undefined && !isError && <Skeleton className="h-16" />}
        {invites === undefined && isError && (
          <ErrorState
            title={m.errors_load_title()}
            detail={m.errors_load_detail()}
            onRetry={retry}
          />
        )}
        {invites !== undefined && (
          <ul className="divide-y divide-border overflow-hidden rounded-surface border border-border bg-card">
            {invites.map((invite) => (
              <li key={invite.id} className="flex min-h-row items-center gap-2 py-1 pl-4 pr-2">
                <span className="min-w-0 flex-1 break-all text-body">{invite.email}</span>
                <Button variant="ghost" size="touch" onClick={() => void revoke(invite.id)}>
                  {m.auth_invite_revoke()}
                </Button>
              </li>
            ))}
            <AddLine
              label={m.auth_invite_email()}
              rows={invites.length}
              error={error}
              onType={() => setError(undefined)}
              onAdd={submit}
            />
          </ul>
        )}
      </div>
    </main>
  );
}
