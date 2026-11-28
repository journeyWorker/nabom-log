import { m } from "~/shared/i18n/index.ts";
import { Button } from "~/shared/ui/index.ts";

/**
 * A button that begins something that needs the connection. With none it is off and says why beside it, in words (a
 * disabled control is not left to be guessed at); a try that did not go through says so under it and the button is
 * pressed again. `help` is the line under it that says what it gives, and `done` the line that says it was given (a
 * file that is saved leaves nothing on the screen to show it).
 */
export function StartButton({
  label,
  onClick,
  pending = false,
  online,
  error,
  variant = "default",
  explain = true,
  help,
  done,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly pending?: boolean;
  readonly online: boolean;
  readonly error?: string | undefined;
  readonly variant?: "default" | "secondary" | "ghost" | "outline";
  /** Says why it is off. A group of buttons says it once under the group (`OfflineLine`) and sets this off. */
  readonly explain?: boolean;
  /** What the button gives, in one line under it. */
  readonly help?: string;
  /** What came of the press, under the help. */
  readonly done?: string | undefined;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Button
        size={variant === "default" ? "primary" : "touch"}
        variant={variant}
        className="w-full"
        disabled={!online}
        pending={pending}
        onClick={onClick}
      >
        {label}
      </Button>
      {help !== undefined && <p className="text-center text-label text-muted-foreground">{help}</p>}
      {done !== undefined && (
        <p role="status" className="text-center text-label text-muted-foreground">
          {done}
        </p>
      )}
      {!online && explain && <OfflineLine />}
      {error !== undefined && (
        <p role="alert" className="text-center text-label text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Why nothing here can begin: there is no connection. */
export function OfflineLine() {
  return (
    <p role="status" className="text-center text-label text-muted-foreground">
      {m.backup_offline()}
    </p>
  );
}
