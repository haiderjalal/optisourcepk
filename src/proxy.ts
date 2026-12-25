import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { SESSION_COOKIE_OPTIONS } from "@/lib/supabase/cookies";

/**
 * Gate for the back-office (`/shop`) and the retail shop (`/retail`).
 *
 * In Next 16 this file is `proxy.ts`, not `middleware.ts` — the middleware
 * convention is deprecated and renamed. It runs on the Node.js runtime, and
 * the `runtime` config option is not available here (setting it throws).
 *
 * Two jobs, and only these two:
 *
 *  1. Refresh the Supabase session and write the rotated cookies onto the
 *     response. Server Components cannot set cookies, so if this did not
 *     happen here the access token would expire and log the user out
 *     mid-session.
 *  2. Redirect an unauthenticated visitor to the login page, so they get a
 *     login form instead of an empty dashboard.
 *
 * It is NOT the security boundary. Server Functions are POST requests to the
 * route that uses them, so a matcher change or a moved action can silently
 * remove coverage. Every shop action and query re-checks the session through
 * `requireUser()` in the data access layer.
 */

const LOGIN_PATH = "/shop/login";
// Public retail paths. The offline viewer and manifest must load without a
// session; /retail/snapshot authenticates itself and answers 401 as JSON.
const RETAIL_PUBLIC_PREFIXES = ["/retail/i/", "/retail/offline/"];
const RETAIL_PUBLIC_PATHS = new Set([
  "/retail/offline",
  "/retail/manifest.webmanifest",
  "/retail/snapshot",
  "/retail/sync",
]);

function isPublicRetailPath(pathname: string): boolean {
  return (
    RETAIL_PUBLIC_PATHS.has(pathname) ||
    RETAIL_PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  // Without configuration there is no session to check. Fail closed: send
  // everything to the login page, which reports the misconfiguration, rather
  // than leaving the back-office reachable. Public assets stay open.
  if (!url || !key) {
    const { pathname } = request.nextUrl;
    if (pathname === LOGIN_PATH || isPublicRetailPath(pathname))
      return response;
    return NextResponse.redirect(new URL(LOGIN_PATH, request.url));
  }

  const supabase = createServerClient(url, key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // getClaims() verifies the token's signature with the project's signing key
  // (no auth-server round trip) and refreshes an expiring session, whose new
  // cookies setAll() writes onto the response. getSession() would not verify.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub ?? null;

  const { pathname } = request.nextUrl;

  // /retail/i/* is the public WhatsApp invoice link: it must open without a sign-in.
  const isPublic = isPublicRetailPath(pathname);

  if (!user && pathname !== LOGIN_PATH && !isPublic) {
    const target = new URL(LOGIN_PATH, request.url);
    // Come back to where they were headed once they are in.
    if (pathname !== "/shop") target.searchParams.set("next", pathname);
    return NextResponse.redirect(target);
  }

  if (user && pathname === LOGIN_PATH) {
    return NextResponse.redirect(new URL("/shop", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/shop", "/shop/:path*", "/retail", "/retail/:path*"],
};
