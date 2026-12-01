// Read-only access to the registry, kept apart from the relayer so light functions bundle viem alone.
import { qorechainTestnet } from "@qorechain/evm";
import { createPublicClient, http, type Hex } from "viem";
import { EVM_RPC, PQC_STATUS, REGISTRY } from "../src/lib/chain.js";
import { abi } from "../src/lib/abi.js";

export const publicClient = createPublicClient({ chain: qorechainTestnet, transport: http(EVM_RPC, { retryCount: 2 }) });

export type Question = {
  asker: Hex;
  contact: Hex;
  expiry: bigint;
  askedAt: number;
  answeredAt: number;
  keyHash: Hex;
  askTx: Hex;
};

export const read = <T>(functionName: string, args: readonly unknown[] = []) =>
  publicClient.readContract({ address: REGISTRY, abi, functionName: functionName as never, args: args as never }) as Promise<T>;

export const answerMessage = (code: Hex) => read<string>("answerMessage", [code]);
export const checkAsk = (code: Hex, asker: Hex, contact: Hex, expiry: bigint, askTx: Hex) => read<number>("checkAsk", [code, asker, contact, expiry, askTx]);
export const checkAnswer = (code: Hex, sig: Hex) => read<number>("checkAnswer", [code, sig]);
export const verifyAnswer = (code: Hex, sig: Hex) => read<number>("verifyAnswer", [code, sig]);
export const questionOf = (code: Hex) => read<Question>("questionOf", [code]);
export const askTxUsed = (tx: Hex) => read<boolean>("askTxUsed", [tx]);

const pqcAbi = [
  {
    type: "function",
    name: "pqcKeyStatus",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [
      { name: "registered", type: "bool" },
      { name: "algorithmId", type: "uint8" },
      { name: "pubkey", type: "bytes" },
      { name: "possessionProven", type: "bool" },
    ],
  },
] as const;

/** The account's ML-DSA-87 key as the chain reports it today. */
export async function keyOf(account: Hex) {
  const [registered, algorithmId, , proven] = await publicClient.readContract({ address: PQC_STATUS, abi: pqcAbi, functionName: "pqcKeyStatus", args: [account] });
  return { registered, algorithmId, proven };
}
