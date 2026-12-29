import { describe, expect, it, vi } from "vitest";

/** Delivery is replaced so the route tests never reach the email provider. */
const submitFirstOrder = vi.hoisted(() => vi.fn(async () => ({ delivered: true as const, reference: "OSP-FO-TEST" })));
vi.mock("@/services/first-order.service", () => ({ submitFirstOrder }));

const { POST } = await import("@/app/api/first-order/route");

const validBody = {
  name: "Ayesha Malik",
  address: "House 12, Street 4, F-7/2, Islamabad",
  whatsapp: "0300 1234567",
  prescription: "R: -1.25 -0.50 x 90 PD 62",
  company: "",
};

let clientCounter = 0;

/** A distinct client per call, so the shared rate limiter never interferes. */
function post(body: unknown): Request {
  clientCounter += 1;
  return new Request("http://localhost/api/first-order", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": `203.0.113.${clientCounter}`,
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/first-order", () => {
  it("accepts a valid request and reports it as received", async () => {
    submitFirstOrder.mockClear();
    const response = await POST(post(validBody));
    const json = (await response.json()) as { success: boolean; data?: { reference: string } };

    expect(response.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data?.reference).toBe("OSP-FO-TEST");
    expect(submitFirstOrder).toHaveBeenCalledTimes(1);
  });

  it("answers 422 with field errors for an invalid request, without sending", async () => {
    submitFirstOrder.mockClear();
    const response = await POST(post({ ...validBody, whatsapp: "123" }));
    const json = (await response.json()) as { success: boolean; errors?: Record<string, string[]> };

    expect(response.status).toBe(422);
    expect(json.success).toBe(false);
    expect(json.errors?.whatsapp).toBeDefined();
    expect(submitFirstOrder).not.toHaveBeenCalled();
  });

  it("answers a bot that filled the hidden field as if it worked, and sends nothing", async () => {
    submitFirstOrder.mockClear();
    const response = await POST(post({ ...validBody, company: "Spam Ltd" }));
    const json = (await response.json()) as { success: boolean };

    expect(response.status).toBe(200);
    expect(json.success).toBe(true);
    expect(submitFirstOrder).not.toHaveBeenCalled();
  });
});
