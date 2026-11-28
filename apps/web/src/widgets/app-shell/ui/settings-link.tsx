import { Link } from "@tanstack/react-router";
import { m } from "~/shared/i18n/index.ts";
import { useWide } from "~/shared/lib/use-wide.ts";
import { IconSettings } from "~/shared/ui/art/index.ts";

/** The way to the settings: the gear in the head of the growth tab where the tabs stand under the screen, and at the foot of the side navigation where they stand beside it (the head does not draw it a second time). */
export function SettingsLink({ inRail = false }: { readonly inRail?: boolean }) {
  const wide = useWide();
  if (!inRail && wide) return null;
  return (
    <Link
      to="/settings"
      aria-label={m.settings_title()}
      className="inline-flex size-target shrink-0 items-center justify-center rounded-full text-foreground data-[status=active]:bg-accent"
    >
      <IconSettings size={24} />
    </Link>
  );
}
