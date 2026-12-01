// Answer a question: "Yes, it's me", signed in QoreX. The server checks both halves of the signature
// against the signer's registered key, then asks the registry, whose pqcVerify decides whether the
// signer is the contact. Anyone may try; only the contact's key gets through.
import type { MessageSignature } from "@qorechain/qoresign";
import { codeOf, evmOf, verifySigned } from "../server/checks.js";
import { dryRunThenRelay, refused } from "../server/flow.js";
import { answerMessage, checkAnswer, questionOf } from "../server/reads.js";
import { stepStream } from "../server/stream.js";

export const config = { maxDuration: 60 };

export async function POST(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as { code?: unknown; signer?: unknown; signature?: MessageSignature };
  return stepStream(async (emit) => {
    emit("read");
    const code = codeOf(body.code);
    const signer = String(body.signer ?? "");
    evmOf(signer);
    const q = await questionOf(code);
    if (/^0x0{40}$/.test(q.asker)) throw refused(1, 404);
    const text = await answerMessage(code);
    emit("offchain");
    const sig = await verifySigned(signer, text, body.signature);
    const tx = await dryRunThenRelay(emit, () => checkAnswer(code, sig), "answer", [code, sig]);
    return { code, tx: tx.hash, block: tx.block };
  });
}
