import type { ComponentProps } from "react";
import { cn } from "../lib/classes/index.ts";
import { NativeSelect as BaseNativeSelect } from "./native-select.tsx";

export { NativeSelectOption } from "./native-select.tsx";

/**
 * The device's own picker with the surface of the other fields: `card` paper and `rounded-md` with the 1px `input`
 * edge, not the pill tinted with the edge colour that shadcn's `NativeSelect` comes with (the same as `TextField`).
 * The `select` sits inside shadcn's wrapper, which takes `className`, so the surface is reached through it. The
 * colour is `!` because shadcn tints a select in dark and on hover with rules that out-rank a plain class.
 */
export function NativeSelect({ className, ...props }: ComponentProps<typeof BaseNativeSelect>) {
  return (
    <BaseNativeSelect
      {...props}
      className={cn("[&_select]:rounded-md [&_select]:bg-card!", className)}
    />
  );
}
