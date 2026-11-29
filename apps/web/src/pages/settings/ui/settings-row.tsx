import { Link } from "@tanstack/react-router";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { IconChevronRight } from "~/shared/ui/art/index.ts";
import { ListRow } from "~/shared/ui/index.ts";

/** A row of the settings: the name, and what is counted there when something is. A row that opens a screen has no mark at its end: it is a row. */
export function SettingsRow({
  to,
  label,
  detail,
  chevron = false,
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
    | "/settings/day-start"
    | "/settings/weather"
    | "/settings/weather/region";
  readonly label: string;
  readonly detail?: string;
  /** A `>` at the end: the row shows a value and opens the screen that changes it. */
  readonly chevron?: boolean;
}) {
  return (
    <li>
      <ListRow
        render={<Link to={to} {...openerProps(to)} role="link" />}
        nativeButton={false}
        title={label}
        trailing={
          detail === undefined && !chevron ? undefined : (
            <>
              {detail !== undefined && <span className="tabular">{detail}</span>}
              {chevron && <IconChevronRight size={20} className="shrink-0" />}
            </>
          )
        }
      />
    </li>
  );
}
