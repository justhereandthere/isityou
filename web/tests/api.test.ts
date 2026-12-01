import { beforeEach, describe, expect, it, vi } from "vitest";

const ADA = "0x2525648ec47b2dc75dc195ea2aa4148deefa5a42";
const C = vi.hoisted(() => ({
  check: 0,
  verify: 8,
  relay: vi.fn(async (_fn: string, _args: unknown[]) => ({ hash: "0xabc", block: 7n })),
  window: vi.fn(async () => ({})),
  signed: vi.fn(async () => "0xdead"),
  askTx: vi.fn(async () => "0x" + "1".repeat(64)),
  ada: vi.fn(async () => "0xada"),
  canAnswer: vi.fn(async () => {}),
  question: { asker: "0x68e5bc90e79fdb8a084b20161047939e1104950d", contact: "0x2525648ec47b2dc75dc195ea2aa4148deefa5a42" } as Record<string, unknown>,
}));
vi.mock("../server/reads.js", () => ({
  answerMessage: vi.fn(async () => "answer text"),
  checkAsk: vi.fn(async () => C.check),
  checkAnswer: vi.fn(async () => C.check),
  verifyAnswer: vi.fn(async () => C.verify),
  questionOf: vi.fn(async () => C.question),
}));
vi.mock("../server/relayer.js", () => ({
  relay: C.relay,
  ensureWindow: C.window,
  RelayRefused: class extends Error {
    constructor(public refusal: number) {
      super("refused");
    }
  },
}));
vi.mock("../server/ada.js", async (orig) => ({ ...(await orig<typeof import("../server/ada.js")>()), adaSign: C.ada }));
vi.mock("../server/checks.js", async (orig) => ({ ...(await orig<typeof import("../server/checks.js")>()), verifySigned: C.signed, checkAskTx: C.askTx, contactCanAnswer: C.canAnswer }));

import { POST as ask } from "../api/ask.js";
import { POST as answer } from "../api/answer.js";
import { POST as ada } from "../api/ada.js";
import { POST as impostor } from "../api/impostor.js";
import { RelayRefused } from "../server/relayer.js";
import { questionCode } from "../src/lib/chain.js";

const ME = "qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40345";
const ADA_QOR = "qor1y5jkfrky0vkuwhwpjh4z4fq53hh05kjz0kypth";
const CODE = "0x" + "ab".repeat(32);
const SIG = { signatureType: "ml-dsa-87-hybrid" };
const call = (fn: (r: Request) => Promise<Response>, body: object | string) =>
  fn(new Request("https://a.test/api", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));
const lines = async (r: Response) => (await r.text()).trim().split("\n").map((l) => JSON.parse(l));
const end = async (fn: (r: Request) => Promise<Response>, body: object | string) => (await lines(await call(fn, body))).at(-1);
const later = () => String(Math.floor(Date.now() / 1000) + 900);
const SALT = "0x" + "5a".repeat(32);
const askBody = () => ({ salt: SALT, seconds: 900, asker: ME, contact: ADA_QOR, askTx: "F".repeat(64) });
const DERIVED = questionCode("0x68e5bc90e79fdb8a084b20161047939e1104950d", ADA, 900, SALT as `0x${string}`);

beforeEach(() => {
  C.check = 0;
  C.verify = 8;
  C.relay.mockReset();
  C.relay.mockResolvedValue({ hash: "0xabc", block: 7n });
  C.askTx.mockClear();
  C.signed.mockClear();
  C.ada.mockClear();
  C.question = { asker: "0x68e5bc90e79fdb8a084b20161047939e1104950d", contact: ADA };
});

describe("ask", () => {
  it("streams each step and records the question", async () => {
    const l = await lines(await call(ask, askBody()));
    expect(l.map((x) => x.step)).toEqual(["read", "transfer", "dryrun", "window", "write", "done"]);
    expect(l.at(-1)).toMatchObject({ code: DERIVED, tx: "0xabc", block: "7" });
  });
  it("derives the code from asker, contact, time open and salt, and checks the transfer carries it", async () => {
    await lines(await call(ask, askBody()));
    expect(C.askTx).toHaveBeenCalledWith("F".repeat(64), ME, ADA_QOR, DERIVED);
  });
  it("ignores any code the caller sends: a code read off the chain cannot be recorded for other people", async () => {
    await lines(await call(ask, { ...askBody(), code: CODE }));
    expect(C.askTx).toHaveBeenCalledWith("F".repeat(64), ME, ADA_QOR, DERIVED);
    expect(C.relay.mock.calls[0][1][0]).toBe(DERIVED);
  });
  it("a different salt, time or contact gives a different code", () => {
    const other = (o: Partial<{ s: number; salt: string; c: string }>) =>
      questionCode("0x68e5bc90e79fdb8a084b20161047939e1104950d", (o.c ?? ADA) as `0x${string}`, o.s ?? 900, (o.salt ?? SALT) as `0x${string}`);
    expect(other({ s: 3600 })).not.toBe(DERIVED);
    expect(other({ salt: "0x" + "5b".repeat(32) })).not.toBe(DERIVED);
    expect(other({ c: "0x68e5bc90e79fdb8a084b20161047939e1104950e" })).not.toBe(DERIVED);
    expect(other({})).toBe(DERIVED);
  });
  it("sets the closing time itself, from the time open the code was made with", async () => {
    const before = Math.floor(Date.now() / 1000);
    await lines(await call(ask, askBody()));
    const expiry = Number(C.relay.mock.calls[0][1][3]);
    expect(expiry).toBeGreaterThanOrEqual(before + 900);
    expect(expiry).toBeLessThanOrEqual(before + 902);
  });
  it("refuses a contact who cannot answer yet, before checking the transfer", async () => {
    const { Refusal } = await import("../server/http.js");
    C.canAnswer.mockRejectedValueOnce(new Refusal("No post-quantum key on chain.", 422, "NoKey"));
    expect(await end(ask, askBody())).toMatchObject({ step: "error", at: "read", code: "NoKey" });
    expect(C.askTx).not.toHaveBeenCalled();
  });
  it("refuses asking yourself before touching the chain", async () => {
    expect(await end(ask, { ...askBody(), contact: ME })).toMatchObject({ step: "error", at: "read", code: "BadQuestion" });
    expect(C.askTx).not.toHaveBeenCalled();
  });
  it.each([
    ["a missing asker", { asker: undefined }],
    ["a contact that is not qor1", { contact: "0x2525648ec47b2dc75dc195ea2aa4148deefa5a42" }],
    ["a time open other than 15 minutes, an hour or a day", { seconds: 61 }],
    ["a time open of more than a day", { seconds: 2 * 86400 }],
    ["a malformed salt", { salt: "0x12" }],
    ["no salt", { salt: undefined }],
  ])("refuses %s at the read step", async (_w, over) => {
    expect(await end(ask, { ...askBody(), ...over })).toMatchObject({ step: "error", at: "read" });
    expect(C.relay).not.toHaveBeenCalled();
  });
  it("refuses a body that is not JSON", async () => {
    expect(await end(ask, "not json")).toMatchObject({ step: "error", at: "read" });
  });
  it.each([
    [4, "AlreadyAsked"],
    [5, "BadQuestion"],
  ])("a dry-run refusal %i (%s) never reaches the relayer", async (code, name) => {
    C.check = code;
    expect(await end(ask, askBody())).toMatchObject({ step: "error", at: "dryrun", code: name });
    expect(C.relay).not.toHaveBeenCalled();
  });
  it("reports a refusal the registry gives at write time", async () => {
    C.relay.mockRejectedValue(new RelayRefused(4));
    expect(await end(ask, askBody())).toMatchObject({ step: "error", at: "write", code: "AlreadyAsked" });
  });
  it("hides internal errors behind a plain message", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    C.relay.mockRejectedValue(new Error("socket hang up"));
    const e = await end(ask, askBody());
    expect(e).toEqual({ step: "error", at: "write", error: "Something went wrong on our side." });
    spy.mockRestore();
  });
});

describe("answer", () => {
  const body = { code: CODE, signer: ADA_QOR, signature: SIG };
  it("streams each step and records the answer", async () => {
    const l = await lines(await call(answer, body));
    expect(l.map((x) => x.step)).toEqual(["read", "offchain", "dryrun", "window", "write", "done"]);
    expect(C.relay).toHaveBeenCalledWith("answer", [CODE, "0xdead"]);
  });
  it("checks the signature over the registry's own text, for the signer", async () => {
    await lines(await call(answer, body));
    expect(C.signed).toHaveBeenCalledWith(ADA_QOR, "answer text", SIG);
  });
  it("refuses a question that does not exist", async () => {
    C.question = { asker: "0x" + "0".repeat(40), contact: "0x" + "0".repeat(40) };
    expect(await end(answer, body)).toMatchObject({ step: "error", at: "read", code: "NoQuestion" });
  });
  it.each([
    [8, "BadSignature"],
    [2, "Expired"],
    [3, "AlreadyAnswered"],
    [6, "NoKey"],
    [7, "KeyNotProven"],
  ])("a dry-run refusal %i (%s) never reaches the relayer", async (code, name) => {
    C.check = code;
    expect(await end(answer, body)).toMatchObject({ step: "error", at: "dryrun", code: name });
    expect(C.relay).not.toHaveBeenCalled();
  });
  it("lets someone other than the contact try, and the registry says no", async () => {
    C.check = 8;
    expect(await end(answer, { ...body, signer: ME })).toMatchObject({ code: "BadSignature", error: expect.stringMatching(/^Not them\./) });
  });
  it("refuses a signer that is not qor1", async () => {
    expect(await end(answer, { ...body, signer: "nobody" })).toMatchObject({ step: "error", at: "read" });
  });
});

describe("Ada", () => {
  it("answers a question addressed to her, with her own key", async () => {
    const l = await lines(await call(ada, { code: CODE }));
    expect(l.map((x) => x.step)).toEqual(["read", "sign", "dryrun", "window", "write", "done"]);
    expect(C.ada).toHaveBeenCalledWith("answer text");
    expect(C.relay).toHaveBeenCalledWith("answer", [CODE, "0xada"]);
  });
  it("does not answer questions addressed to anyone else", async () => {
    C.question = { asker: ADA, contact: "0x68e5bc90e79fdb8a084b20161047939e1104950d" };
    expect(await end(ada, { code: CODE })).toMatchObject({ step: "error", code: "NotAda" });
    expect(C.ada).not.toHaveBeenCalled();
  });
  it("does not answer twice", async () => {
    C.check = 3;
    expect(await end(ada, { code: CODE })).toMatchObject({ code: "AlreadyAnswered" });
  });
  it("refuses a missing question", async () => {
    C.question = { asker: "0x" + "0".repeat(40), contact: "0x" + "0".repeat(40) };
    expect(await end(ada, { code: CODE })).toMatchObject({ code: "NoQuestion" });
  });
});

describe("the impostor", () => {
  it("signs with a real key of their own and the registry refuses it", async () => {
    const l = await lines(await call(impostor, { code: CODE }));
    expect(l.map((x) => x.step)).toEqual(["read", "sign", "verify", "done"]);
    expect(l.at(-1)).toMatchObject({ refusal: 8, verdict: "BadSignature", signatureBytes: 4627 });
    expect(l.at(-1).keyHash).toMatch(/^0x[0-9a-f]{64}$/);
  });
  it("writes nothing on chain", async () => {
    await lines(await call(impostor, { code: CODE }));
    expect(C.relay).not.toHaveBeenCalled();
  });
  it("reports whatever the registry says, even acceptance", async () => {
    C.verify = 0;
    expect(await end(impostor, { code: CODE })).toMatchObject({ refusal: 0, verdict: "None" });
  });
  it("refuses a malformed code", async () => {
    expect(await end(impostor, { code: "nope" })).toMatchObject({ step: "error", at: "read" });
  });
});
