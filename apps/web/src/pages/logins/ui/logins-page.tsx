import { m } from "~/shared/i18n/index.ts";
import { useBackTo } from "~/shared/lib/history/index.ts";
import {
  Alert,
  AppBar,
  Card,
  ConfirmDialog,
  ReadError,
  Skeleton,
  useEnding,
} from "~/shared/ui/index.ts";
import { Fade, MotionRows } from "~/shared/ui/motion/index.ts";
import { useOnline } from "~/widgets/app-shell/index.ts";
import { logoutReason, useLogins } from "../model/use-logins.ts";
import { daysOf, nameOf } from "../model/words.ts";
import { LoginRow } from "./login-row.tsx";

/**
 * 로그인한 기기: the person's logins, the one in their hand first, and `로그아웃` for the others, as the list of the
 * access keys has `폐기`: asked once, sent at once, and with no connection not pressed, with the reason over the list.
 */
export function LoginsPage() {
  const { logins, isError, retry, logout, unboundDropped } = useLogins();
  const online = useOnline();
  const leave = useBackTo({ to: "/settings" });
  const ending = useEnding(logout, logoutReason);
  const { asked } = ending;

  return (
    <main className="w-full pb-6">
      <AppBar title={m.logins_title()} backLabel={m.common_back()} onBack={leave} />
      <div data-arrive className="flex flex-col gap-4 px-margin pt-4">
        <Fade face={!online && "offline"} fit className="-mb-4">
          <div className="pb-4">
            <Alert role="status" tone="info" title={m.logins_offline()} />
          </div>
        </Fade>
        <Fade face={ending.error !== undefined && "error"} fit className="-mb-4">
          <div className="pb-4">
            <Alert tone="error" title={ending.error} />
          </div>
        </Fade>
        <Fade face={unboundDropped && "unbound"} fit className="-mb-4">
          <div className="pb-4">
            <Alert role="status" tone="info" title={m.logins_unbound_dropped()} />
          </div>
        </Fade>
        <Fade face={logins !== undefined ? "list" : isError ? "error" : "pending"} fit>
          {logins === undefined && !isError && (
            <Skeleton aria-label={m.common_loading()} className="h-24" />
          )}
          {logins === undefined && isError && (
            <ReadError title={m.logins_load_title()} onRetry={retry} />
          )}
          {logins !== undefined && (
            <Card className="overflow-hidden">
              <ul>
                <MotionRows>
                  {logins.map((login) => (
                    <LoginRow
                      key={login.id}
                      login={login}
                      online={online}
                      ending={ending.isWaiting(login)}
                      onLogout={() => ending.ask(login)}
                    />
                  ))}
                </MotionRows>
              </ul>
            </Card>
          )}
        </Fade>
      </div>
      <ConfirmDialog
        open={ending.open}
        onOpenChange={(open) => !open && ending.leave()}
        title={asked === undefined ? "" : m.logins_logout_title({ name: nameOf(asked) })}
        detail={asked === undefined ? "" : m.logins_logout_detail(daysOf(asked))}
        actions={[{ label: m.logins_logout(), onClick: ending.confirm }]}
        cancelLabel={m.common_cancel()}
      />
    </main>
  );
}
