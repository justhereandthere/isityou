// The shape every relayed action shares: dry run on chain, then the relayer's window, then the write.
import { REFUSALS } from "../src/lib/chain.js";
import { Refusal } from "./http.js";
import { RelayRefused, ensureWindow, relay } from "./relayer.js";
import type { Emit } from "./stream.js";

export const refused = (why: number, status = 422) => new Refusal(`${REFUSALS[why].title}. ${REFUSALS[why].detail}`, status, REFUSALS[why].code);

export async function dryRunThenRelay(emit: Emit, dryRun: () => Promise<number>, fn: Parameters<typeof relay>[0], args: readonly unknown[]) {
  emit("dryrun");
  const why = await dryRun();
  if (why !== 0) throw refused(why);
  emit("window");
  const win = await ensureWindow();
  emit("write", { windowTx: win.opened });
  try {
    return await relay(fn, args);
  } catch (e) {
    if (e instanceof RelayRefused) throw refused(e.refusal);
    throw e;
  }
}
