// Ada, the demo friend: a real QoreChain account whose ML-DSA-87 key the server holds, so a visitor
// without a second wallet can ask someone and see a real answer. She signs exactly what QoreX would sign.
//
// The impostor is the other half of the demo: someone who took over Ada's chat and tries to answer for
// her. They have a perfectly valid ML-DSA-87 key, just not the one Ada's account registered, so the
// registry's pqcVerify refuses it. A fresh key is made for every try and thrown away.
import { mldsa87 } from "@qorechain/pqc";
import { deriveUnifiedAccount, type UnifiedAccount } from "@qorechain/sdk";
import { randomBytes } from "node:crypto";
import { CHAIN_ID } from "../src/lib/chain.js";
import { adaMnemonic } from "./env.js";

let cached: Promise<UnifiedAccount> | undefined;
export const ada = () => (cached ??= deriveUnifiedAccount(adaMnemonic(), 0));

/** QoreSign message-signing v1: ML-DSA-87 over "qorechain-msg-v1|" + chain id + "|" + text. */
export const signedBytes = (text: string) => new TextEncoder().encode(`qorechain-msg-v1|${CHAIN_ID}|${text}`);

const hex = (b: Uint8Array) => `0x${Buffer.from(b).toString("hex")}` as `0x${string}`;

export async function adaSign(text: string): Promise<`0x${string}`> {
  const acc = await ada();
  const secret = (acc.pqc as unknown as { secretKey: Uint8Array }).secretKey;
  return hex(mldsa87.sign(secret, signedBytes(text)));
}

/** A real ML-DSA-87 signature of the same text by a key that is not Ada's. */
export function impostorSign(text: string): { signature: `0x${string}`; publicKey: `0x${string}` } {
  const keys = mldsa87.keygen(new Uint8Array(randomBytes(32)));
  return { signature: hex(mldsa87.sign(keys.secretKey, signedBytes(text))), publicKey: hex(keys.publicKey) };
}
