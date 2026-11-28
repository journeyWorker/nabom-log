import { Link } from "@tanstack/react-router";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { ListRow } from "~/shared/ui/index.ts";

/** A row of the settings: the name, and what is counted there when something is. A row that opens a screen has no mark at its end: it is a row. */
export function SettingsRow({
  to,
  label,
  detail,
}: {
  readonly to:
    | "/routines"
    | "/moods"
    | "/feedback"
    | "/feedback-sent"
    | "/invites"
    | "/rejected"
    | "/settings/export"
    | "/settings/import"
    | "/settings/tokens"
    | "/settings/weather"
    | "/settings/weather/region";
  readonly label: string;
  readonly detail?: string;
}) {
  return (
    <li>
      <ListRow
        render={<Link to={to} {...openerProps(to)} role="link" />}
        nativeButton={false}
        title={label}
        trailing={detail === undefined ? undefined : <span className="tabular">{detail}</span>}
      />
    </li>
  );
}
