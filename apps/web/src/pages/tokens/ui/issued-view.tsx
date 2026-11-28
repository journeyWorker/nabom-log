import { useState } from "react";
import type { IssuedToken } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { Button } from "~/shared/ui/index.ts";

/**
 * The value of a token the person has just made: selectable, copied by a button, and said to be seen once. A copy the
 * button made, or one the person made from the selected value, is told up (`onCopied`): leaving without either is
 * asked about.
 */
export function IssuedView({
  issued,
  onCopied,
  onClose,
}: {
  readonly issued: IssuedToken;
  readonly onCopied: () => void;
  readonly onClose: () => void;
}) {
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const press = (): void => {
    void navigator.clipboard.writeText(issued.secret).then(
      () => {
        setCopy("copied");
        onCopied();
      },
      () => setCopy("failed"),
    );
  };
  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="text-title font-bold">
        {m.tokens_issued_title()}
      </p>
      <div className="flex flex-col gap-1">
        <span className="text-label text-muted-foreground">{m.tokens_issued_value()}</span>
        <p
          onCopy={onCopied}
          className="select-all break-all rounded-control border border-input bg-card px-4 py-3 font-mono text-body"
        >
          {issued.secret}
        </p>
      </div>
      <Button size="primary" className="w-full" onClick={press}>
        {m.tokens_issued_copy()}
      </Button>
      {copy !== "idle" && (
        <p role="status" className="text-center text-label text-muted-foreground">
          {copy === "copied" ? m.tokens_issued_copied() : m.tokens_issued_copy_failed()}
        </p>
      )}
      <p className="text-center text-label text-muted-foreground">{m.tokens_issued_once()}</p>
      <Button size="touch" variant="ghost" className="w-full" onClick={onClose}>
        {m.tokens_issued_close()}
      </Button>
    </div>
  );
}
