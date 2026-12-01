// Record a question. The asker has already sent the contact 1 uqor from QoreX (hybrid-signed) with the
// question's memo; the server checks that transfer on chain, then the relayer records the question.
import { checkAskTx, codeOf, evmOf, expiryOf } from "../server/checks.js";
import { dryRunThenRelay } from "../server/flow.js";
import { Refusal } from "../server/http.js";
import { checkAsk } from "../server/reads.js";
import { stepStream } from "../server/stream.js";

export const config = { maxDuration: 60 };

export async function POST(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  return stepStream(async (emit) => {
    emit("read");
    const code = codeOf(body.code);
    const asker = String(body.asker ?? "");
    const contact = String(body.contact ?? "");
    const [askerEvm, contactEvm] = [evmOf(asker), evmOf(contact)];
    if (askerEvm === contactEvm) throw new Refusal("Ask someone other than yourself.", 400, "BadQuestion");
    const expiry = expiryOf(body.expiry);
    emit("transfer");
    const askTx = await checkAskTx(String(body.askTx ?? ""), asker, contact, code);
    const tx = await dryRunThenRelay(emit, () => checkAsk(code, askerEvm, contactEvm, expiry, askTx), "ask", [code, askerEvm, contactEvm, expiry, askTx]);
    return { code, tx: tx.hash, block: tx.block };
  });
}
