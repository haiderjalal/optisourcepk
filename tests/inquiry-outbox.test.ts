import { beforeEach, describe, expect, it, vi } from "vitest";

type Entry = {
  requestId: string;
  createdAt: string;
  body: { form: { businessName: string }; lines: never[] };
  status: "waiting" | "rejected";
  message?: string;
  attempts: number;
};

let store: Map<string, Entry>;
let fetchMock: ReturnType<typeof vi.fn>;

function answer(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function entry(requestId: string, createdAt: string): Entry {
  return {
    requestId,
    createdAt,
    body: { form: { businessName: `Clinic ${requestId}` }, lines: [] },
    status: "waiting",
    attempts: 0,
  };
}

describe("inquiry outbox", () => {
  beforeEach(async () => {
    store = new Map();
    vi.resetModules();
    vi.doMock("@/features/inquiry/offline/inquiryStore", () => ({
      readQueuedInquiries: async () =>
        [...store.values()].sort((a, b) =>
          a.createdAt < b.createdAt ? -1 : 1,
        ),
      writeQueuedInquiry: async (e: Entry) => {
        store.set(e.requestId, e);
      },
      deleteQueuedInquiry: async (id: string) => {
        store.delete(id);
      },
    }));
    vi.stubGlobal("window", { dispatchEvent: () => true });
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("removes an inquiry once the server accepts it, and sends the same request id", async () => {
    store.set("r1", entry("r1", "2026-12-20T10:00:00.000Z"));
    fetchMock.mockResolvedValueOnce(
      answer({ success: true, message: "ok", data: { reference: "OSP-1" } }),
    );

    const { sendQueuedInquiries } =
      await import("@/features/inquiry/offline/inquiryOutbox");
    await expect(sendQueuedInquiries()).resolves.toBe(1);

    expect(store.size).toBe(0);
    const sent = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string) as {
      requestId: string;
    };
    expect(sent.requestId).toBe("r1");
  });

  it("keeps everything and stops when the connection drops", async () => {
    store.set("r1", entry("r1", "2026-12-20T10:00:00.000Z"));
    store.set("r2", entry("r2", "2026-12-20T10:01:00.000Z"));
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    const { sendQueuedInquiries } =
      await import("@/features/inquiry/offline/inquiryOutbox");
    await sendQueuedInquiries();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(store.size).toBe(2);
    expect(store.get("r1")?.status).toBe("waiting");
  });

  it("retries later on a rate limit or server error, without marking it refused", async () => {
    store.set("r1", entry("r1", "2026-12-20T10:00:00.000Z"));
    store.set("r2", entry("r2", "2026-12-20T10:01:00.000Z"));
    fetchMock.mockResolvedValueOnce(
      answer({ success: false, message: "slow down" }, 429),
    );

    const { sendQueuedInquiries } =
      await import("@/features/inquiry/offline/inquiryOutbox");
    await sendQueuedInquiries();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(store.get("r1")?.attempts).toBe(1);
    expect(store.get("r1")?.status).toBe("waiting");
  });

  it("marks an inquiry the server refuses, keeps it on the device, and carries on with the rest", async () => {
    store.set("r1", entry("r1", "2026-12-20T10:00:00.000Z"));
    store.set("r2", entry("r2", "2026-12-20T10:01:00.000Z"));
    fetchMock
      .mockResolvedValueOnce(
        answer(
          { success: false, message: "Please check the highlighted fields." },
          422,
        ),
      )
      .mockResolvedValueOnce(answer({ success: true, message: "ok" }));

    const { sendQueuedInquiries } =
      await import("@/features/inquiry/offline/inquiryOutbox");
    await expect(sendQueuedInquiries()).resolves.toBe(1);

    expect(store.get("r1")).toMatchObject({
      status: "rejected",
      message: "Please check the highlighted fields.",
    });
    expect(store.has("r2")).toBe(false);
  });

  it("does not send an entry that was already refused", async () => {
    store.set("r1", {
      ...entry("r1", "2026-12-20T10:00:00.000Z"),
      status: "rejected",
      message: "no",
    });

    const { sendQueuedInquiries } =
      await import("@/features/inquiry/offline/inquiryOutbox");
    await sendQueuedInquiries();

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
