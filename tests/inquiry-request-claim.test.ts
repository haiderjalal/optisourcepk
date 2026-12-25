import { beforeEach, describe, expect, it, vi } from "vitest";

const afterCallbacks = vi.hoisted(() => [] as Array<() => unknown>);
const claimMock = vi.hoisted(() => vi.fn());

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: (callback: () => unknown) => {
      afterCallbacks.push(callback);
    },
  };
});
vi.mock("@/services/inquiry-claim", () => ({ claimInquiryRequest: claimMock }));

const { POST } = await import("@/app/api/inquiries/route");

const REQUEST_ID = "9b1f1c2e-4a7d-4f0e-8c3b-2d5e6f7a8b9c";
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

function post(body: unknown): Request {
  return new Request("https://example.test/api/inquiries", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });
}

describe("inquiry request ids", () => {
  beforeEach(() => {
    afterCallbacks.length = 0;
    claimMock.mockReset();
  });

  it("emails a new request once and returns its reference", async () => {
    claimMock.mockImplementation(async (_id: string, reference: string) => ({
      state: "new",
      reference,
    }));

    const response = await POST(post({ ...validBody, requestId: REQUEST_ID }));
    const body = (await response.json()) as {
      success: boolean;
      data: { reference: string };
    };

    expect(response.status).toBe(200);
    expect(claimMock).toHaveBeenCalledWith(REQUEST_ID, body.data.reference);
    expect(afterCallbacks).toHaveLength(1);
  });

  it("answers a repeat with the original reference and does not email it again", async () => {
    claimMock.mockResolvedValue({
      state: "duplicate",
      reference: "OSP-202612-OLDER",
    });

    const response = await POST(post({ ...validBody, requestId: REQUEST_ID }));
    const body = (await response.json()) as {
      success: boolean;
      data: { reference: string };
    };

    expect(body.success).toBe(true);
    expect(body.data.reference).toBe("OSP-202612-OLDER");
    expect(afterCallbacks).toHaveLength(0);
  });

  it("refuses a malformed request id before anything is recorded", async () => {
    const response = await POST(post({ ...validBody, requestId: "not-an-id" }));

    expect(response.status).toBe(422);
    expect(claimMock).not.toHaveBeenCalled();
    expect(afterCallbacks).toHaveLength(0);
  });

  it("fails with a server error when the claim cannot be recorded, so the device retries", async () => {
    claimMock.mockRejectedValue(new Error("Inquiry claim failed: 08006"));

    const response = await POST(post({ ...validBody, requestId: REQUEST_ID }));

    expect(response.status).toBe(500);
    expect(afterCallbacks).toHaveLength(0);
  });

  it("does not check for repeats when no request id is sent", async () => {
    await POST(post(validBody));

    expect(claimMock).not.toHaveBeenCalled();
    expect(afterCallbacks).toHaveLength(1);
  });
});
