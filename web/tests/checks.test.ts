import { MsgSend } from "cosmjs-types/cosmos/bank/v1beta1/tx";
import { beforeEach, describe, expect, it, vi } from "vitest";

const M = vi.hoisted(() => ({ used: vi.fn(async () => false), verify: vi.fn(async () => ({ possessionProven: true })) }));
vi.mock("@qorechain/qoresign/network", () => ({ inspectTransaction: vi.fn(), verifyMessageWithChain: M.verify }));
vi.mock("../server/reads.js", () => ({ askTxUsed: M.used, keyOf: vi.fn() }));

import { ADA_QOR, askMemo } from "../src/lib/chain.js";
import { checkAskTx, codeOf, contactCanAnswer, evmOf, saltOf, verifySigned } from "../server/checks.js";

const ME = "qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40345";
const OTHER = "qor1nzj0ddveswlhp3nsen7j5zul0snqz7hdwulc7j";
const CODE = "0x" + "ab".repeat(32);
const HASH = "EFF2E65C1A403AEE3ADFE18FF19DA92D4899493789037FD0D3991F4C0BA69355";
const send = (from: string, to: string, uqor: string, denom = "uqor") => ({
  typeUrl: "/cosmos.bank.v1beta1.MsgSend",
  value: Buffer.from(MsgSend.encode(MsgSend.fromPartial({ fromAddress: from, toAddress: to, amount: [{ denom, amount: uqor }] })).finish()).toString("base64"),
});
const tx = (o: Record<string, unknown> = {}) =>
  ({
    code: 0,
    tier: "pqc",
    pqLayer: { present: true, verified: true },
    signer: { address: ME },
    memo: askMemo(CODE),
    messages: [send(ME, ADA_QOR, "1")],
    ...o,
  }) as never;
const inspectOnce = (t: unknown) => vi.fn(async () => t as never);

beforeEach(() => {
  M.used.mockReset();
  M.used.mockResolvedValue(false);
  M.verify.mockReset();
  M.verify.mockResolvedValue({ possessionProven: true });
});

describe("the transfer that asks", () => {
  it("is accepted and returned as bytes32", async () => {
    expect(await checkAskTx(HASH, ME, ADA_QOR, CODE, inspectOnce(tx()), 0)).toBe(`0x${HASH.toLowerCase()}`);
  });
  it("accepts a 0x-prefixed lowercase hash", async () => {
    expect(await checkAskTx(`0x${HASH.toLowerCase()}`, ME, ADA_QOR, CODE, inspectOnce(tx()), 0)).toBe(`0x${HASH.toLowerCase()}`);
  });
  it("looks the transfer up by its uppercase hash", async () => {
    const inspect = inspectOnce(tx());
    await checkAskTx(`0x${HASH.toLowerCase()}`, ME, ADA_QOR, CODE, inspect, 0);
    expect(inspect).toHaveBeenCalledWith(HASH);
  });
  it.each([
    ["a classical-only transfer", { tier: "classical" }, /verified ML-DSA-87/],
    ["a post-quantum layer that is missing", { pqLayer: { present: false, verified: false } }, /verified ML-DSA-87/],
    ["an unverified post-quantum layer", { pqLayer: { present: true, verified: false } }, /verified ML-DSA-87/],
    ["a failed transfer", { code: 5 }, /failed on chain/],
    ["someone else's transfer", { signer: { address: OTHER } }, /your own account/],
    ["another memo", { memo: "hello" }, /memo/],
    ["the memo of another question", { memo: askMemo("0x" + "cd".repeat(32)) }, /memo/],
    ["a transfer to someone else", { messages: [send(ME, OTHER, "1")] }, /person you are asking/],
    ["a transfer in another denomination", { messages: [send(ME, ADA_QOR, "1", "ibc/abc")] }, /person you are asking/],
    ["a transfer from another account inside the same tx", { messages: [send(OTHER, ADA_QOR, "1")] }, /person you are asking/],
    ["a transaction with no transfer", { messages: [] }, /person you are asking/],
  ])("refuses %s", async (_w, over, msg) => {
    await expect(checkAskTx(HASH, ME, ADA_QOR, CODE, inspectOnce(tx(over)), 0)).rejects.toThrow(msg);
  });
  it("refuses a transfer that already carried a question, before looking it up", async () => {
    M.used.mockResolvedValue(true);
    const inspect = inspectOnce(tx());
    await expect(checkAskTx(HASH, ME, ADA_QOR, CODE, inspect, 0)).rejects.toMatchObject({ code: "AlreadyAsked", status: 409 });
    expect(inspect).not.toHaveBeenCalled();
  });
  it.each([undefined, "", "xyz", "12", "G".repeat(64)])("refuses a missing or malformed hash %j", async (h) => {
    await expect(checkAskTx(h, ME, ADA_QOR, CODE, inspectOnce(tx()), 0)).rejects.toThrow(/missing/);
  });
  it("waits for a transfer that is not indexed yet", async () => {
    const inspect = vi.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined).mockResolvedValue(tx());
    await checkAskTx(HASH, ME, ADA_QOR, CODE, inspect, 0);
    expect(inspect).toHaveBeenCalledTimes(3);
  });
  it("gives up after ten tries", async () => {
    const inspect = vi.fn(async () => undefined);
    await expect(checkAskTx(HASH, ME, ADA_QOR, CODE, inspect, 0)).rejects.toThrow(/not on chain yet/);
    expect(inspect).toHaveBeenCalledTimes(10);
  });
});

describe("question codes", () => {
  it("accepts 32 bytes of lowercase hex", () => expect(codeOf(CODE)).toBe(CODE));
  it.each([undefined, 7, "", "ab".repeat(32), "0x" + "AB".repeat(32), "0x" + "ab".repeat(31), "0x" + "ab".repeat(33)])("refuses %j", (c) => {
    expect(() => codeOf(c)).toThrow(/malformed/);
  });
});

describe("salts", () => {
  it("accepts 32 bytes of lowercase hex", () => expect(saltOf(CODE)).toBe(CODE));
  it.each([undefined, 7, "", "0x" + "AB".repeat(32), "0x12"])("refuses %j", (v) => expect(() => saltOf(v)).toThrow(/salt/));
});

describe("who can be asked", () => {
  const key = (registered: boolean, proven: boolean, algorithmId = 1) => async () => ({ registered, proven, algorithmId });
  it("a contact with a proven ML-DSA-87 key", async () => {
    await expect(contactCanAnswer("0x01" as never, key(true, true))).resolves.toBeUndefined();
  });
  it("not a contact with no key: a key registered after the question could otherwise answer it", async () => {
    await expect(contactCanAnswer("0x01" as never, key(false, false))).rejects.toMatchObject({ code: "NoKey" });
  });
  it("not a contact whose key was registered without proof of possession", async () => {
    await expect(contactCanAnswer("0x01" as never, key(true, false))).rejects.toMatchObject({ code: "KeyNotProven" });
  });
  it("not a key of another algorithm", async () => {
    await expect(contactCanAnswer("0x01" as never, key(true, true, 2))).rejects.toMatchObject({ code: "NoKey" });
  });
});

describe("signatures", () => {
  const sig = { signatureType: "ml-dsa-87-hybrid", classical: { keyType: "secp256k1", publicKey: "A", signature: "B" }, pq: { algorithmId: 1, signature: Buffer.from([0xde, 0xad]).toString("base64") } } as never;
  it("returns the ML-DSA-87 half as hex for the registry", async () => {
    expect(await verifySigned(ME, "text", sig)).toBe("0xdead");
  });
  it("checks against the signer and the exact text", async () => {
    await verifySigned(ME, "the text", sig);
    expect(M.verify).toHaveBeenCalledWith(expect.objectContaining({ signer: ME, data: "the text", chainId: "qorechain-diana" }));
  });
  it("refuses a classical-only signature", async () => {
    await expect(verifySigned(ME, "text", { signatureType: "secp256k1" } as never)).rejects.toMatchObject({ code: "no-pq" });
  });
  it("refuses no signature at all", async () => {
    await expect(verifySigned(ME, "text", undefined)).rejects.toMatchObject({ code: "no-pq" });
  });
  it("explains an account without a key", async () => {
    M.verify.mockRejectedValue(Object.assign(new Error("x"), { code: "KEY_NOT_REGISTERED" }));
    await expect(verifySigned(ME, "text", sig)).rejects.toMatchObject({ code: "NoKey" });
  });
  it("refuses a signature that does not verify", async () => {
    M.verify.mockRejectedValue(new Error("bad"));
    await expect(verifySigned(ME, "text", sig)).rejects.toMatchObject({ code: "BadSignature" });
  });
});

describe("addresses", () => {
  it("evmOf turns qor1 into lowercase 0x", () => expect(evmOf(ME)).toBe("0x68e5bc90e79fdb8a084b20161047939e1104950d"));
  it.each(["0x68e5bc90e79fdb8a084b20161047939e1104950d", "qor1short", "", "QOR1DRJMEY88NLDC5ZZTYQTPQ3UNNCGSF9GDC40345"])("evmOf refuses %j", (a) => {
    expect(() => evmOf(a)).toThrow(/qor1/);
  });
});
