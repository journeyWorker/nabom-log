import { Fade } from "~/shared/ui/motion/index.ts";
import { useState } from "react";
import type { IssuedToken } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { Alert, Button, CopyButton } from "~/shared/ui/index.ts";

/**
 * The value of a token the person has just made, as Avara's copy field: the value on a quiet face, selectable, and the
 * copy button under it, and that it is seen once. A copy the button made, or one the person made from the selected
 * value, is told up (`onCopied`): leaving without either is asked about. A copy the browser refused says how to copy
 * by hand.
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
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="text-title font-bold">
        {m.tokens_issued_title()}
      </p>
      <div className="flex flex-col gap-1">
        <span className="text-label text-muted-foreground">{m.tokens_issued_value()}</span>
        <p
          onCopy={onCopied}
          className="select-all break-all rounded-control bg-tile px-4 py-3 font-mono text-body"
        >
          {issued.secret}
        </p>
      </div>
      <CopyButton
        size="primary"
        className="w-full"
        value={issued.secret}
        label={m.tokens_issued_copy()}
        copiedLabel={m.tokens_issued_copied()}
        onCopy={(ok) => {
          setFailed(!ok);
          if (ok) onCopied();
        }}
      />
      <Fade fit face={failed && "error"} className="-mb-4">
        <div className="pb-4">
          <Alert tone="warning" role="status" title={m.tokens_issued_copy_failed()} />
        </div>
      </Fade>
      <p className="text-center text-label text-muted-foreground">{m.tokens_issued_once()}</p>
      <Button size="touch" variant="ghost" className="w-full" onClick={onClose}>
        {m.tokens_issued_close()}
      </Button>
    </div>
  );
}
