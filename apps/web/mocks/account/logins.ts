/**
 * `logins.list` and `logins.delete` on the mock server, as the `account` plugin and the sign-in's adapter do them: the
 * login that asks first and then the ones used last, a device and a browser picked from the user agent, which is not
 * answered, and the end of a login taking its notification addresses and the ones that say no login.
 */
import {
  AccountSpec,
  failureParts,
  LoginConflict,
  LoginNotFound,
  type Login,
} from "@nabom/contract";
import { describeAgent } from "@nabom/domain";
import { implement, type Implementation } from "../outcome.ts";
import { Failed } from "../schedule.ts";
import { CURRENT_LOGIN } from "./state.ts";

const loginOps = AccountSpec.collections.logins.operations;

export const loginImplementations: Readonly<Record<string, Implementation>> = {
  "logins.list": (state) => ({
    data: {
      items: state.account.logins
        .map(({ userAgent, ...row }): Login => ({
          ...row,
          ...describeAgent(userAgent),
          current: row.id === CURRENT_LOGIN,
        }))
        .toSorted((a, b) => Number(b.current) - Number(a.current) || b.lastUsedAt - a.lastUsedAt),
    },
  }),
  "logins.delete": implement(loginOps.delete, (state, input) => {
    if (input.id === CURRENT_LOGIN)
      throw new Failed(
        failureParts(new LoginConflict({ message: "this is the login you are using" })),
      );
    const { account, weather } = state;
    if (!account.logins.some((row) => row.id === input.id))
      throw new Failed(failureParts(new LoginNotFound({ message: `no login ${input.id}` })));
    account.logins = account.logins.filter((row) => row.id !== input.id);
    const unboundDropped = weather.devices.some((device) => device.login === undefined);
    weather.devices = weather.devices.filter(
      (device) => device.login !== undefined && device.login !== input.id,
    );
    return { data: { id: input.id, unboundDropped }, scopes: [] };
  }),
};
