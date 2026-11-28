import { Navigate, useCanGoBack, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  Button,
  Empty,
  EmptyHeader,
  EmptyTitle,
  ErrorState,
  AppBar,
  Skeleton,
  TextField,
} from "~/shared/ui/index.ts";
import { useInvites } from "../model/use-invites.ts";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Invites are the operator's: anyone else is sent back to the menu. */
export function InvitesPage() {
  const viewer = useViewer();
  const { invites, isError, retry, add, revoke } = useInvites();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  if (viewer.data === undefined) return null;
  if (!viewer.data.operator) return <Navigate to="/settings" replace />;

  const submit = (): void => {
    const next = email.trim().toLowerCase();
    if (!EMAIL.test(next)) return setError(m.auth_invite_invalid());
    if (invites?.some((invite) => invite.email.toLowerCase() === next) === true)
      return setError(m.auth_invite_duplicate());
    setError(undefined);
    void add(next).then((sent) => {
      if (sent) setEmail("");
    });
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
        <form
          className="flex flex-col gap-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <TextField
            label={m.auth_invite_email()}
            value={email}
            onValueChange={(value) => {
              setEmail(value);
              setError(undefined);
            }}
            error={error}
          />
          <Button type="submit" size="primary" className="w-full">
            {m.auth_invite_add()}
          </Button>
        </form>
        {invites === undefined && !isError && <Skeleton className="h-16" />}
        {invites === undefined && isError && (
          <ErrorState
            title={m.errors_load_title()}
            detail={m.errors_load_detail()}
            onRetry={retry}
          />
        )}
        {invites?.length === 0 && (
          <Empty className="flex-none px-page py-10">
            <EmptyHeader>
              <EmptyTitle className="text-body font-normal text-muted-foreground">
                {m.auth_invite_empty()}
              </EmptyTitle>
            </EmptyHeader>
          </Empty>
        )}
        {invites !== undefined && invites.length > 0 && (
          <ul className="divide-y divide-border overflow-hidden rounded-surface border border-border bg-card">
            {invites.map((invite) => (
              <li key={invite.id} className="flex min-h-row items-center gap-2 py-1 pl-4 pr-2">
                <span className="min-w-0 flex-1 break-all text-body">{invite.email}</span>
                <Button variant="ghost" size="touch" onClick={() => void revoke(invite.id)}>
                  {m.auth_invite_revoke()}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
