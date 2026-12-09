import { ImageFade } from "~/shared/ui/motion/index.ts";
import { lazy, Suspense } from "react";
import { useLogoutWaiting } from "~/shared/auth/index.ts";
import { characters } from "~/shared/brand/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { GoogleMark } from "~/shared/ui/art/index.ts";
import { Alert, Button, Card } from "~/shared/ui/index.ts";
import { useSignIn } from "../model/use-sign-in.ts";

/**
 * The test sign-in of the dev build. `import.meta.env.VITE_QA_LOGIN` is replaced by the build: without it the line is
 * `undefined` and the import below is dropped, so the production bundle has no trace of the feature.
 */
const QaLogin =
  import.meta.env.VITE_QA_LOGIN === "1"
    ? lazy(() => import("./qa-login.tsx").then((m) => ({ default: m.QaLogin })))
    : undefined;

type Reason = "signed-out" | "denied" | "revoked";

const MESSAGE = {
  denied: { title: m.auth_denied_title, detail: m.auth_denied_detail },
  revoked: { title: m.auth_revoked_title, detail: m.auth_revoked_detail },
  failed: { title: m.auth_failed_title, detail: m.auth_failed_detail },
} as const;

/**
 * Where a signed-out person lands: one card in the middle with the sticker, the product's name and the Google button. A refused or withdrawn invite says
 * why in the place the sign-in failure would; the button then offers another account instead.
 */
export function LoginPage({
  reason,
  redirect,
}: {
  readonly reason: Reason;
  /** The address the person asked for before they were sent here; they go to it after signing in. */
  readonly redirect?: string | undefined;
}) {
  const { pending, failed, signIn } = useSignIn(redirect);
  const logoutWaiting = useLogoutWaiting();
  const message = failed ? MESSAGE.failed : reason === "signed-out" ? undefined : MESSAGE[reason];
  return (
    <main
      data-reason={reason}
      className={cx(
        "relative mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-margin py-10",
        QaLogin !== undefined && "pb-72",
      )}
    >
      {/* a sign-out the server has not heard yet (made with no connection): a line at the top of the screen on a place of its own, taking no height of the centered column, so nothing moves when it comes or goes (the login screen has no head and so no status slot) */}
      {logoutWaiting && (
        <div className="absolute inset-x-0 top-0">
          <Alert role="status" tone="info" title={m.sync_logout_waiting()}>
            {m.sync_logout_waiting_detail()}
          </Alert>
        </div>
      )}
      {/* Avara's login-form (minimal), the Google button alone: the two people come in with Google only (no address, no password) */}
      <Card className="w-full items-center gap-6 px-6 py-8">
        {/* the file's own size: the picture's place is held before it is loaded, so the title does not move when it comes */}
        <ImageFade
          src={characters.ttottungi.sit}
          width={250}
          height={256}
          alt=""
          className="h-40 w-auto"
        />
        <h1 className="font-sans text-display font-bold text-foreground">{m.common_app_name()}</h1>
        {message !== undefined && (
          <Alert tone="error" title={message.title()} className="w-full">
            {message.detail()}
          </Alert>
        )}
        <Button size="primary" className="w-full" pending={pending} onClick={signIn}>
          <GoogleMark />
          {(reason === "signed-out" ? m.auth_google : m.auth_denied_action)()}
        </Button>
      </Card>
      {/* the dev build's test accounts hang from the foot of the screen on a room kept for them (`pb-72`) and take no height of the centered column, so the title, the picture and the button keep their place while they load */}
      {QaLogin !== undefined && (
        <div className="absolute inset-x-margin bottom-0 pb-10">
          <Suspense fallback={null}>
            <QaLogin redirect={redirect} />
          </Suspense>
        </div>
      )}
    </main>
  );
}
