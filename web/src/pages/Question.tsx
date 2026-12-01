import { useCallback, useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import { ADA_EVM, REFUSALS, askMemo, explorerNativeTx, explorerTx, shortCode, type Verdict } from "../lib/chain.js";
import { date, short, until } from "../lib/format.js";
import { askedHere, nameFor } from "../lib/names.js";
import { signText } from "../lib/qorex.js";
import { answerMessage, findAnswerTx, loadQuestion, toQor, type Question as Q } from "../lib/read.js";
import { runSteps, type StepState } from "../lib/steps.js";
import { Check, Clock, Cross, Question as QMark } from "../ui/Seal.js";
import { Shell } from "../ui/Shell.js";
import { Steps } from "../ui/Steps.js";
import { useWallet } from "../ui/useWallet.js";

const ANSWER_STEPS = [
  { id: "qorex", label: "You sign “Yes, it's me”", sub: "in QoreX: ML-DSA-87 with secp256k1" },
  { id: "offchain", label: "Both halves checked", sub: "QoreSign, against the key your account registered" },
  { id: "dryrun", label: "The registry's checks", sub: "pqcKeyStatus, then pqcVerify, in a free dry run" },
  { id: "window", label: "The relayer's window", sub: "scoped to the registry alone" },
  { id: "write", label: "Recording your answer", sub: "answer on IsItYou" },
];
const ADA_STEPS = [
  { id: "sign", label: "Ada signs “Yes, it's me”", sub: "with her own ML-DSA-87 key, as QoreX would" },
  { id: "dryrun", label: "The registry's checks", sub: "pqcKeyStatus, then pqcVerify" },
  { id: "window", label: "The relayer's window", sub: "scoped to the registry alone" },
  { id: "write", label: "Recording her answer", sub: "answer on IsItYou" },
];
const IMPOSTOR_STEPS = [
  { id: "sign", label: "The impostor signs “Yes, it's me”", sub: "a real ML-DSA-87 signature, from a key of their own" },
  { id: "verify", label: "The registry checks it", sub: "verifyAnswer: pqcKeyStatus, then pqcVerify" },
];

type Attempt = { who: string; ok: boolean; detail: string; tx?: string };
type Loaded = Awaited<ReturnType<typeof loadQuestion>>;

export default function Question({ hex }: { hex: string }) {
  const code = `0x${hex.toLowerCase()}` as Hex;
  const w = useWallet();
  const [data, setData] = useState<Loaded | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [answerTx, setAnswerTx] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "me" | "ada" | "impostor">(null);
  const [progress, setProgress] = useState<Record<string, StepState>>({});
  const [steps, setSteps] = useState(ANSWER_STEPS);
  const [err, setErr] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now() / 1000);
  const verdictRef = useRef<Verdict | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await loadQuestion(code);
      setData(d);
      setLoadErr(null);
      verdictRef.current = d.verdict;
      if (d.verdict === "confirmed") findAnswerTx(code).then((t) => t && setAnswerTx(t), () => null);
    } catch (e) {
      setLoadErr(String((e as Error).message ?? e));
    }
  }, [code]);

  useEffect(() => {
    load();
    answerMessage(code).then(setText, () => null);
    const poll = setInterval(() => verdictRef.current === "open" && load(), 5000);
    const clock = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [code, load]);

  const q: Q | null = data?.q ?? null;
  // The chain's verdict, made live: an open question whose time ran out reads as expired at once.
  const verdict: Verdict | undefined = data ? (data.verdict === "open" && q && now > Number(q.expiry) ? "expired" : data.verdict) : undefined;
  const isAda = !!q && q.contact.toLowerCase() === ADA_EVM.toLowerCase();
  const name = q ? nameFor(code, q.contact, toQor(q.contact)) : null;
  // A confirmation answers the question it was asked with, by whoever asked it. Someone shown a link to
  // somebody else's question (by the very chat they doubt, say) must not read it as an answer to theirs.
  const mine = !!q && (askedHere(code, q.contact, toQor(q.contact)) || (!!w.wallet && w.wallet.evm.toLowerCase() === q.asker.toLowerCase()));
  const them = name ?? (q ? short(toQor(q.contact), 10, 6) : "them");
  const iAmContact = !!w.wallet && !!q && w.wallet.evm.toLowerCase() === q.contact.toLowerCase();
  const iAmAsker = !!w.wallet && !!q && w.wallet.evm.toLowerCase() === q.asker.toLowerCase();
  const link = typeof location !== "undefined" ? location.origin + location.pathname : "";

  async function answerMine() {
    if (!w.wallet || !text) return;
    setSteps(ANSWER_STEPS);
    setBusy("me");
    setErr(null);
    setProgress({ qorex: { s: "run" } });
    try {
      const signature = await signText(w.wallet.native, w.wallet.address, text);
      const end = await runSteps("/api/answer", { code, signer: w.wallet.address, signature }, (s) => setProgress({ qorex: { s: "ok" }, ...s }));
      const who = iAmContact ? "You, from the account asked" : `You, as ${short(w.wallet.address, 10, 6)}`;
      if (end.step === "done") {
        setAttempts((a) => [{ who, ok: true, detail: "pqcVerify: yes. Recorded on chain.", tx: String(end.tx) }, ...a]);
        setAnswerTx(String(end.tx));
        await load();
      } else {
        setAttempts((a) => [{ who, ok: false, detail: String(end.error) }, ...a]);
        setErr(String(end.error));
      }
    } catch (e) {
      setProgress({ qorex: { s: "bad" } });
      setErr(String((e as Error).message ?? e));
    } finally {
      setBusy(null);
    }
  }

  async function adaAnswers() {
    setSteps(ADA_STEPS);
    setBusy("ada");
    setErr(null);
    setProgress({});
    const end = await runSteps("/api/ada", { code }, setProgress);
    if (end.step === "done") {
      setAttempts((a) => [{ who: "Ada, with her own key", ok: true, detail: "pqcVerify: yes. Recorded on chain.", tx: String(end.tx) }, ...a]);
      setAnswerTx(String(end.tx));
      await load();
    } else {
      setAttempts((a) => [{ who: "Ada", ok: false, detail: String(end.error) }, ...a]);
      setErr(String(end.error));
    }
    setBusy(null);
  }

  async function impostorTries() {
    setSteps(IMPOSTOR_STEPS);
    setBusy("impostor");
    setErr(null);
    setProgress({});
    const end = await runSteps("/api/impostor", { code }, setProgress);
    if (end.step === "done") {
      const r = REFUSALS[Number(end.refusal)] ?? REFUSALS[8];
      const ok = Number(end.refusal) === 0;
      setAttempts((a) => [
        {
          who: `Impostor, key ${short(String(end.keyHash), 8, 4)}`,
          ok,
          detail: ok ? "Accepted. This should never happen." : `${r.code}: ${r.detail} Nothing was recorded.`,
        },
        ...a,
      ]);
      setProgress((p) => ({ ...p, verify: { s: ok ? "ok" : "bad" } }));
    } else setErr(String(end.error));
    setBusy(null);
  }

  function copy() {
    navigator.clipboard?.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }

  if (loadErr && !data) {
    return (
      <Shell>
        <section className="wrap narrow" style={{ paddingTop: 54 }}>
          <div className="notice red">Could not read the chain: {loadErr}</div>
          <button className="btn" style={{ marginTop: 16 }} onClick={load}>
            Try again
          </button>
        </section>
      </Shell>
    );
  }

  return (
    <Shell here={isAda ? "try" : undefined}>
      <section className="wrap narrow" style={{ paddingTop: 44 }}>
        <div className="ticket">
          <div className="ticket-head">
            <span>{q ? (iAmContact ? "Question to you" : `Question to ${name ?? "their account"}`) : "Question"}</span>
            <span className="code">{shortCode(code)}</span>
          </div>

          {!data ? (
            <div className="verdict" data-v="open">
              <span className="seal">
                <Clock />
              </span>
              <div>
                <h2>Reading the chain…</h2>
              </div>
            </div>
          ) : verdict === "missing" ? (
            <div className="verdict" data-v="refused">
              <span className="seal">
                <QMark />
              </span>
              <div>
                <h2>No such question.</h2>
                <p>Nothing was asked with this code on the registry. Check that the link is complete.</p>
              </div>
            </div>
          ) : verdict === "confirmed" ? (
            <div className="verdict" data-v="confirmed">
              <span className="seal">
                <Check />
              </span>
              <div>
                <h2>{iAmContact ? "Confirmed: it's you." : `It's really ${name ?? "them"}.`}</h2>
                <p>
                  Answered {date(q!.answeredAt)} with the ML-DSA-87 key {name ? `${name}'s` : "their"} account registered. The registry checked it with
                  pqcVerify.
                </p>
              </div>
            </div>
          ) : verdict === "expired" ? (
            <div className="verdict" data-v="expired">
              <span className="seal">
                <Cross />
              </span>
              <div>
                <h2>No answer from {name ?? "their key"}.</h2>
                <p>
                  The question closed {date(Number(q!.expiry))} and their key never answered. Until it does, treat the chat as not them, and send
                  nothing.
                </p>
              </div>
            </div>
          ) : (
            <div className="verdict" data-v="open">
              <span className="seal">
                <Clock />
              </span>
              <div>
                <h2>{iAmContact ? "Waiting for your answer." : `Waiting for ${name ?? "their key"}.`}</h2>
                <p>
                  Only the key {name ? `${name}'s` : "their"} account registered can answer. Closes {until(Number(q!.expiry), now)}.
                </p>
              </div>
            </div>
          )}

          {q && !mine && !isAda && verdict !== "missing" && (
            <div className="notice amber" style={{ margin: "0 24px 18px" }}>
              <strong>This is not your question.</strong> It was asked by{" "}
              <span className="mono">{short(toQor(q.asker), 10, 6)}</span> on {date(q.askedAt)}
              {verdict === "confirmed" ? <>, and the answer proves only that the key answered <em>them</em>.</> : "."} If someone sent you this link to
              prove who they are, it proves nothing to you: <a href="/ask">ask your own question</a>.
            </div>
          )}

          {q && (
            <>
              <div className="ticket-perf" />
              <div className="ticket-body">
                <dl className="who">
                  <dt>Asked by</dt>
                  <dd className="mono">
                    {toQor(q.asker)}
                    {iAmAsker && <span className="muted"> (you)</span>}
                  </dd>
                  <dt>To</dt>
                  <dd className="mono">
                    {toQor(q.contact)}
                    {iAmContact && <span className="muted"> (you)</span>}
                  </dd>
                  <dt>Asked</dt>
                  <dd>{date(q.askedAt)}</dd>
                  <dt>Closes</dt>
                  <dd>{date(Number(q.expiry))}</dd>
                  <dt>Their key</dt>
                  <dd>
                    {data?.key
                      ? data.key.registered
                        ? `ML-DSA-87, ${data.key.bytes.toLocaleString("en-US")} bytes${data.key.proven ? ", proof of possession on record" : ", NOT proven"}`
                        : "none registered yet"
                      : "…"}
                  </dd>
                  <dt>Asked in</dt>
                  <dd>
                    <a className="mono" href={explorerNativeTx(q.askTx)} target="_blank" rel="noreferrer">
                      {short(q.askTx.slice(2).toUpperCase(), 10, 8)}
                    </a>{" "}
                    <span className="muted small">hybrid-signed transfer</span>
                  </dd>
                  {verdict === "confirmed" && (
                    <>
                      <dt>Answered in</dt>
                      <dd>
                        {answerTx ? (
                          <a className="mono" href={explorerTx(answerTx)} target="_blank" rel="noreferrer">
                            {short(answerTx, 12, 8)}
                          </a>
                        ) : (
                          <span className="muted">{date(q.answeredAt)}</span>
                        )}
                      </dd>
                      <dt>Answering key</dt>
                      <dd className="mono">{short(q.keyHash, 14, 10)} <span className="muted small">(keccak256)</span></dd>
                    </>
                  )}
                </dl>
              </div>
            </>
          )}
        </div>

        {q && verdict === "open" && isAda && (
          <div className="card" style={{ marginTop: 18 }}>
            <span className="eyebrow">Demo</span>
            <h3 style={{ margin: "10px 0 8px" }}>Someone took over Ada's chat. Who answers first?</h3>
            <p className="small muted">
              The impostor has a real ML-DSA-87 key, just not the one Ada's account registered. Ada has hers. Both sign the same text below.
            </p>
            <div className="row">
              <button className="btn no" onClick={impostorTries} disabled={!!busy}>
                {busy === "impostor" ? "The impostor is signing…" : "An impostor answers"}
              </button>
              <button className="btn yes" onClick={adaAnswers} disabled={!!busy}>
                {busy === "ada" ? "Ada is answering…" : "Ada answers"}
              </button>
            </div>
          </div>
        )}

        {q && verdict === "open" && !isAda && (
          <div className="card" style={{ marginTop: 18 }}>
            {!w.wallet ? (
              <>
                <h3 style={{ marginBottom: 8 }}>Is this question for you?</h3>
                <p className="small muted">Connect the QoreX account it was sent to and answer with one signature.</p>
                <button className="btn solid" onClick={w.open} disabled={w.busy}>
                  {w.busy ? "Waiting for QoreX…" : "Connect QoreX"}
                </button>
                {w.problem && <div className="notice red">{w.problem.message}</div>}
              </>
            ) : iAmContact ? (
              <>
                <h3 style={{ marginBottom: 8 }}>{q.asker.toLowerCase() === ADA_EVM.toLowerCase() ? "Ada" : short(toQor(q.asker), 10, 6)} is asking if it's really you.</h3>
                <p className="small muted">
                  If someone has been messaging them as you, this is how they'll know. Sign the text below in QoreX. Your ML-DSA-87 key signs it, and the
                  registry checks it on chain.
                </p>
                <button className="btn yes" onClick={answerMine} disabled={!!busy || !text}>
                  {busy === "me" ? "Answering…" : "Yes, it's me. Sign in QoreX"}
                </button>
              </>
            ) : (
              <>
                <h3 style={{ marginBottom: 8 }}>This question is not for your account.</h3>
                <p className="small muted">
                  You're connected as <span className="mono">{short(w.wallet.address, 10, 6)}</span>; only{" "}
                  <span className="mono">{short(toQor(q.contact), 10, 6)}</span> can answer. Try anyway and the registry checks your signature against
                  their key.
                </p>
                <button className="btn no" onClick={answerMine} disabled={!!busy || !text}>
                  {busy === "me" ? "Trying…" : "Try to answer anyway"}
                </button>
              </>
            )}
          </div>
        )}

        {(busy || Object.keys(progress).length > 0) && (
          <div className="card" style={{ marginTop: 18 }}>
            <Steps steps={steps} state={progress} />
          </div>
        )}
        {err && <div className="notice red">{err}</div>}

        {attempts.length > 0 && (
          <div style={{ marginTop: 24 }}>
            <h3 style={{ marginBottom: 12 }}>Answers tried on this page</h3>
            <ul className="attempts">
              {attempts.map((a, i) => (
                <li key={attempts.length - i} data-ok={a.ok}>
                  <span className={`stamp tilt ${a.ok ? "yes" : "no"}`}>{a.ok ? "Accepted" : "Refused"}</span>
                  <div>
                    <strong>{a.who}</strong>
                    <div className="small" style={{ color: "var(--ink-2)" }}>
                      {a.detail}
                    </div>
                  </div>
                  {a.tx ? (
                    <a className="mono small" href={explorerTx(a.tx)} target="_blank" rel="noreferrer">
                      {short(a.tx, 8, 4)}
                    </a>
                  ) : (
                    <span />
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {q && verdict === "open" && !isAda && !iAmContact && (
          <div className="card" style={{ marginTop: 18 }}>
            <h3 style={{ marginBottom: 8 }}>Get it to {name ?? "them"}</h3>
            <p className="small muted">
              The question is already in their account: a 0.000001 QOR transfer from you, with this memo, shows in their QoreX activity. You can also send
              them the link, any way but the chat you doubt.
            </p>
            <pre className="signed" style={{ fontSize: 12, marginBottom: 14 }}>{askMemo(code)}</pre>
            <div className="row">
              <button className="btn sm" onClick={copy}>
                {copied ? "Copied" : "Copy the link"}
              </button>
            </div>
          </div>
        )}

        {text && q && (
          <details className="card" style={{ marginTop: 18 }} open={iAmContact && verdict === "open"}>
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>The exact text an answer signs</summary>
            <p className="small muted" style={{ margin: "12px 0 10px" }}>
              Built by the registry itself (<span className="mono">answerMessage</span>). QoreX signs{" "}
              <span className="mono">qorechain-msg-v1|qorechain-diana|</span> followed by it.
            </p>
            <pre className="signed">{text}</pre>
          </details>
        )}

        {verdict && verdict !== "open" && (
          <div className="row" style={{ marginTop: 24 }}>
            <a className="btn solid" href={isAda ? "/ask?to=ada" : "/ask"}>
              Ask {isAda ? "Ada" : "someone"} again
            </a>
            <a className="btn" href="/inbox">
              My inbox
            </a>
          </div>
        )}
      </section>
    </Shell>
  );
}
