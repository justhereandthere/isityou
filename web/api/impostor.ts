// The impostor tries. Someone who took over the chat signs "Yes, it's me" with a real ML-DSA-87 key of
// their own. The registry's verifyAnswer (a free eth_call: pqcKeyStatus, then pqcVerify) gives its
// verdict. Nothing is written: a refused answer changes nothing on chain.
import { impostorSign } from "../server/ada.js";
import { codeOf } from "../server/checks.js";
import { refused } from "../server/flow.js";
import { answerMessage, questionOf, verifyAnswer } from "../server/reads.js";
import { stepStream } from "../server/stream.js";
import { REFUSALS } from "../src/lib/chain.js";
import { keccak256 } from "viem";

export const config = { maxDuration: 30 };

export async function POST(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as { code?: unknown };
  return stepStream(async (emit) => {
    emit("read");
    const code = codeOf(body.code);
    const q = await questionOf(code);
    if (/^0x0{40}$/.test(q.asker)) throw refused(1, 404);
    const text = await answerMessage(code);
    emit("sign");
    const { signature, publicKey } = impostorSign(text);
    emit("verify");
    const why = await verifyAnswer(code, signature);
    return { code, refusal: why, verdict: REFUSALS[why].code, keyHash: keccak256(publicKey), signatureBytes: (signature.length - 2) / 2 };
  });
}
