import type { Ref } from "react";
import type { Login } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { AccessRow } from "~/shared/ui/index.ts";
import { daysOf, nameOf } from "../model/words.ts";

/** One login: its device and browser, the day it was last used and the day it was made, and `로그아웃`. The one in the person's hand says so and has no button: it ends with the sign-out of the settings. */
export function LoginRow({
  login,
  online,
  ending,
  onLogout,
  ref,
}: {
  readonly ref?: Ref<HTMLLIElement>;
  readonly login: Login;
  readonly online: boolean;
  /** `로그아웃` was pressed and the server has not answered. */
  readonly ending: boolean;
  readonly onLogout: () => void;
}) {
  const name = nameOf(login);
  const days = daysOf(login);
  return (
    <AccessRow
      ref={ref}
      name={name}
      marks={login.current && <span className="text-label font-bold">{m.logins_current()}</span>}
      end={
        login.current
          ? undefined
          : {
              label: m.logins_logout(),
              named: m.logins_logout_named({ name }),
              disabled: !online,
              pending: ending,
              onClick: onLogout,
            }
      }
    >
      <p className="text-label text-muted-foreground">
        {m.logins_last_used({ date: days.lastUsed })}
      </p>
      <p className="text-label text-muted-foreground">{m.logins_created({ date: days.created })}</p>
    </AccessRow>
  );
}
