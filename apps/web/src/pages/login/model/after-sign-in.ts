import { safeRedirect } from "~/shared/auth/index.ts";

/** Where the page goes once the test sign-in has made its session: the address asked for before the login screen (an address of this app only, `safeRedirect`, as the Google sign-in), else the calendar. */
export const afterSignIn = (redirect: string | undefined): string => safeRedirect(redirect) ?? "/";
