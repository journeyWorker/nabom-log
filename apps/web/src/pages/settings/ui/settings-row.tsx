import { Link } from "@tanstack/react-router";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { IconArrowRight } from "~/shared/ui/art/index.ts";
import { Item } from "~/shared/ui/index.ts";

/** A row of the settings: the name, what is counted there when something is, and the arrow at its end that says it opens a screen (an arrow, not a chevron: D44; the log out and the home screen rows, which open nothing, have none). */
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
    | "/settings/logins"
    | "/settings/licenses"
    | "/settings/day-start"
    | "/settings/weather"
    | "/settings/weather/region";
  readonly label: string;
  readonly detail?: string;
}) {
  return (
    <li>
      <Item
        render={<Link to={to} {...openerProps(to)} role="link" />}
        title={label}
        actions={
          <>
            {detail !== undefined && <span className="tabular">{detail}</span>}
            <IconArrowRight size={20} className="shrink-0" />
          </>
        }
      />
    </li>
  );
}
