import type { Ref } from "react";
import type { AccessToken, TokenMode } from "~/shared/api/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { formatShortWithYear } from "~/shared/lib/dates.ts";
import { AccessRow } from "~/shared/ui/index.ts";

const MODE_NAMES: Readonly<Record<TokenMode, Say>> = {
  read: m.tokens_mode_read,
  write: m.tokens_mode_write,
};

/**
 * One token: its name and mode, how its value begins (the first twelve letters), the days, and `폐기`. A token in its
 * last seven days says `곧 만료` in bold, and one past its day says `만료` quietly with its whole line in the supporting
 * colour: it is refused already.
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
    <AccessRow
      ref={ref}
      name={token.name}
      quiet={expired}
      marks={
        <>
          <span className="text-label text-muted-foreground">{MODE_NAMES[token.mode]()}</span>
          {token.state === "expiring" && (
            <span className="text-label font-bold">{m.tokens_state_expiring()}</span>
          )}
          {expired && (
            <span className="text-label text-muted-foreground">{m.tokens_state_expired()}</span>
          )}
        </>
      }
      end={{
        label: m.tokens_revoke(),
        named: m.tokens_revoke_named({ name: token.name }),
        disabled: !online,
        pending: revoking,
        onClick: onRevoke,
      }}
    >
      <p className="break-all font-mono text-label text-muted-foreground">{token.prefix}</p>
      <p className="text-label text-muted-foreground">
        {m.tokens_created({ date: formatShortWithYear(token.createdOn) })}
        {" · "}
        {m.tokens_expires({ date: formatShortWithYear(token.expiresOn) })}
      </p>
      <p className="text-label text-muted-foreground">
        {token.lastUsedOn === undefined
          ? m.tokens_never_used()
          : m.tokens_last_used({ date: formatShortWithYear(token.lastUsedOn) })}
      </p>
    </AccessRow>
  );
}
