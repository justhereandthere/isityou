import { useEffect, useState } from "react";
import { ADA_QOR, WINDOWS, askMemo, questionCode, questionPath, shortCode } from "../lib/chain.js";
import { freshCode, short } from "../lib/format.js";
import { sendQor } from "../lib/qorex.js";
import { isQor, keyStatus, toEvm } from "../lib/read.js";
import { runSteps, type StepState } from "../lib/steps.js";
import { rememberAsked } from "../lib/names.js";
import { Shell } from "../ui/Shell.js";
import { Steps } from "../ui/Steps.js";
import { useWallet } from "../ui/useWallet.js";

const STEPS = [
  { id: "qorex", label: "You send the question", sub: "1 uqor to their account, hybrid-signed in QoreX; the memo carries the code" },
  { id: "transfer", label: "The transfer, checked on chain", sub: "committed, ML-DSA-87 layer verified, from you, to them, with this question's memo" },
  { id: "dryrun", label: "The registry's checks", sub: "checkAsk, a free dry run" },
  { id: "window", label: "The relayer's window", sub: "scoped to the registry alone" },
  { id: "write", label: "Recording the question", sub: "ask on IsItYou" },
];

type KeyState = { registered: boolean; proven: boolean } | "loading" | null;

export default function Ask() {
  const demo = new URLSearchParams(location.search).get("to") === "ada";
  const w = useWallet();
  const [contact, setContact] = useState(demo ? ADA_QOR : "");
  const [name, setName] = useState(demo ? "Ada" : "");
  const [win, setWin] = useState<number>(demo ? WINDOWS[0].seconds : WINDOWS[1].seconds);
  const [theirKey, setTheirKey] = useState<KeyState>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Record<string, StepState>>({});
  const [err, setErr] = useState<string | null>(null);
  // If the transfer went out but recording failed, keep it: trying again must not send a second one.
  const [pending, setPending] = useState<{ code: `0x${string}`; seconds: number; askTx: string; contact: string } | null>(null);

  const valid = isQor(contact.trim());
  const self = valid && w.wallet && contact.trim() === w.wallet.address;
  useEffect(() => {
    if (!valid) return setTheirKey(null);
    setTheirKey("loading");
    let live = true;
    keyStatus(toEvm(contact.trim()))
      .then((k) => live && setTheirKey(k), () => live && setTheirKey(null));
    return () => {
      live = false;
    };
  }, [contact, valid]);

  const myKeyOk = !!w.wallet?.key?.registered && !!w.wallet.key.proven;
  const theyCan = !!theirKey && theirKey !== "loading" && theirKey.registered && theirKey.proven;
  const ready = !!w.wallet && myKeyOk && valid && !self && theyCan && !busy;

  async function record(p: NonNullable<typeof pending>) {
    const end = await runSteps("/api/ask", { salt, seconds: p.seconds, asker: w.wallet!.address, contact: p.contact, askTx: p.askTx }, (s) =>
      setProgress({ qorex: { s: "ok", meta: p.askTx }, ...s }),
    );
    if (end.step === "done") {
      // Only now, with the question on record for this contact, does this browser remember it.
      rememberAsked(p.code, p.contact, name.trim() || undefined);
      setPending(null);
      location.href = questionPath(p.code) + (demo ? "?demo=1" : "");
      return;
    }
    setErr(String(end.error));
    setBusy(false);
  }

  async function ask() {
    if (!w.wallet || !ready) return;
    setBusy(true);
    setErr(null);
    if (pending) return record(pending);
    if (!code) return;
    const to = contact.trim();
    setProgress({ qorex: { s: "run" } });
    try {
      const res = await sendQor(w.wallet.address, to, 1n, askMemo(code));
      const p = { code, seconds: win, askTx: res.txHash, contact: to };
      setPending(p);
      await record(p);
    } catch (e) {
      setProgress({ qorex: { s: "bad" } });
      setErr(String((e as Error).message ?? e));
      setBusy(false);
    }
  }

  async function registerKey() {
    if (!w.wallet) return;
    setBusy(true);
    setErr(null);
    try {
      await sendQor(w.wallet.address, w.wallet.address, 1n, "Is it you? Registering my post-quantum key");
      await new Promise((r) => setTimeout(r, 4000));
      await w.refresh(w.wallet.address, w.wallet.native);
    } catch (e) {
      setErr(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  }

  // The code is derived from you, them, the time open and a salt drawn when the page opens (and sent only to
  // our server), so the memo shown is exactly the memo QoreX will show, and nobody who reads it on chain can
  // record it first for other people or another closing time.
  const [salt] = useState(freshCode);
  const code = pending?.code ?? (w.wallet && valid && !self ? questionCode(w.wallet.evm, toEvm(contact.trim()), win, salt) : null);
  const memoPreview = code ? askMemo(code) : "Connect QoreX and enter their address to see the memo.";

  return (
    <Shell here={demo ? "try" : "ask"}>
      <section className="wrap narrow" style={{ paddingTop: 54 }}>
        <span className="eyebrow">{demo ? "Try it with Ada" : "Ask someone"}</span>
        <h1 style={{ margin: "16px 0 18px", fontSize: "clamp(40px, 6vw, 68px)" }}>{demo ? <>Ask Ada if it's <span className="hl">really</span> her.</> : <>Ask the account, <span className="hl">not the chat.</span></>}</h1>
        <p className="lede">
          {demo ? (
            <>
              Ada is a real testnet account with her own ML-DSA-87 key, which our server holds. Ask her; on the next page, let an impostor try to answer
              for her first, then let Ada answer.
            </>
          ) : (
            <>
              Your question goes to their account as a 1 uqor transfer. It shows up in their QoreX activity whatever happened to the chat. Only the
              key their account registered can answer it.
            </>
          )}
        </p>

        <ol className="try-list">
          <li data-done={!!w.wallet} data-active="true">
            <div>
              <h3>Connect QoreX on the testnet</h3>
              {w.wallet ? (
                <p className="mono small muted" style={{ margin: 0 }}>
                  {w.wallet.address}
                </p>
              ) : (
                <>
                  <p className="small muted">
                    Switch QoreX to the testnet first: click its version number seven times, then <em>Switch to testnet (diana)</em>.
                  </p>
                  <button className="btn solid" onClick={w.open} disabled={w.busy}>
                    {w.busy ? "Waiting for QoreX…" : "Connect QoreX"}
                  </button>
                </>
              )}
              {w.problem && <div className="notice red">{w.problem.message}</div>}
              {w.wallet && !myKeyOk && (
                <div className="notice amber">
                  Your account has no ML-DSA-87 key on chain yet, so it can't send a hybrid-signed question. QoreX registers it with your first
                  transaction.
                  <div style={{ marginTop: 10 }}>
                    <button className="btn sm" onClick={registerKey} disabled={busy}>
                      Register my key (send myself 0.000001 QOR)
                    </button>
                  </div>
                </div>
              )}
            </div>
          </li>

          <li data-done={valid && !self} data-active={!!w.wallet}>
            <div>
              <h3>{demo ? "Ada's account" : "Who are you asking?"}</h3>
              <label className="field">
                <span>Their QoreChain address</span>
                <input
                  className="text"
                  value={contact}
                  onChange={(e) => {
                    setContact(e.target.value);
                    setPending(null);
                  }}
                  readOnly={demo}
                  placeholder="qor1…"
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={contact.length > 8 && (!valid || !!self)}
                />
              </label>
              {!demo && (
                <label className="field">
                  <span>
                    What do you call them? <span className="muted" style={{ fontWeight: 400 }}>Optional. Stays in this browser.</span>
                  </span>
                  <input className="text" style={{ fontFamily: "var(--body)" }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Tobi" maxLength={40} />
                </label>
              )}
              {!demo && (
                <p className="small muted" style={{ marginTop: -6 }}>
                  Use the address you already had for them: from an earlier payment, your QoreX contacts or them in person.{" "}
                  <strong style={{ color: "var(--ink)" }}>Never one the doubtful chat just sent you</strong>; an impostor can answer for their own account.
                </p>
              )}
              {self && <div className="notice red">That is your own account. Ask someone else.</div>}
              {contact.length > 8 && !valid && <div className="notice red">That is not a qor1 account address.</div>}
              {valid && !self && theirKey === "loading" && <p className="small muted">Looking up their key…</p>}
              {valid && !self && theirKey && theirKey !== "loading" && (
                theirKey.registered && theirKey.proven ? (
                  <div className="notice green">
                    <strong>They can answer.</strong> Their account has an ML-DSA-87 key on chain, registered with proof of possession.
                  </div>
                ) : (
                  <div className="notice red">
                    <strong>They can't answer yet: their account has no proven post-quantum key.</strong> Ask them, another way than the chat in
                    doubt, to send any transaction from QoreX once; that registers it. Only a key on record before the question can answer it, so
                    a key someone registers later can never say yes for them.
                  </div>
                )
              )}
            </div>
          </li>

          <li data-active={!!w.wallet && valid && !self}>
            <div>
              <h3>Send the question</h3>
              <p className="small muted">How long can they take to answer? After that, no answer counts, and the page says so.</p>
              <div className="chips" role="group" aria-label="Open for">
                {WINDOWS.map((o) => (
                  <button key={o.seconds} className="chip" aria-pressed={win === o.seconds} onClick={() => setWin(o.seconds)} disabled={!!pending}>
                    {o.label}
                  </button>
                ))}
              </div>
              <p className="small muted" style={{ margin: "16px 0 6px" }}>
                QoreX will ask you to send <strong>0.000001 QOR</strong> to {name.trim() || (valid ? short(contact.trim(), 10, 6) : "them")} with this memo:
              </p>
              <pre className="signed" style={{ fontSize: 12 }}>{memoPreview}</pre>
              <div className="row" style={{ marginTop: 18 }}>
                <button className="btn solid" onClick={ask} disabled={!ready}>
                  {busy ? "Asking…" : pending ? `Record question ${shortCode(pending.code)}` : demo ? "Ask Ada" : "Send the question"}
                </button>
              </div>
              {(busy || Object.keys(progress).length > 0) && (
                <div style={{ marginTop: 18 }}>
                  <Steps steps={STEPS} state={progress} />
                </div>
              )}
              {err && (
                <div className="notice red">
                  {err}
                  {pending && <div style={{ marginTop: 6 }}>Your transfer went through. Press the button again to record it; nothing will be sent twice.</div>}
                </div>
              )}
            </div>
          </li>
        </ol>
      </section>
    </Shell>
  );
}
