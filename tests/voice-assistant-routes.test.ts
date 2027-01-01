import { beforeEach, describe, expect, it, vi } from "vitest";

const submitVoiceRequest = vi.hoisted(() =>
  vi.fn(async () => ({ delivered: true, reference: "OSP-FO-TEST1234" })),
);
const createVoiceSession = vi.hoisted(() =>
  vi.fn(
    async (): Promise<{
      serverUrl: string;
      token: string;
      roomName: string;
    } | null> => ({
      serverUrl: "wss://example.livekit.cloud",
      token: "test-token",
      roomName: "voice-test",
    }),
  ),
);

vi.mock("@/services/voice-submission.service", () => ({ submitVoiceRequest }));
vi.mock("@/services/voice-assistant.service", () => ({ createVoiceSession }));

const { POST: submit } =
  await import("@/app/api/voice-assistant/submissions/route");
const { POST: token } = await import("@/app/api/voice-assistant/token/route");

const SECRET = "test-voice-secret-0123456789abcdef";

const validSubmission = {
  kind: "first-order",
  fields: {
    name: "Ayesha Malik",
    address: "House 12, Street 4, F-7/2, Islamabad",
    whatsapp: "0300 1234567",
    prescription: "R: -1.25 -0.50 x 90  PD 62",
  },
};

let clientCounter = 0;

function submissionRequest(body: unknown, authorization?: string): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (authorization) headers.authorization = authorization;
  return new Request("https://example.test/api/voice-assistant/submissions", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function tokenRequest(body: unknown): Request {
  clientCounter += 1;
  return new Request("https://example.test/api/voice-assistant/token", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": `198.51.100.${clientCounter}`,
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/voice-assistant/submissions", () => {
  beforeEach(() => {
    submitVoiceRequest.mockClear();
    vi.stubEnv("VOICE_ASSISTANT_SECRET", SECRET);
  });

  it("refuses a request with no secret, and sends nothing", async () => {
    const response = await submit(submissionRequest(validSubmission));

    expect(response.status).toBe(401);
    expect(submitVoiceRequest).not.toHaveBeenCalled();
  });

  it("refuses a wrong secret", async () => {
    const response = await submit(
      submissionRequest(validSubmission, "Bearer not-the-secret"),
    );

    expect(response.status).toBe(401);
    expect(submitVoiceRequest).not.toHaveBeenCalled();
  });

  it("refuses everything when no secret is configured", async () => {
    vi.stubEnv("VOICE_ASSISTANT_SECRET", "");
    const response = await submit(
      submissionRequest(validSubmission, "Bearer "),
    );

    expect(response.status).toBe(401);
    expect(submitVoiceRequest).not.toHaveBeenCalled();
  });

  it("sends a valid request with the right secret and returns the reference", async () => {
    const response = await submit(
      submissionRequest(validSubmission, `Bearer ${SECRET}`),
    );
    const json = (await response.json()) as {
      success: boolean;
      data?: { reference: string };
    };

    expect(response.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data?.reference).toBe("OSP-FO-TEST1234");
    expect(submitVoiceRequest).toHaveBeenCalledTimes(1);
  });

  it("names the fields to ask for again when the request is incomplete", async () => {
    const response = await submit(
      submissionRequest(
        {
          kind: "first-order",
          fields: { ...validSubmission.fields, whatsapp: "12" },
        },
        `Bearer ${SECRET}`,
      ),
    );
    const json = (await response.json()) as {
      success: boolean;
      message: string;
    };

    expect(response.status).toBe(422);
    expect(json.success).toBe(false);
    expect(json.message).toContain("whatsapp");
    expect(submitVoiceRequest).not.toHaveBeenCalled();
  });

  it("does not claim success when the email was not delivered", async () => {
    submitVoiceRequest.mockResolvedValueOnce({
      delivered: false,
      reference: "OSP-FO-TEST1234",
    });
    const response = await submit(
      submissionRequest(validSubmission, `Bearer ${SECRET}`),
    );
    const json = (await response.json()) as { success: boolean };

    expect(response.status).toBe(503);
    expect(json.success).toBe(false);
  });
});

describe("POST /api/voice-assistant/token", () => {
  beforeEach(() => {
    createVoiceSession.mockClear();
    createVoiceSession.mockResolvedValue({
      serverUrl: "wss://example.livekit.cloud",
      token: "test-token",
      roomName: "voice-test",
    });
  });

  it("starts a session for a supported form", async () => {
    const response = await token(tokenRequest({ form: "first-order" }));
    const json = (await response.json()) as {
      success: boolean;
      data?: { token: string };
    };

    expect(response.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data?.token).toBe("test-token");
    expect(createVoiceSession).toHaveBeenCalledWith("first-order");
  });

  it("refuses an unknown form without starting a session", async () => {
    const response = await token(tokenRequest({ form: "anything" }));

    expect(response.status).toBe(422);
    expect(createVoiceSession).not.toHaveBeenCalled();
  });

  it("falls back to the form when LiveKit is not configured", async () => {
    createVoiceSession.mockResolvedValueOnce(null);
    const response = await token(tokenRequest({ form: "trade-inquiry" }));
    const json = (await response.json()) as {
      success: boolean;
      message: string;
    };

    expect(response.status).toBe(503);
    expect(json.success).toBe(false);
    expect(json.message).toContain("form");
  });
});
