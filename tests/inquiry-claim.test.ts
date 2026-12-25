import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/server", () => ({
  getSupabaseServerClient: async () => ({ rpc }),
}));
vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { claimInquiryRequest } = await import("@/services/inquiry-claim");

describe("claimInquiryRequest", () => {
  beforeEach(() => rpc.mockReset());

  it("reports a new request when the stored reference is the one just generated", async () => {
    rpc.mockResolvedValue({ data: "OSP-202612-AAAAA", error: null });

    await expect(
      claimInquiryRequest("req-1", "OSP-202612-AAAAA"),
    ).resolves.toEqual({ state: "new" });
    expect(rpc).toHaveBeenCalledWith("claim_inquiry_request", {
      p_request: "req-1",
      p_reference: "OSP-202612-AAAAA",
    });
  });

  it("reports a duplicate with the reference that was stored first", async () => {
    rpc.mockResolvedValue({ data: "OSP-202612-FIRST", error: null });

    await expect(
      claimInquiryRequest("req-1", "OSP-202612-SECOND"),
    ).resolves.toEqual({
      state: "duplicate",
      reference: "OSP-202612-FIRST",
    });
  });

  it("continues without a duplicate check when the migration is not applied", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "PGRST202", message: "not found" },
    });

    await expect(
      claimInquiryRequest("req-1", "OSP-202612-AAAAA"),
    ).resolves.toEqual({ state: "unavailable" });
  });

  it("throws on any other database failure, so the request is retried rather than lost", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "08006", message: "connection lost" },
    });

    await expect(
      claimInquiryRequest("req-1", "OSP-202612-AAAAA"),
    ).rejects.toThrow("08006");
  });
});
