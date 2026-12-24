import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

interface HeaderPair {
  key: string;
  value: string;
}

async function headersForEveryRoute(): Promise<Map<string, string>> {
  const groups = await nextConfig.headers?.();
  const pairs = (groups ?? []).flatMap(
    (group) => group.headers as HeaderPair[],
  );
  return new Map(pairs.map((pair) => [pair.key, pair.value]));
}

describe("security headers", () => {
  it("applies to every route, not only the back office", async () => {
    const groups = await nextConfig.headers?.();

    // The security group must cover every route. Other groups (such as the
    // long cache rule for static images and fonts) may sit beside it.
    expect(groups).toEqual(
      expect.arrayContaining([expect.objectContaining({ source: "/:path*" })]),
    );
    const security = groups?.find((g) => g.source === "/:path*");
    expect(security?.headers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: "X-Frame-Options" }),
      ]),
    );
  });

  it.each([
    ["X-Content-Type-Options", "nosniff"],
    ["X-Frame-Options", "DENY"],
    ["Content-Security-Policy", "frame-ancestors 'none'"],
    ["Referrer-Policy", "strict-origin-when-cross-origin"],
    ["X-Permitted-Cross-Domain-Policies", "none"],
    ["Cross-Origin-Opener-Policy", "same-origin-allow-popups"],
  ])("sends %s: %s", async (key, value) => {
    const headers = await headersForEveryRoute();

    expect(headers.get(key)).toBe(value);
  });

  it("forces HTTPS for two years on this host only", async () => {
    const headers = await headersForEveryRoute();
    const hsts = headers.get("Strict-Transport-Security") ?? "";

    expect(hsts).toMatch(/max-age=63072000/);
    expect(hsts).not.toMatch(/includeSubDomains/i);
  });

  it("turns off camera, location and payment, and allows the microphone only on this site", async () => {
    const headers = await headersForEveryRoute();

    expect(headers.get("Permissions-Policy")).toBe(
      "camera=(), microphone=(self), geolocation=(), payment=()",
    );
  });

  it("does not advertise the framework", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
