// Ada answers. Only questions addressed to Ada's account, and only with Ada's own ML-DSA-87 key: the
// registry checks her signature exactly as it checks a signature made in QoreX.
import { ADA_EVM } from "../src/lib/chain.js";
import { adaSign } from "../server/ada.js";
import { codeOf } from "../server/checks.js";
import { dryRunThenRelay, refused } from "../server/flow.js";
import { Refusal } from "../server/http.js";
import { answerMessage, checkAnswer, questionOf } from "../server/reads.js";
import { stepStream } from "../server/stream.js";

export const config = { maxDuration: 60 };

export async function POST(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as { code?: unknown };
  return stepStream(async (emit) => {
    emit("read");
    const code = codeOf(body.code);
    const q = await questionOf(code);
    if (/^0x0{40}$/.test(q.asker)) throw refused(1, 404);
    if (q.contact.toLowerCase() !== ADA_EVM.toLowerCase()) throw new Refusal("This question is not for Ada.", 403, "NotAda");
    emit("sign");
    const sig = await adaSign(await answerMessage(code));
    const tx = await dryRunThenRelay(emit, () => checkAnswer(code, sig), "answer", [code, sig]);
    return { code, tx: tx.hash, block: tx.block };
  });
}
