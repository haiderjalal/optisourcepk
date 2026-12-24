import { afterEach, describe, expect, it, vi } from "vitest";

import { MAX_VOICE_NOTE_BASE64_LENGTH } from "@/lib/voice-note";
import { inquirySchema } from "@/lib/validations/inquiry";
import { notifyInquiry } from "@/services/inquiry.service";

const base = {
  contactName: "Ayesha Malik",
  businessName: "Vision Care Associates",
  email: "ayesha@example.pk",
  phone: "0300 1234567",
  city: "Islamabad",
  businessType: "practice",
  lines: [],
};

const voiceNote = { mimeType: "audio/webm", data: "AAAA" };

describe("inquiry voice note validation", () => {
  it("accepts an inquiry without a voice note", () => {
    expect(inquirySchema.safeParse(base).success).toBe(true);
  });

  it("accepts a supported recording", () => {
    expect(inquirySchema.safeParse({ ...base, voiceNote }).success).toBe(true);
  });

  it("rejects an unsupported audio type", () => {
    const result = inquirySchema.safeParse({
      ...base,
      voiceNote: { mimeType: "audio/wav", data: "AAAA" },
    });
    expect(result.success).toBe(false);
  });

  it("rejects data that is not base64", () => {
    const result = inquirySchema.safeParse({
      ...base,
      voiceNote: { mimeType: "audio/webm", data: "not base64!" },
    });
    expect(result.success).toBe(false);
  });

  it("rejects a recording over the size ceiling", () => {
    const result = inquirySchema.safeParse({
      ...base,
      voiceNote: {
        mimeType: "audio/webm",
        data: "A".repeat(MAX_VOICE_NOTE_BASE64_LENGTH + 4),
      },
    });
    expect(result.success).toBe(false);
  });
});

describe("notifyInquiry voice attachment", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("attaches the recording to the sales email", async () => {
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("INQUIRY_FROM_EMAIL", "Sales <sales@example.pk>");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const parsed = inquirySchema.parse({ ...base, voiceNote });
    await notifyInquiry(parsed, { reference: "OSP-202612-ABCDE", lines: [] });

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const sent = JSON.parse(String(init.body)) as {
      attachments: { filename: string; content: string }[];
    };
    expect(sent.attachments).toEqual([
      { filename: "voice-message-OSP-202612-ABCDE.webm", content: "AAAA" },
    ]);
  });

  it("sends no attachment when there is no recording", async () => {
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("INQUIRY_FROM_EMAIL", "Sales <sales@example.pk>");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await notifyInquiry(inquirySchema.parse(base), {
      reference: "OSP-202612-ABCDE",
      lines: [],
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(String(init.body)).attachments).toBeUndefined();
  });
});
