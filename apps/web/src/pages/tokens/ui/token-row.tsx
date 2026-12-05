import type { Ref } from "react";
import type { AccessToken, TokenMode } from "~/shared/api/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { formatShort, partsOf, todayOf } from "~/shared/lib/dates.ts";
import { Button } from "~/shared/ui/index.ts";
import { MotionRow } from "~/shared/ui/motion/index.ts";

const MODE_NAMES: Readonly<Record<TokenMode, Say>> = {
  read: m.tokens_mode_read,
  write: m.tokens_mode_write,
};

/** A day in the product's notation: `11/26`, and with its year (`2027/2/24`) when it is not this year's. */
const dateOf = (day: string): string => {
  const { year, month, day: date } = partsOf(day);
  return year === partsOf(todayOf()).year
    ? formatShort(day)
    : m.tokens_date_with_year({ year, month, day: date });
};

/**
 * One token: its name and mode, how its value begins (the first twelve letters), the days, and `폐기`. A token in its
 * last seven days says `곧 만료` in bold, and one past its day says `만료` quietly with its whole line in the supporting
 * colour: it is refused already, so nothing in it asks to be read first. The button's name carries the token's name, so
 * the rows are not all called `폐기`. A revoked key folds shut (100ms, as a routine leaves 루틴 관리); the row's height
 * and padding are inside the fold so that nothing holds it open.
 */
export function TokenRow({
  token,
  online,
  revoking,
  onRevoke,
  ref,
}: {
  readonly ref?: Ref<HTMLLIElement>;
  readonly token: AccessToken;
  readonly online: boolean;
  /** `폐기` was pressed and the server has not answered. */
  readonly revoking: boolean;
  readonly onRevoke: () => void;
}) {
  const expired = token.state === "expired";
  return (
    <MotionRow ref={ref} className="border-b border-border last:border-b-0">
      <div className="flex min-h-row items-center gap-2 py-2 pl-4 pr-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="flex flex-wrap items-baseline gap-x-2 text-body">
            <span className={cx("break-all", expired ? "text-muted-foreground" : "font-bold")}>
              {token.name}
            </span>
            <span className="text-label text-muted-foreground">{MODE_NAMES[token.mode]()}</span>
            {token.state === "expiring" && (
              <span className="text-label font-bold">{m.tokens_state_expiring()}</span>
            )}
            {expired && (
              <span className="text-label text-muted-foreground">{m.tokens_state_expired()}</span>
            )}
          </p>
          <p className="break-all font-mono text-label text-muted-foreground">{token.prefix}</p>
          <p className="text-label text-muted-foreground">
            {m.tokens_created({ date: dateOf(token.createdOn) })}
            {" · "}
            {m.tokens_expires({ date: dateOf(token.expiresOn) })}
          </p>
          <p className="text-label text-muted-foreground">
            {token.lastUsedOn === undefined
              ? m.tokens_never_used()
              : m.tokens_last_used({ date: dateOf(token.lastUsedOn) })}
          </p>
        </div>
        <Button
          variant="ghost"
          size="touch"
          disabled={!online}
          pending={revoking}
          aria-label={m.tokens_revoke_named({ name: token.name })}
          onClick={onRevoke}
        >
          {m.tokens_revoke()}
        </Button>
      </div>
    </MotionRow>
  );
}
