// The checks the server makes before it relays anything.
import { MsgSend } from "cosmjs-types/cosmos/bank/v1beta1/tx";
import { bech32ToHex } from "@qorechain/sdk";
import type { MessageSignature } from "@qorechain/qoresign";
import { inspectTransaction, verifyMessageWithChain } from "@qorechain/qoresign/network";
import { CHAIN_ID, MAX_OPEN, REFUSALS, REST, RPC, askMemo } from "../src/lib/chain.js";
import { Refusal } from "./http.js";
import { askTxUsed } from "./reads.js";

export const QOR_ADDR = /^qor1[02-9ac-hj-np-z]{38}$/;

export function evmOf(qor: string): `0x${string}` {
  if (!QOR_ADDR.test(qor)) throw new Refusal("That is not a qor1 account address.");
  return bech32ToHex(qor).toLowerCase() as `0x${string}`;
}

/** A question code: 32 bytes as 0x-prefixed lowercase hex. */
export function codeOf(v: unknown): `0x${string}` {
  if (typeof v !== "string" || !/^0x[0-9a-f]{64}$/.test(v)) throw new Refusal("The question code is malformed.", 400, "code");
  return v as `0x${string}`;
}

/** The closing time a person picked: in the future, and at most a day away. */
export function expiryOf(v: unknown, now = Math.floor(Date.now() / 1000)): bigint {
  if (typeof v !== "string" || !/^\d{1,12}$/.test(v)) throw new Refusal("The closing time is malformed.", 400, "expiry");
  const e = BigInt(v);
  if (e <= BigInt(now + 60)) throw new Refusal("The question would close before anyone could answer it.", 400, "expiry");
  if (e > BigInt(now + MAX_OPEN)) throw new Refusal("A question stays open for a day at most.", 400, "expiry");
  return e;
}

/** Both halves of a QoreX message signature, against the key the signer registered on chain. */
export async function verifySigned(signer: string, text: string, sig: MessageSignature | undefined): Promise<`0x${string}`> {
  if (!sig?.pq?.signature || sig.signatureType !== "ml-dsa-87-hybrid") {
    throw new Refusal("The signature has no ML-DSA-87 half. Sign with QoreX on the testnet.", 400, "no-pq");
  }
  try {
    await verifyMessageWithChain({ rest: REST, chainId: CHAIN_ID, signer, data: text, signature: sig });
  } catch (e) {
    if ((e as { code?: string }).code === "KEY_NOT_REGISTERED") throw new Refusal(REFUSALS[6].detail, 422, "NoKey");
    throw new Refusal(`The signature does not verify: ${(e as Error).message}`, 422, "BadSignature");
  }
  return `0x${Buffer.from(sig.pq.signature, "base64").toString("hex")}` as `0x${string}`;
}

export type Inspected = Awaited<ReturnType<typeof inspectTransaction>>;
export type Inspect = (txhash: string) => Promise<Inspected | undefined>;

const inspectOnChain: Inspect = (txhash) => inspectTransaction({ rest: REST, rpc: RPC, txhash, chainId: CHAIN_ID }).catch(() => undefined);

/**
 * The transfer that asks the question must be committed, carry a verified ML-DSA-87 layer (a
 * hybrid-signed QoreX transfer), come from the asker, send uqor to the contact and carry the question's
 * memo. Returns the hash as bytes32.
 */
export async function checkAskTx(
  hash: string | undefined,
  asker: string,
  contact: string,
  code: string,
  inspect: Inspect = inspectOnChain,
  wait = 1500,
): Promise<`0x${string}`> {
  if (!hash || !/^(0x)?[0-9A-Fa-f]{64}$/.test(hash)) throw new Refusal("The transfer that asks the question is missing.", 400, "askTx");
  const txhash = hash.replace(/^0x/, "").toUpperCase();
  const txHash = `0x${txhash.toLowerCase()}` as `0x${string}`;
  if (await askTxUsed(txHash)) throw new Refusal("That transfer already carried a question.", 409, "AlreadyAsked");
  let tx: Inspected | undefined;
  for (let i = 0; i < 10 && !tx; i++) {
    tx = await inspect(txhash);
    if (!tx) await new Promise((r) => setTimeout(r, wait));
  }
  if (!tx) throw new Refusal("The transfer is not on chain yet. Wait a few seconds and try again.", 409, "askTx");
  if (tx.code !== 0) throw new Refusal("The transfer failed on chain.", 422, "askTx");
  if (tx.tier !== "pqc" || !tx.pqLayer.present || tx.pqLayer.verified !== true) {
    throw new Refusal("The transfer does not carry a verified ML-DSA-87 signature.", 422, "askTx");
  }
  if (tx.signer?.address !== asker) throw new Refusal("The question must be asked from your own account.", 422, "askTx");
  if (tx.memo !== askMemo(code)) throw new Refusal("The transfer's memo does not carry this question.", 422, "askTx");
  const sent = tx.messages
    .filter((m) => m.typeUrl === "/cosmos.bank.v1beta1.MsgSend")
    .map((m) => MsgSend.decode(Buffer.from(m.value, "base64")))
    .filter((m) => m.fromAddress === asker && m.toAddress === contact)
    .flatMap((m) => m.amount)
    .filter((c) => c.denom === "uqor")
    .reduce((sum, c) => sum + BigInt(c.amount), 0n);
  if (sent === 0n) throw new Refusal("The transfer does not go to the person you are asking.", 422, "askTx");
  return txHash;
}
