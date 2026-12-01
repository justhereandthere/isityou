import { afterEach, describe, expect, it, vi } from "vitest";
import { Refusal, guarded, json } from "../server/http.js";
import { stepStream } from "../server/stream.js";
import { runSteps } from "../src/lib/steps.js";

const lines = async (r: Response) => (await r.text()).trim().split("\n").map((l) => JSON.parse(l));

describe("stepStream", () => {
  it("sends each step, then done with the result", async () => {
    const r = stepStream(async (emit) => {
      emit("a");
      emit("b", { tx: "0x1" });
      return { ok: 1n };
    });
    expect(r.headers.get("content-type")).toMatch(/ndjson/);
    expect(await lines(r)).toEqual([{ step: "a" }, { step: "b", tx: "0x1" }, { step: "done", ok: "1" }]);
  });
  it("names the step a refusal happened at", async () => {
    const r = stepStream(async (emit) => {
      emit("check");
      throw new Refusal("no", 422, "Nope");
    });
    expect((await lines(r)).at(-1)).toEqual({ step: "error", at: "check", error: "no", code: "Nope" });
  });
  it("hides other errors", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = stepStream(async () => {
      throw new Error("boom");
    });
    const end = (await lines(r)).at(-1);
    expect(end).toEqual({ step: "error", at: "start", error: "Something went wrong on our side." });
    expect(JSON.stringify(end)).not.toContain("boom");
    spy.mockRestore();
  });
});

describe("http helpers", () => {
  it("json serialises bigints and never caches", async () => {
    const r = json({ n: 5n });
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.json()).toEqual({ n: "5" });
  });
  it("guarded turns a refusal into its status", async () => {
    const r = await guarded(async () => {
      throw new Refusal("nope", 403, "X");
    });
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ error: "nope", code: "X" });
  });
  it("guarded turns anything else into a 500", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await guarded(async () => {
      throw new Error("x");
    });
    expect(r.status).toBe(500);
    spy.mockRestore();
  });
});

describe("runSteps", () => {
  afterEach(() => vi.unstubAllGlobals());
  const respond = (text: string) => vi.stubGlobal("fetch", vi.fn(async () => new Response(text)));
  it("marks finished steps done and returns the final line", async () => {
    respond('{"step":"a"}\n{"step":"b"}\n{"step":"done","tx":"0x1"}\n');
    const seen: Record<string, unknown>[] = [];
    const end = await runSteps("/api/x", {}, (p) => seen.push(p));
    expect(end).toEqual({ step: "done", tx: "0x1" });
    expect(seen.at(-1)).toEqual({ a: { s: "ok" }, b: { s: "ok" } });
  });
  it("marks the failing step refused", async () => {
    respond('{"step":"a"}\n{"step":"error","at":"a","error":"no"}\n');
    const seen: Record<string, unknown>[] = [];
    const end = await runSteps("/api/x", {}, (p) => seen.push(p));
    expect(end).toMatchObject({ step: "error", error: "no" });
    expect(seen.at(-1)).toEqual({ a: { s: "bad" } });
  });
  it("reports a connection that closed early", async () => {
    respond('{"step":"a"}\n');
    expect(await runSteps("/api/x", {}, () => {})).toMatchObject({ step: "error", error: "The connection closed early." });
  });
  it("reports a server it could not reach", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    expect(await runSteps("/api/x", {}, () => {})).toMatchObject({ step: "error", error: expect.stringMatching(/Could not reach/) });
  });
});
