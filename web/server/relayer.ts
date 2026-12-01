// The relayer records questions and answers on the registry. It is an eth-native QoreChain account with
// its own ML-DSA-87 key, and it can only send EVM transactions inside a window opened with a hybrid-signed
// native message. Its window is scoped to the registry alone (allowed_targets = [registry]) with a small
// QOR cap: a leaked relayer secp256k1 key could do nothing but submit answers the registry checks anyway.
import { StargateClient } from "@cosmjs/stargate";
import { qorechainTestnet } from "@qorechain/evm";
import { EthNativeSigner, deriveUnifiedAccount, fetchEvmWindow, openEvmWindowMsg, type UnifiedAccount } from "@qorechain/sdk";
import { BaseError, ContractFunctionRevertedError, createWalletClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { CHAIN_ID, EVM_RPC, REST, RPC, REGISTRY } from "../src/lib/chain.js";
import { abi } from "../src/lib/abi.js";
import { relayerMnemonic } from "./env.js";
import { publicClient } from "./reads.js";

let cached: Promise<UnifiedAccount> | undefined;
const relayer = () => (cached ??= deriveUnifiedAccount(relayerMnemonic(), 0));

const NATIVE_FEE = { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" };

export async function accountSequence(address: string) {
  const res = await fetch(`${REST}/cosmos/auth/v1beta1/accounts/${address}`);
  if (!res.ok) throw new Error(`account query failed: HTTP ${res.status}`);
  const body = (await res.json()) as { account?: Record<string, unknown> };
  const acc = (body.account?.base_account ?? body.account ?? {}) as Record<string, string>;
  return { accountNumber: BigInt(acc.account_number ?? "0"), sequence: BigInt(acc.sequence ?? "0") };
}

/** Keep a live window scoped to the registry; open a fresh one (up to ~6 hours) when it runs low. */
export async function ensureWindow(): Promise<{ opened?: string }> {
  const acc = await relayer();
  const w = await fetchEvmWindow({ rest: REST, address: acc.cosmos });
  const scoped = w.allowedTargets.length === 1 && w.allowedTargets[0].toLowerCase() === REGISTRY.toLowerCase();
  if (w.found && w.live && scoped && BigInt(w.remainingBlocks) > 40n && BigInt(w.remainingTxs) > 2n && BigInt(w.remainingValue) > 2_000_000n) return {};
  const msg = openEvmWindowMsg({ sender: acc.cosmos, blocks: 17_280n, maxTxs: 1_000n, maxValue: 20_000_000n, allowedTargets: [REGISTRY] });
  const { accountNumber, sequence } = await accountSequence(acc.cosmos);
  const transport = await StargateClient.connect(RPC);
  try {
    const res = await new EthNativeSigner(acc, { signMode: "hybrid", rest: REST }).signAndBroadcast(transport, {
      chainId: CHAIN_ID,
      accountNumber,
      sequence,
      fee: NATIVE_FEE,
      messages: [msg],
    });
    return { opened: res.transactionHash };
  } finally {
    transport.disconnect();
  }
}

export class RelayRefused extends Error {
  constructor(public refusal: number) {
    super(`refused: ${refusal}`);
  }
}

type Fn = "ask" | "answer";

/** Submit a registry call from the relayer, wait for the receipt, and return the transaction. */
export async function relay(functionName: Fn, args: readonly unknown[]): Promise<{ hash: Hex; block: bigint }> {
  const acc = await relayer();
  const pk = acc.privateKey as unknown as string | Uint8Array;
  const account = privateKeyToAccount(
    (typeof pk === "string" ? (pk.startsWith("0x") ? pk : `0x${pk}`) : `0x${Buffer.from(pk).toString("hex")}`) as Hex,
  );
  await ensureWindow();
  const wallet = createWalletClient({ account, chain: qorechainTestnet, transport: http(EVM_RPC) });
  for (let attempt = 0; ; attempt++) {
    try {
      const { request } = await publicClient.simulateContract({ account, address: REGISTRY, abi: abi, functionName, args: args as never });
      const gas = await publicClient.estimateContractGas({ account, address: REGISTRY, abi: abi, functionName, args: args as never });
      const hash = await wallet.writeContract({ ...request, gas: (gas * 13n) / 10n });
      const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 45_000 });
      if (receipt.status !== "success") throw new Error(`the registry reverted ${hash}`);
      return { hash, block: receipt.blockNumber };
    } catch (err) {
      const refusal = refusalOf(err);
      if (refusal !== undefined) throw new RelayRefused(refusal);
      if (attempt < 2 && /nonce|already known|replacement/i.test(String((err as Error)?.message ?? err))) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      throw err;
    }
  }
}

function refusalOf(err: unknown): number | undefined {
  if (err instanceof BaseError) {
    const reverted = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (reverted instanceof ContractFunctionRevertedError && reverted.data?.errorName === "Refused") return Number(reverted.data.args?.[0]);
  }
  return undefined;
}
