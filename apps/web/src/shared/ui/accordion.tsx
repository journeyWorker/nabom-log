import { cn } from "../lib/classes/index.ts";
import { Accordion as AccordionPrimitive } from "radix-ui";
import { useCallback, useRef, type ComponentProps } from "react";
import { IconChevronUp } from "./art/index.ts";

/**
 * Avara's `ui-accordion` on Radix `Accordion`, in the product's tokens: a group that folds. The head is one 48px line
 * that takes a press (its words, and a chevron at the end that turns), and what it holds opens under it in 200ms with
 * what is below giving room, and closes the same way (D40: the person opened it). Radix gives the keys (Enter, Space,
 * the arrows between heads) and `aria-expanded`. With reduced motion it opens at once.
 */
function Accordion(props: ComponentProps<typeof AccordionPrimitive.Root>) {
  return <AccordionPrimitive.Root data-slot="accordion" {...props} />;
}

function AccordionItem({ className, ...props }: ComponentProps<typeof AccordionPrimitive.Item>) {
  return (
    <AccordionPrimitive.Item data-slot="accordion-item" className={cn(className)} {...props} />
  );
}

function AccordionTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof AccordionPrimitive.Trigger>) {
  return (
    <AccordionPrimitive.Header className="flex">
      <AccordionPrimitive.Trigger
        data-slot="accordion-trigger"
        className={cn(
          "group/accordion flex min-h-row flex-1 items-center justify-between gap-3 rounded-chip text-left text-label font-bold text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
          className,
        )}
        {...props}
      >
        {children}
        <IconChevronUp
          size={16}
          aria-hidden
          className="shrink-0 rotate-180 transition-transform duration-base ease-enter group-data-[state=open]/accordion:rotate-0 motion-reduce:transition-none"
        />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
}

/**
 * What the group holds. Radix measures its height for the opening with `getBoundingClientRect`, which a transformed
 * ancestor (a sheet on its way) scales; the layout height of the inner box is given instead (Avara's fix).
 */
function AccordionContent({
  className,
  children,
  ...props
}: ComponentProps<typeof AccordionPrimitive.Content>) {
  const observer = useRef<ResizeObserver | null>(null);
  const measure = useCallback((inner: HTMLDivElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    const panel = inner?.parentElement;
    if (inner === null || panel === null || panel === undefined) return;
    const sync = (): void =>
      panel.style.setProperty("--radix-accordion-content-height", `${inner.offsetHeight}px`);
    sync();
    if (typeof ResizeObserver === "undefined") return;
    observer.current = new ResizeObserver(sync);
    observer.current.observe(inner);
  }, []);
  return (
    <AccordionPrimitive.Content
      data-slot="accordion-content"
      className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down motion-reduce:animate-none"
      {...props}
    >
      <div ref={measure} className={cn(className)}>
        {children}
      </div>
    </AccordionPrimitive.Content>
  );
}

export { Accordion, AccordionContent, AccordionItem, AccordionTrigger };
