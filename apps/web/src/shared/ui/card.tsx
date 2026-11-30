import { cn } from "../lib/classes/index.ts";
import type { ComponentProps } from "react";

/**
 * Avara's `card` in the product's tokens: one surface that stands on its own, the `card` face lifted by `shadow-raised`
 * at a `group` corner (`flat`: the `tile` face with no shadow, a card inside another). Its parts are a head (a title and
 * a line under it), the content and a foot for its buttons. Avara's reveal on scroll is not taken: a card is there when
 * the screen is (D40).
 */
function Card({
  className,
  variant = "default",
  ...props
}: ComponentProps<"div"> & { readonly variant?: "default" | "flat" }) {
  return (
    <div
      data-slot="card"
      className={cn(
        "flex flex-col rounded-group text-card-foreground",
        variant === "flat" ? "bg-tile" : "bg-card shadow-raised",
        className,
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div data-slot="card-header" className={cn("flex flex-col gap-1 p-5", className)} {...props} />
  );
}

function CardTitle({ className, ...props }: ComponentProps<"h3">) {
  return (
    <h3
      data-slot="card-title"
      className={cn("text-title font-bold text-foreground", className)}
      {...props}
    />
  );
}

function CardDescription({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      data-slot="card-description"
      className={cn("text-label text-muted-foreground", className)}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("px-5 pb-5", className)} {...props} />;
}

function CardFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("mt-auto flex items-center gap-2 px-5 pb-5", className)}
      {...props}
    />
  );
}

export { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
