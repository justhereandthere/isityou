// Read-only access to the registry, kept apart from the relayer so light functions bundle viem alone.
import { qorechainTestnet } from "@qorechain/evm";
import { createPublicClient, http, type Hex } from "viem";
import { EVM_RPC, REGISTRY } from "../src/lib/chain.js";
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
