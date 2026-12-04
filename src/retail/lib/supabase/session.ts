import type { CookieOptions } from "@supabase/ssr";

/**
 * Session cookies are unreadable to page scripts (httpOnly), sent only over HTTPS in
 * production (secure), and not attached to cross-site requests (sameSite). The app never
 * uses the Supabase client in the browser, so nothing needs to read them from script.
 */
export const SESSION_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};
