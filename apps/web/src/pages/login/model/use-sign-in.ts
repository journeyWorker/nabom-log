import { useCallback, useEffect, useRef, useState } from "react";
import { signInWithGoogle } from "~/shared/auth/index.ts";

/**
 * The one sign-in call. It stays pending after it goes through, because the page is about to leave for Google; it
 * clears when the call throws, or when the browser brings this page back from its history (the person came back
 * from Google without choosing an account).
 */
export const useSignIn = (
  redirect?: string,
): {
  readonly pending: boolean;
  readonly failed: boolean;
  readonly signIn: () => void;
} => {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  /* the press is held here and not only in `pending`: a second press can come before the screen has drawn the first */
  const going = useRef(false);

  useEffect(() => {
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      going.current = false;
      setPending(false);
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);

  const signIn = useCallback(() => {
    if (going.current) return;
    going.current = true;
    setPending(true);
    setFailed(false);
    // failure-policy: the sign-in call failing is shown as the failed state and the button stays usable
    signInWithGoogle(redirect).catch(() => {
      going.current = false;
      setFailed(true);
      setPending(false);
    });
  }, [redirect]);

  return { pending, failed, signIn };
};
