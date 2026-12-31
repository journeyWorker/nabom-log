import { Effect } from "effect";
import { Fade } from "~/shared/ui/motion/index.ts";
import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { useLineDraft } from "~/shared/outbox/index.ts";
import { useState } from "react";
import type { AccessToken } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { useRememberOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import { useSingleFlight } from "~/shared/lib/use-single-flight.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import {
  AddLine,
  Alert,
  Card,
  ConfirmDialog,
  ReadError,
  AppBar,
  Skeleton,
} from "~/shared/ui/index.ts";
import { useOnline } from "~/widgets/app-shell/index.ts";
import { TokenFailure, useTokens } from "../model/use-tokens.ts";
import { TokenRow } from "./token-row.tsx";
import { MotionRows } from "~/shared/ui/motion/index.ts";

/** How many keys a person may have that are not past their day (the server's limit; a key past its day is not counted). */
const LIMIT = 5;

/** A key's name is 20 letters at most. */
const NAME_MAX = 20;

/**
 * 접근 키: the tokens of the person (what the CLI and MCP clients are given): a list, `만들기` and `폐기`. A read shows
 * the copy of the device with no connection; making and revoking need the connection and say so when there is none.
 * Neither is kept to be sent later: a made token's value is seen once, on the page 만들기 opens (`/settings/tokens/new`),
 * and nowhere else. The newest key is on top; the keys past their day are under their own small heading, because they
 * are not counted against the five and a full list should not look like it is over the limit when it is not.
 */
export function TokensPage() {
  const { tokens, isError, retry, revoke } = useTokens();
  const online = useOnline();
  const writing = useLineDraft("tokens");
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const navigate = useNavigate();
  const remember = useRememberOpener();
  useRestoreOpener();
  const [revoking, setRevoking] = useState<AccessToken | undefined>(undefined);
  const [revokeError, setRevokeError] = useState<string | undefined>(undefined);
  /* the keys whose `폐기` has gone to the server and is not answered yet */
  const [revokingIds, setRevokingIds] = useState<ReadonlySet<string>>(new Set());
  const once = useSingleFlight();

  /* the server lists the oldest first: the newest is on top, and a key made now is where the eye already is */
  const newestFirst = tokens?.toReversed().sort((a, b) => b.createdOn.localeCompare(a.createdOn));
  const live = newestFirst?.filter((token) => token.state !== "expired") ?? [];
  const expired = newestFirst?.filter((token) => token.state === "expired") ?? [];
  const full = live.length >= LIMIT;

  const confirmRevoke = (token: AccessToken): void => {
    setRevoking(undefined);
    setRevokeError(undefined);
    // held in the handler too: a second press can come before the first is drawn as waiting
    void once(`revoke:${token.id}`, () =>
      runBrowser(
        Effect.gen(function* () {
          setRevokingIds((was) => new Set(was).add(token.id));
          yield* tryPromise(() => revoke(token.id)).pipe(
            // failure-policy: a refused revoke is told on the screen in words (`revokeError`), nothing is lost
            Effect.catchTag("BrowserOperationError", ({ cause }) =>
              Effect.sync(() => {
                setRevokeError(
                  cause instanceof TokenFailure ? cause.say() : m.tokens_error_revoke(),
                );
              }),
            ),
            Effect.ensuring(
              Effect.sync(() => {
                setRevokingIds((was) => {
                  const next = new Set(was);
                  next.delete(token.id);
                  return next;
                });
              }),
            ),
          );
        }),
      ),
    );
  };

  return (
    <main className="w-full pb-6">
      <AppBar
        title={m.tokens_title()}
        backLabel={m.common_back()}
        onBack={() =>
          canGoBack ? router.history.back() : void router.navigate({ to: "/settings" })
        }
      />
      <div data-arrive className="flex flex-col gap-4 px-margin pt-4">
        <p className="text-label text-muted-foreground">{m.tokens_intro()}</p>
        <Fade face={!online ? "offline" : full ? "full" : false} fit className="-mb-4">
          <div className="pb-4">
            <Alert
              role="status"
              tone="info"
              title={!online ? m.tokens_offline() : m.tokens_limit()}
            />
          </div>
        </Fade>
        <Fade face={revokeError !== undefined && "error"} fit className="-mb-4">
          <div className="pb-4">
            <Alert tone="error" title={revokeError} />
          </div>
        </Fade>
        <Fade
          face={tokens !== undefined ? "list" : isError ? "error" : "pending"}
          fit
          className="[&>div]:flex [&>div]:flex-col [&>div]:gap-4"
        >
          {tokens === undefined && !isError && (
            <Skeleton aria-label={m.common_loading()} className="h-24" />
          )}
          {tokens === undefined && isError && (
            <ReadError title={m.tokens_load_title()} onRetry={retry} />
          )}
          {tokens !== undefined && (
            <Card className="overflow-hidden">
              <ul>
                <MotionRows>
                  {live.map((token) => (
                    <TokenRow
                      key={token.id}
                      token={token}
                      online={online}
                      revoking={revokingIds.has(token.id)}
                      onRevoke={() => setRevoking(token)}
                    />
                  ))}
                </MotionRows>
                {online && !full && (
                  <AddLine
                    label={m.tokens_create()}
                    draft={writing}
                    rows={live.length}
                    maxLength={NAME_MAX}
                    onAdd={(name) => {
                      remember("create");
                      void navigate({ to: "/settings/tokens/new", search: { name } });
                      return true;
                    }}
                  />
                )}
              </ul>
            </Card>
          )}
          {expired.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-label font-medium text-muted-foreground">
                {m.tokens_expired_title()}
              </h2>
              <Card className="overflow-hidden">
                <ul>
                  <MotionRows>
                    {expired.map((token) => (
                      <TokenRow
                        key={token.id}
                        token={token}
                        online={online}
                        revoking={revokingIds.has(token.id)}
                        onRevoke={() => setRevoking(token)}
                      />
                    ))}
                  </MotionRows>
                </ul>
              </Card>
            </section>
          )}
        </Fade>
      </div>
      <ConfirmDialog
        open={revoking !== undefined}
        onOpenChange={(open) => !open && setRevoking(undefined)}
        title={m.tokens_revoke_title({ name: revoking?.name ?? "" })}
        detail={m.tokens_revoke_detail()}
        actions={[
          {
            label: m.tokens_revoke(),
            onClick: () => revoking !== undefined && confirmRevoke(revoking),
          },
        ]}
        cancelLabel={m.common_cancel()}
      />
    </main>
  );
}
