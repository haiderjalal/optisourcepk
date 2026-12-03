const SECRET_KEY_PREFIX = "sb_secret_";

/**
 * True for a secret key: the new `sb_secret_…` form, or a legacy service_role JWT. Either
 * one bypasses row level security, so it must never sit in a NEXT_PUBLIC_ variable, which
 * ships in the browser bundle.
 */
export function isSecretKey(key: string): boolean {
  if (key.startsWith(SECRET_KEY_PREFIX)) return true;
  const payload = key.split(".")[1];
  if (!key.startsWith("eyJ") || !payload) return false;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")).role === "service_role";
  } catch {
    return false;
  }
}

export function supabaseEnv(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Vercel's Supabase integration may provide either name.
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      "Missing Supabase env vars. Copy .env.example to .env.local and fill NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not a valid URL.");
  }
  const local = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && local)) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must use https.");
  }

  if (isSecretKey(key)) {
    throw new Error(
      "The Supabase key in NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is a secret key. Use the publishable key: NEXT_PUBLIC_ values are sent to every browser.",
    );
  }
  return { url, key };
}
