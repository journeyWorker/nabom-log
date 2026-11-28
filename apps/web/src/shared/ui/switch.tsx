import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { cn } from "cn";

/**
 * An on and off switch: 48px by 28px, off until it is turned on (`primary` when on), and the press area is 44px tall around
 * it. Name it with a `label` element whose `htmlFor` is its `id`.
 */
export function Switch({
  className,
  ...props
}: Omit<SwitchPrimitive.Root.Props, "className"> & { readonly className?: string }) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "relative flex h-7 w-12 shrink-0 items-center rounded-full bg-input p-0.5 outline-none transition-colors after:absolute after:-inset-2 focus-visible:ring-[3px] focus-visible:ring-ring/50 data-checked:bg-primary motion-reduce:transition-none",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="size-6 rounded-full bg-background shadow-raised transition-transform duration-150 data-checked:translate-x-5 motion-reduce:transition-none" />
    </SwitchPrimitive.Root>
  );
}
