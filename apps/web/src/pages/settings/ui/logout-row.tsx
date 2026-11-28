import { m } from "~/shared/i18n/index.ts";
import { Button, ConfirmDialog } from "~/shared/ui/index.ts";
import { useLogout } from "../model/use-logout.ts";

/**
 * The 로그아웃 row of the settings. Pressed, it waits (the button is busy) while what is still to go up is sent; with
 * nothing left it signs out. With records left it asks first, in the same dialog as every act that cannot be taken back
 * (the list of the settings is not where a question goes): how many there are, that they go from this device with the
 * sign-out, and 지우고 로그아웃 or 취소. Once the sign-out is made and the server has not heard it (no connection), the
 * row says so instead and has nothing to press: it is 로그아웃 대기 until the server has signed out.
 */
export function LogoutRow() {
  const logout = useLogout();
  if (logout.waitingForServer)
    return (
      <div
        role="status"
        className="flex min-h-row flex-col justify-center gap-1 rounded-surface border border-border bg-card px-4 py-3"
      >
        <p className="text-body">{m.sync_logout_waiting()}</p>
        <p className="text-caption text-muted-foreground">{m.sync_logout_waiting_detail()}</p>
      </div>
    );
  return (
    <div className="overflow-hidden rounded-surface border border-border bg-card">
      <Button
        variant="ghost"
        size="touch"
        pending={logout.signingOut}
        onClick={logout.press}
        className="h-row w-full justify-start rounded-none px-4 text-body font-normal"
      >
        {m.auth_logout()}
      </Button>
      <ConfirmDialog
        open={logout.question?.open === true}
        onOpenChange={(open) => {
          if (!open) logout.cancel();
        }}
        title={m.auth_logout_pending_title({ count: logout.question?.count ?? 0 })}
        detail={m.auth_logout_pending()}
        cancelLabel={m.common_cancel()}
        actions={[{ label: m.auth_logout_clear(), onClick: logout.confirm }]}
      />
    </div>
  );
}
