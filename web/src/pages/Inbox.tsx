import { useEffect, useState } from "react";
import type { Hex } from "viem";
import { ADA_EVM, questionPath, shortCode, type Verdict } from "../lib/chain.js";
import { date, short } from "../lib/format.js";
import { nameFor } from "../lib/names.js";
import { questionOf, questionsBy, questionsFor, toQor, verdictOf, type Question } from "../lib/read.js";
import { Shell } from "../ui/Shell.js";
import { useWallet } from "../ui/useWallet.js";

type Row = { code: Hex; q: Question; verdict: Verdict };

const STAMP: Record<Verdict, [string, string]> = {
  open: ["wait", "Waiting"],
  confirmed: ["yes", "Confirmed"],
  expired: ["no", "No answer"],
  missing: ["no", "Missing"],
};

async function rows(codes: readonly Hex[]): Promise<Row[]> {
  const out = await Promise.all([...codes].reverse().slice(0, 50).map(async (code) => ({ code, q: await questionOf(code), verdict: await verdictOf(code) })));
  // Open ones first, then the newest.
  return out.sort((a, b) => Number(b.verdict === "open") - Number(a.verdict === "open") || b.q.askedAt - a.q.askedAt);
}

function List({ items, side }: { items: Row[] | null; side: "for" | "by" }) {
  if (!items) return <p className="muted small">Reading the chain…</p>;
  if (!items.length)
    return <div className="empty">{side === "for" ? "Nobody has asked you anything yet." : "You haven't asked anyone yet."}</div>;
  return (
    <ul className="qlist">
      {items.map(({ code, q, verdict }) => {
        const other = side === "for" ? q.asker : q.contact;
        const label = side === "by" ? nameFor(code, q.contact, toQor(q.contact)) : q.asker.toLowerCase() === ADA_EVM.toLowerCase() ? "Ada" : null;
        const [cls, text] = STAMP[verdict];
        return (
          <li key={code}>
            <a href={questionPath(code)}>
              <span>
                <span className="code">{shortCode(code)}</span>
                <span className="small muted" style={{ display: "block", marginTop: 6 }}>
                  {side === "for" ? "from " : "to "}
                  {label ? <strong style={{ color: "var(--ink)" }}>{label}</strong> : <span className="mono">{short(toQor(other), 10, 6)}</span>} · {date(q.askedAt)}
                </span>
              </span>
              <span className={`stamp ${cls}`}>{side === "for" && verdict === "open" ? "Answer" : text}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export default function Inbox() {
  const w = useWallet();
  const [forMe, setForMe] = useState<Row[] | null>(null);
  const [byMe, setByMe] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!w.wallet) return;
    const a = w.wallet.evm;
    questionsFor(a).then(rows).then(setForMe, (e) => setErr(String(e?.message ?? e)));
    questionsBy(a).then(rows).then(setByMe, (e) => setErr(String(e?.message ?? e)));
  }, [w.wallet]);

  return (
    <Shell here="inbox">
      <section className="wrap narrow" style={{ paddingTop: 54 }}>
        <span className="eyebrow">Inbox</span>
        <h1 style={{ margin: "16px 0 18px", fontSize: "clamp(40px, 6vw, 68px)" }}>Questions, both ways.</h1>
        <p className="lede">Questions people asked your account, and the ones you asked. Straight from the registry; nothing is stored anywhere else.</p>
        {!w.wallet ? (
          <div style={{ marginTop: 24 }}>
            <button className="btn solid" onClick={w.open} disabled={w.busy}>
              {w.busy ? "Waiting for QoreX…" : "Connect QoreX"}
            </button>
            {w.problem && <div className="notice red">{w.problem.message}</div>}
          </div>
        ) : (
          <>
            <p className="mono small muted" style={{ marginTop: 18 }}>
              {w.wallet.address}
            </p>
            {err && <div className="notice red">{err}</div>}
            <h3 style={{ margin: "32px 0 14px" }}>Asked of you</h3>
            <List items={forMe} side="for" />
            <h3 style={{ margin: "36px 0 14px" }}>You asked</h3>
            <List items={byMe} side="by" />
          </>
        )}
      </section>
    </Shell>
  );
}
