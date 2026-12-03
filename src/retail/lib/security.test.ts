import { test } from "node:test";
import assert from "node:assert/strict";

import { isBrandingLogoUrl } from "./security/logo.ts";
import { buildCsp } from "./security/csp.ts";
import { clientIp, hashForKey, safeHost } from "./security/request.ts";
import { imageTypeFromHeader, MAX_LOGO_BYTES } from "./security/upload.ts";
import { isSecretKey, supabaseEnv } from "./supabase/env.ts";
import { loginSchema, signupSchema } from "./validations/shop.schema.ts";
import { toSearchTerm } from "./format.ts";

const PROJECT = "https://abcdefghij.supabase.co";

function jwt(claims: Record<string, unknown>): string {
  const part = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${part({ alg: "HS256", typ: "JWT" })}.${part(claims)}.signature`;
}

test("content security policy: nonce-only scripts, no framing, HTTPS upgrade in production", () => {
  const prod = buildCsp("abc123", false);
  assert.match(prod, /script-src 'self' 'nonce-abc123' 'strict-dynamic'/);
  assert.doesNotMatch(prod, /script-src[^;]*'unsafe-(inline|eval)'/, "scripts never run inline or via eval in production");
  assert.match(prod, /frame-ancestors 'none'/);
  assert.match(prod, /object-src 'none'/);
  assert.match(prod, /base-uri 'self'/);
  assert.match(prod, /form-action 'self'/);
  assert.match(prod, /upgrade-insecure-requests/);
  assert.doesNotMatch(buildCsp("abc123", true), /upgrade-insecure-requests/, "dev runs on plain http");
  assert.match(buildCsp("abc123", true), /'unsafe-eval'/, "dev tooling needs eval; production does not");
});

test("client address: trusts the platform header and the rightmost forwarded hop, never the client's own", () => {
  assert.equal(clientIp(new Headers({ "x-real-ip": " 203.0.113.9 " })), "203.0.113.9");
  assert.equal(clientIp(new Headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" })), "203.0.113.9");
  assert.equal(clientIp(new Headers()), "unknown");
});

test("rate-limit keys hold a digest, not the raw address or email", () => {
  const key = hashForKey("Owner@Shop.test");
  assert.equal(key, hashForKey("  owner@shop.TEST "), "case and spacing do not create a new bucket");
  assert.equal(key.length, 32);
  assert.doesNotMatch(key, /owner|shop|@/i);
});

test("host used in invoice links must be a plain host, optionally with a port", () => {
  assert.equal(safeHost("shop.example.com"), "shop.example.com");
  assert.equal(safeHost("localhost:3000"), "localhost:3000");
  for (const bad of ["evil.com/path", "a b", "user@evil.com", "x.com\r\nX-Injected: 1", "", null, undefined]) {
    assert.equal(safeHost(bad as string | null | undefined), null, `rejects ${JSON.stringify(bad)}`);
  }
});

test("logo fetch: only this project's branding bucket over HTTPS", () => {
  const ok = `${PROJECT}/storage/v1/object/public/branding/logo-1.png`;
  assert.equal(isBrandingLogoUrl(ok, PROJECT), true);
  const refused = [
    "http://abcdefghij.supabase.co/storage/v1/object/public/branding/logo-1.png",
    "https://other.supabase.co/storage/v1/object/public/branding/logo-1.png",
    "https://abcdefghij.supabase.co.evil.example/storage/v1/object/public/branding/logo-1.png",
    "https://abcdefghij.supabase.co/storage/v1/object/public/private-docs/secret.png",
    "https://abcdefghij.supabase.co/storage/v1/object/public/branding/logo-1.png?x=1",
    "https://user:pw@abcdefghij.supabase.co/storage/v1/object/public/branding/logo-1.png",
    "https://abcdefghij.supabase.co:8443/storage/v1/object/public/branding/logo-1.png",
    "http://169.254.169.254/latest/meta-data",
    "not a url",
  ];
  for (const url of refused) assert.equal(isBrandingLogoUrl(url, PROJECT), false, url);
});

test("uploads are classed by their first bytes, not their name or declared type", () => {
  assert.equal(imageTypeFromHeader(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), "png");
  assert.equal(imageTypeFromHeader(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "jpeg");
  assert.equal(imageTypeFromHeader(new TextEncoder().encode("<svg onload=alert(1)>")), null, "SVG can carry script");
  assert.equal(imageTypeFromHeader(new TextEncoder().encode("GIF89a")), null);
  assert.equal(imageTypeFromHeader(new TextEncoder().encode("<html>")), null);
  assert.equal(imageTypeFromHeader(new Uint8Array([])), null);
  assert.equal(MAX_LOGO_BYTES, 1024 * 1024);
});

test("secret keys are recognised by their prefix or their service_role claim", () => {
  assert.equal(isSecretKey("sb_secret_abc123"), true);
  assert.equal(isSecretKey("sb_publishable_abc123"), false);
  assert.equal(isSecretKey(jwt({ role: "service_role" })), true);
  assert.equal(isSecretKey(jwt({ role: "anon" })), false);
  assert.equal(isSecretKey("eyJnot-a-real-token"), false);
  assert.equal(isSecretKey("random-value"), false);
});

test("the app refuses to start with a secret key in the public variable or a non-HTTPS URL", () => {
  const saved = { url: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY };
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = PROJECT;
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_ok";
    assert.deepEqual(supabaseEnv(), { url: PROJECT, key: "sb_publishable_ok" });

    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_secret_leaked";
    assert.throws(() => supabaseEnv(), /secret key/);

    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_ok";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://abcdefghij.supabase.co";
    assert.throws(() => supabaseEnv(), /must use https/);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
    assert.equal(supabaseEnv().url, "http://localhost:54321", "local development may use plain http");

    process.env.NEXT_PUBLIC_SUPABASE_URL = "not a url";
    assert.throws(() => supabaseEnv(), /not a valid URL/);
  } finally {
    for (const [name, value] of [["NEXT_PUBLIC_SUPABASE_URL", saved.url], ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", saved.key]] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("passwords: new accounts need 12+ characters, sign-in keeps accepting 8+", () => {
  assert.equal(signupSchema.safeParse({ email: "a@b.co", password: "x".repeat(11) }).success, false);
  assert.equal(signupSchema.safeParse({ email: "a@b.co", password: "x".repeat(12) }).success, true);
  assert.equal(signupSchema.safeParse({ email: "a@b.co", password: "x".repeat(73) }).success, false, "bcrypt truncates past 72");
  assert.equal(loginSchema.safeParse({ email: "a@b.co", password: "x".repeat(8) }).success, true);
});

test("search terms lose every character that carries meaning in a PostgREST filter", () => {
  assert.equal(toSearchTerm('a,b(c)"*%_\\\'x'), "abc'x");
  assert.equal(toSearchTerm("x".repeat(200)).length, 60);
});
