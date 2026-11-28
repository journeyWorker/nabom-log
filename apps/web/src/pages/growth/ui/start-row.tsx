import { m } from "~/shared/i18n/index.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { Pressable } from "~/shared/ui/index.ts";

/** The green plus on the paper that begins a day, the same line as the calendar tab's `오늘 일정 추가` (a line of the paper, not a filled pill). */
export function StartRow({ onClick }: { readonly onClick: () => void }) {
  return (
    <Pressable
      onClick={onClick}
      className="group flex h-row items-center gap-3 self-start rounded-full pr-4 text-body text-primary-text"
    >
      <span className="flex size-target items-center justify-center">
        <span className="flex size-mark items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform duration-75 ease-out group-active:scale-92 group-hover:brightness-95 motion-reduce:transition-none">
          <IconPlus size={20} />
        </span>
      </span>
      {m.calendar_add_today()}
    </Pressable>
  );
}
