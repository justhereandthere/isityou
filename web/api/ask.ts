// Record a question. The asker has already sent the contact 1 uqor from QoreX (hybrid-signed) with the
// question's memo. The server derives the code from the asker, the contact, the time open and the asker's
// secret salt, checks the transfer carries exactly that code, checks the contact can answer at all (a proven
// ML-DSA-87 key on chain now, so no key registered later can answer), then the relayer records it.
import { WINDOWS, questionCode } from "../src/lib/chain.js";
import { checkAskTx, contactCanAnswer, evmOf, saltOf } from "../server/checks.js";
import { dryRunThenRelay } from "../server/flow.js";
import { Refusal } from "../server/http.js";
import { checkAsk } from "../server/reads.js";
import { stepStream } from "../server/stream.js";

export const config = { maxDuration: 60 };

export async function POST(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  return stepStream(async (emit) => {
    emit("read");
    const asker = String(body.asker ?? "");
    const contact = String(body.contact ?? "");
    const [askerEvm, contactEvm] = [evmOf(asker), evmOf(contact)];
    if (askerEvm === contactEvm) throw new Refusal("Ask someone other than yourself.", 400, "BadQuestion");
    const seconds = Number(body.seconds);
    if (!WINDOWS.some((w) => w.seconds === seconds)) throw new Refusal("Keep it open for 15 minutes, an hour or a day.", 400, "expiry");
    const code = questionCode(askerEvm, contactEvm, seconds, saltOf(body.salt));
    await contactCanAnswer(contactEvm);
    emit("transfer");
    const askTx = await checkAskTx(String(body.askTx ?? ""), asker, contact, code);
    const expiry = BigInt(Math.floor(Date.now() / 1000) + seconds);
    const tx = await dryRunThenRelay(emit, () => checkAsk(code, askerEvm, contactEvm, expiry, askTx), "ask", [code, askerEvm, contactEvm, expiry, askTx]);
    return { code, tx: tx.hash, block: tx.block };
  });
}
