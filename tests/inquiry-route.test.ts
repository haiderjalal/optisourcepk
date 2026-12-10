import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** `after` is captured rather than run, so each test decides when delivery happens. */
const afterCallbacks = vi.hoisted(() => [] as Array<() => unknown>);

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: (callback: () => unknown) => {
      afterCallbacks.push(callback);
    },
  };
});

const { POST } = await import("@/app/api/inquiries/route");

const validBody = {
  contactName: "Ayesha Malik",
  businessName: "Vision Care Associates",
  email: "ayesha@example.pk",
  phone: "0300 1234567",
  city: "Islamabad",
  businessType: "practice",
  notes: "Need progressive 1.60 in volume.",
  lines: [{ productId: "lns-160-prog", quantity: 40 }],
  company: "",
};

/** A distinct client per call, so the shared rate limiter never interferes. */
function inquiryRequest(body: unknown, client = crypto.randomUUID()): Request {
  return new Request("https://example.test/api/inquiries", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": client,
    },
    body: JSON.stringify(body),
  });
}

async function runAfterCallbacks(): Promise<void> {
  for (const callback of afterCallbacks.splice(0)) await callback();
}

describe("POST /api/inquiries", () => {
  beforeEach(() => {
    afterCallbacks.length = 0;
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("INQUIRY_FROM_EMAIL", "Trade <trade@example.test>");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("responds with the reference before any email is sent", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(inquiryRequest(validBody));
    const json = (await response.json()) as {
      success: boolean;
      data: { reference: string };
    };

    expect(response.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.reference).toMatch(/^OSP-\d{6}-[A-Z0-9]{5}$/);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(afterCallbacks).toHaveLength(1);
  });

  it("sends the inquiry to the sales inbox from the scheduled callback", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await POST(inquiryRequest(validBody));
    await runAfterCallbacks();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const sent = JSON.parse(String(init.body)) as {
      reply_to: string;
      subject: string;
    };

    expect(url).toBe("https://api.resend.com/emails");
    expect(sent.reply_to).toBe("ayesha@example.pk");
    expect(sent.subject).toContain("Vision Care Associates");
  });

  it("survives a failed delivery without throwing out of the callback", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );

    const response = await POST(inquiryRequest(validBody));
    expect(response.status).toBe(200);

    await expect(runAfterCallbacks()).resolves.toBeUndefined();
  });

  it("schedules nothing for a honeypot submission", async () => {
    const response = await POST(
      inquiryRequest({ ...validBody, company: "Spam Bot Ltd" }),
    );

    expect(response.status).toBe(200);
    expect(afterCallbacks).toHaveLength(0);
  });

  it("rejects an invalid inquiry without scheduling delivery", async () => {
    const response = await POST(
      inquiryRequest({ ...validBody, email: "not-an-email" }),
    );

    expect(response.status).toBe(422);
    expect(afterCallbacks).toHaveLength(0);
  });
});
