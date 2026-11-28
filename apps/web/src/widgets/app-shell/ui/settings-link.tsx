import { Link } from "@tanstack/react-router";
import { m } from "~/shared/i18n/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { useWindowClass } from "~/shared/lib/window/index.ts";
import { IconSettings } from "~/shared/ui/art/index.ts";

/** The way to the settings: the gear in the head of the growth tab where the tabs stand under the screen, and at the foot of the side navigation where they stand beside it (the head does not draw it a second time). */
export function SettingsLink({ inRail = false }: { readonly inRail?: boolean }) {
  const { nav } = useWindowClass();
  if (!inRail && nav === "rail") return null;
  return (
    <Link
      to="/settings"
      aria-label={m.settings_title()}
      {...openerProps("settings")}
      className="inline-flex size-target shrink-0 items-center justify-center rounded-full text-foreground data-[status=active]:bg-accent"
    >
      <IconSettings size={24} />
    </Link>
  );
}
