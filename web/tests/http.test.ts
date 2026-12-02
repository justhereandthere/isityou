import { describe, expect, it, vi } from "vitest";
import { Refusal, guarded } from "../server/http.js";

describe("errors", () => {
  it("a refusal is shown as it is", async () => {
    const r = await guarded(async () => {
      throw new Refusal("Not them", 422, "BadSignature");
    });
    expect(r.status).toBe(422);
    expect(await r.json()).toEqual({ error: "Not them", code: "BadSignature" });
  });
  it("an internal error's text never reaches the caller", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await guarded(async () => {
      throw new Error("Missing environment variable ADA_MNEMONIC");
    });
    expect(r.status).toBe(500);
    expect(await r.text()).not.toContain("ADA_MNEMONIC");
    spy.mockRestore();
  });
});
