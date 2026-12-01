// Reads straight from the chain in the browser (the EVM JSON-RPC answers CORS).
import { qorechainTestnet } from "@qorechain/evm";
import { bech32 } from "@scure/base";
import { bytesToHex, createPublicClient, hexToBytes, http, type Hex } from "viem";
import { EVM_RPC, PQC_STATUS, REGISTRY, VERDICTS, type Verdict } from "./chain.js";
import { abi } from "./abi.js";

export const client = createPublicClient({ chain: qorechainTestnet, transport: http(EVM_RPC, { batch: true, retryCount: 2 }) });

export const toEvm = (qor: string): Hex => bytesToHex(bech32.decodeToBytes(qor).bytes);
export const toQor = (hex: Hex) => bech32.encode("qor", bech32.toWords(hexToBytes(hex)));
export const isQor = (s: string) => {
  try {
    return s.startsWith("qor1") && bech32.decodeToBytes(s).bytes.length === 20;
  } catch {
    return false;
  }
};

const r = <T,>(functionName: string, args: readonly unknown[] = []) =>
  client.readContract({ address: REGISTRY, abi, functionName: functionName as never, args: args as never }) as Promise<T>;

export type Question = { asker: Hex; contact: Hex; expiry: bigint; askedAt: number; answeredAt: number; keyHash: Hex; askTx: Hex };

export const questionOf = (code: Hex) => r<Question>("questionOf", [code]);
export const verdictOf = async (code: Hex): Promise<Verdict> => VERDICTS[await r<number>("verdict", [code])] ?? "missing";
export const answerMessage = (code: Hex) => r<string>("answerMessage", [code]);
export const questionsBy = (a: Hex) => r<readonly Hex[]>("questionsBy", [a]);
export const questionsFor = (a: Hex) => r<readonly Hex[]>("questionsFor", [a]);
export const counts = async () => {
  const [asked, answered] = await Promise.all([r<bigint>("asked"), r<bigint>("answered")]);
  return { asked, answered };
};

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

export async function keyStatus(account: Hex) {
  const [registered, algorithmId, pubkey, proven] = await client.readContract({ address: PQC_STATUS, abi: pqcAbi, functionName: "pqcKeyStatus", args: [account] });
  return { registered, proven, algorithmId, bytes: (pubkey.length - 2) / 2 };
}
export const balance = (a: Hex) => client.getBalance({ address: a });

/** Read a whole question at once: the record, its verdict, and the contact's key today. */
export async function loadQuestion(code: Hex) {
  const [q, verdict] = await Promise.all([questionOf(code), verdictOf(code)]);
  if (verdict === "missing") return { verdict, q: null, key: null } as const;
  const key = await keyStatus(q.contact).catch(() => null);
  return { verdict, q, key } as const;
}

const answeredEvent = abi.find((x) => x.type === "event" && x.name === "Answered")!;

/** The transaction that recorded the answer, from the registry's Answered log (the RPC searches 10,000 blocks at most). */
export async function findAnswerTx(code: Hex): Promise<Hex | null> {
  const latest = await client.getBlockNumber();
  const logs: { transactionHash: Hex | null }[] = await client.getLogs({
    address: REGISTRY,
    event: answeredEvent as never,
    args: { code } as never,
    fromBlock: latest > 9_900n ? latest - 9_900n : 0n,
    toBlock: latest,
  });
  return logs[0]?.transactionHash ?? null;
}
