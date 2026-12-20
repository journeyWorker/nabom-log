import { Fade } from "~/shared/ui/motion/index.ts";
import { Navigate, useCanGoBack, useRouter } from "@tanstack/react-router";
import { useLineDraft } from "~/shared/outbox/index.ts";
import { useState } from "react";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { AddLine, AppBar, Button, Card, ErrorState, Item, Skeleton } from "~/shared/ui/index.ts";
import { useInvites } from "../model/use-invites.ts";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Invites are the operator's: anyone else is sent back to the menu. */
export function InvitesPage() {
  const viewer = useViewer();
  const writing = useLineDraft("invites");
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
      <div data-arrive>
        <Fade
          face={invites !== undefined ? "list" : isError ? "error" : "pending"}
          fit
          className="px-margin pt-4 [&>div]:flex [&>div]:flex-col [&>div]:gap-4"
        >
          {invites === undefined && !isError && <Skeleton className="h-16" />}
          {invites === undefined && isError && (
            <ErrorState
              title={m.errors_load_title()}
              detail={m.errors_load_detail()}
              onRetry={retry}
            />
          )}
          {invites !== undefined && (
            <Card className="p-1.5">
              <ul className="flex flex-col gap-0.5">
                {invites.map((invite) => (
                  <li key={invite.id}>
                    <Item
                      title={invite.email}
                      className="pr-1"
                      actions={
                        <Button variant="ghost" size="touch" onClick={() => void revoke(invite.id)}>
                          {m.auth_invite_revoke()}
                        </Button>
                      }
                    />
                  </li>
                ))}
                <AddLine
                  label={m.auth_invite_email()}
                  draft={writing}
                  rows={invites.length}
                  error={error}
                  onType={() => setError(undefined)}
                  onAdd={submit}
                />
              </ul>
            </Card>
          )}
        </Fade>
      </div>
    </main>
  );
}
