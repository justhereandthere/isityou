import { useEffect, useState } from "react";
import { REGISTRY } from "../lib/chain.js";
import { counts } from "../lib/read.js";
import { Shell } from "../ui/Shell.js";

const SAMPLE = `Is it you?

Yes, it's me. I hold this account and I'm answering 0x68e5bc90e79fdb8a084b20161047939e1104950d.

Me: 0x2525648ec47b2dc75dc195ea2aa4148deefa5a42
Question: 0x4f2a91c07be3…
Registry: ${REGISTRY.toLowerCase()}`;

const REFUSED = [
  ["Whoever took over the chat signs “Yes, it's me” with a key of their own", "BadSignature"],
  ["Another friend, with a real key, answers for them", "BadSignature"],
  ["A real answer to one question, replayed on another", "BadSignature"],
  ["The relayer that records answers tries to answer itself", "BadSignature"],
  ["An answer after the question closed", "Expired"],
  ["A second answer to the same question", "AlreadyAnswered"],
  ["One transfer used to carry two questions", "AlreadyAsked"],
  ["An account with no post-quantum key, or one registered without proof", "NoKey · KeyNotProven"],
] as const;

export function Landing({ notFound }: { notFound?: boolean }) {
  const [stats, setStats] = useState<{ asked: bigint; answered: bigint } | null>(null);
  useEffect(() => {
    counts().then(setStats, () => null);
  }, []);

  return (
    <Shell>
      {notFound && (
        <div className="wrap" style={{ paddingTop: 24 }}>
          <div className="notice amber">There is no page at that address. Here is the front door.</div>
        </div>
      )}
      <section className="wrap hero">
        <div>
          <span className="eyebrow">Post-quantum caller ID · QoreChain</span>
          <h1 style={{ margin: "20px 0 22px" }}>
            Is it <span className="hl">really</span> you?
          </h1>
          <p className="lede">
            A friend's chat says it's them and asks for money. Don't ask the chat. <strong>Ask their account.</strong> Only the ML-DSA-87 key it
            registered can answer, and QoreChain checks the answer itself.
          </p>
          <div className="row" style={{ marginTop: 28 }}>
            <a className="btn solid" href="/ask">
              Ask someone
            </a>
            <a className="btn" href="/ask?to=ada">
              Try it with Ada
            </a>
          </div>
          <p className="small muted" style={{ marginTop: 18 }}>
            Testnet · QoreX · nothing to sign up for
            {stats && (
              <>
                {" "}
                · <span className="mono">{stats.asked.toString()}</span> asked, <span className="mono">{stats.answered.toString()}</span> confirmed on
                chain
              </>
            )}
          </p>
        </div>

        <div className="phone" aria-label="An example: a chat that asks for money, and the check">
          <div className="phone-head">
            <span className="avatar">T</span>
            <div>
              <strong>Tobi</strong>
              <small>online</small>
            </div>
          </div>
          <div className="thread">
            <div className="bubble them sus">
              hey it's me, new number. lost my phone yesterday
              <time>21:04</time>
            </div>
            <div className="bubble them sus">
              can you send 50 QOR to qor1x9f…e4m? need it in 10 mins, I'll pay you back tonight
              <time>21:04</time>
            </div>
            <div className="bubble me">
              One sec. Answer this from your account first.
              <time>21:05</time>
            </div>
          </div>
          <div className="ticket" style={{ marginTop: 12 }}>
            <div className="ticket-head">
              <span>Question to Tobi's account</span>
              <span className="code">4F2A·91C0·7BE3</span>
            </div>
            <div className="verdict" data-v="refused" style={{ padding: "18px 20px" }}>
              <span className="seal" style={{ width: 48, height: 48 }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
                </svg>
              </span>
              <div>
                <h2 style={{ fontSize: 26 }}>Not Tobi.</h2>
                <p className="small">An answer came, signed by a key Tobi's account never registered. pqcVerify said no.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <span className="eyebrow">How it works</span>
          <h2 style={{ margin: "16px 0 36px", maxWidth: 760 }}>The question goes to their account. The answer has to come from their key.</h2>
          <div className="grid3">
            <div className="card">
              <span className="num">1</span>
              <h3>You ask the account</h3>
              <p className="muted" style={{ marginTop: 10 }}>
                Paste your friend's qor1 address. QoreX sends them 1 uqor with the question in the memo: a hybrid-signed transfer that lands in their
                account, not in the chat someone may have taken.
              </p>
            </div>
            <div className="card">
              <span className="num">2</span>
              <h3>They answer with their key</h3>
              <p className="muted" style={{ marginTop: 10 }}>
                They open the link and sign one line in QoreX: <em>Yes, it's me.</em> QoreX signs it with ML-DSA-87, the post-quantum key their
                account registered with proof of possession.
              </p>
            </div>
            <div className="card">
              <span className="num">3</span>
              <h3>The chain decides</h3>
              <p className="muted" style={{ marginTop: 10 }}>
                The IsItYou contract finds their key with <span className="mono">pqcKeyStatus</span> and checks the answer with{" "}
                <span className="mono">pqcVerify</span>. Confirmed, or not them. Nobody can say yes on their behalf, not even our server.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 40, alignItems: "start" }}>
          <div>
            <span className="eyebrow">Why post-quantum</span>
            <h2 style={{ margin: "16px 0 20px" }}>A stolen chat can't sign. Neither can a quantum computer.</h2>
            <p className="lede" style={{ fontSize: 18 }}>
              Chat accounts and phone numbers are taken over every day, and the first thing the new owner does is ask friends for money. The honest
              check, “call them”, does not work when the number is the thing that was stolen.
            </p>
            <p className="lede" style={{ fontSize: 18 }}>
              A signature from their account works, as long as the key behind it holds. Classical keys will not hold once quantum computers can run
              Shor's algorithm. ML-DSA-87 (FIPS 204) is built to: an answer signed with it is one that neither an impostor nor a future machine can
              forge.
            </p>
          </div>
          <div>
            <p className="small muted" style={{ marginBottom: 10 }}>
              What your friend signs in QoreX. The contract writes this text itself, so it names the question, both of you and the registry: an answer
              to one question can never confirm another.
            </p>
            <pre className="signed">{SAMPLE}</pre>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <span className="eyebrow">What the registry refuses</span>
          <h2 style={{ margin: "16px 0 28px" }}>Every way to fake a yes, and what stops it</h2>
          <div className="card tablewrap" style={{ padding: "8px 20px" }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Attempt</th>
                  <th>The registry says</th>
                </tr>
              </thead>
              <tbody>
                {REFUSED.map(([what, why]) => (
                  <tr key={what}>
                    <td>{what}</td>
                    <td>
                      <span className="stamp no">{why}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="cta">
            <div>
              <h2 style={{ color: "#fff" }}>Got a minute? Ask Ada.</h2>
              <p style={{ marginTop: 16, color: "#c9d1da", fontSize: 18, maxWidth: 560 }}>
                Ada is our demo friend: a real testnet account with her own ML-DSA-87 key. Ask her a question, let an impostor try to answer for her
                first, and watch the chain tell them apart.
              </p>
            </div>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <a className="btn solid" href="/ask?to=ada">
                Ask Ada
              </a>
              <a className="btn" style={{ background: "transparent", color: "#fff" }} href="/inbox">
                My inbox
              </a>
            </div>
          </div>
        </div>
      </section>
    </Shell>
  );
}
