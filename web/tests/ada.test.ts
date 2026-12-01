// Real ML-DSA-87: Ada's answers verify against Ada's key, the impostor's do not.
import { mldsa87 } from "@qorechain/pqc";
import { deriveUnifiedAccount, generateMnemonic } from "@qorechain/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { adaSign, impostorSign, signedBytes } from "../server/ada.js";

const hexBytes = (h: string) => Uint8Array.from(Buffer.from(h.replace(/^0x/, ""), "hex"));
let adaPub: Uint8Array;

beforeAll(async () => {
  process.env.ADA_MNEMONIC = generateMnemonic();
  const acc = await deriveUnifiedAccount(process.env.ADA_MNEMONIC, 0);
  adaPub = (acc.pqc as unknown as { publicKey: Uint8Array }).publicKey;
});

const TEXT = "Is it you?\n\nYes, it's me.";

describe("QoreSign message-signing v1 bytes", () => {
  it("prefix the text with the domain and the chain id", () => {
    expect(new TextDecoder().decode(signedBytes("hi"))).toBe("qorechain-msg-v1|qorechain-diana|hi");
  });
});

describe("Ada", () => {
  it("signs with the ML-DSA-87 key her mnemonic derives", async () => {
    const sig = hexBytes(await adaSign(TEXT));
    expect(sig.length).toBe(4627);
    expect(mldsa87.verify(adaPub, signedBytes(TEXT), sig)).toBe(true);
  });
  it("her signature does not carry over to another text", async () => {
    const sig = hexBytes(await adaSign(TEXT));
    expect(mldsa87.verify(adaPub, signedBytes(TEXT + " "), sig)).toBe(false);
  });
});

describe("the impostor", () => {
  it("makes a valid signature under their own key", () => {
    const { signature, publicKey } = impostorSign(TEXT);
    expect(mldsa87.verify(hexBytes(publicKey), signedBytes(TEXT), hexBytes(signature))).toBe(true);
  });
  it("which does not verify under Ada's key", () => {
    const { signature } = impostorSign(TEXT);
    expect(mldsa87.verify(adaPub, signedBytes(TEXT), hexBytes(signature))).toBe(false);
  });
  it("uses a fresh key every time", () => {
    expect(impostorSign(TEXT).publicKey).not.toBe(impostorSign(TEXT).publicKey);
  });
});
