import { useCallback, useState } from "react";
import type { QorexNativeProvider } from "@qorechain/qorex-types";
import type { Hex } from "viem";
import { WalletProblem, connect } from "../lib/qorex.js";
import { balance, keyStatus, toEvm } from "../lib/read.js";

export type Wallet = { address: string; evm: Hex; native: QorexNativeProvider; key: { registered: boolean; proven: boolean } | null; balance: bigint | null };

/** Connect QoreX on the testnet and read the account's key and balance from the chain. */
export function useWallet() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<WalletProblem | null>(null);

  const refresh = useCallback(async (address: string, native: QorexNativeProvider) => {
    const evm = toEvm(address);
    const [k, b] = await Promise.all([keyStatus(evm).catch(() => null), balance(evm).catch(() => null)]);
    const w = { address, evm, native, key: k, balance: b };
    setWallet(w);
    return w;
  }, []);

  const open = useCallback(async () => {
    setProblem(null);
    setBusy(true);
    try {
      const { address, native } = await connect();
      return await refresh(address, native);
    } catch (e) {
      setProblem(e instanceof WalletProblem ? e : new WalletProblem(String(e), "other"));
      return null;
    } finally {
      setBusy(false);
    }
  }, [refresh]);

  return { wallet, busy, problem, setProblem, open, refresh };
}
