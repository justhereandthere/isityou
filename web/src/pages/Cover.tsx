import { Mark } from "../ui/Mark.js";
import { Check, Cross } from "../ui/Seal.js";

/** 1600×900 cover for the fest page and social cards. Not linked. */
export default function Cover() {
  return (
    <div className="cover">
      <div className="cover-l">
        <div className="brand" style={{ fontSize: 30 }}>
          <Mark size={36} />
          Is it you?
        </div>
        <h1 style={{ fontSize: 132, margin: "54px 0 30px" }}>
          Is it <span className="hl">really</span>
          <br />
          you?
        </h1>
        <p className="lede" style={{ fontSize: 27, maxWidth: 640 }}>
          Ask the account, not the chat. Only your friend's ML-DSA-87 key can answer, and QoreChain checks it with <span className="mono">pqcVerify</span>.
        </p>
        <p className="mono" style={{ marginTop: "auto", fontSize: 17, color: "var(--muted)" }}>
          Build Before Q-Day · Quantum Pass · diana testnet
        </p>
      </div>
      <div className="cover-r">
        <div className="phone" style={{ maxWidth: 520, padding: 22 }}>
          <div className="phone-head">
            <span className="avatar ada">A</span>
            <div>
              <strong>Ada</strong>
              <small>online</small>
            </div>
          </div>
          <div className="thread" style={{ fontSize: 17 }}>
            <div className="bubble them sus" style={{ fontSize: 17 }}>
              it's me, new phone. can you send 50 QOR? it's urgent
            </div>
            <div className="bubble me" style={{ fontSize: 17 }}>
              Answer this from your account first.
            </div>
          </div>
          <div className="ticket" style={{ marginTop: 14 }}>
            <div className="ticket-head">
              <span>An impostor answers</span>
              <span className="code">4F2A·91C0·7BE3</span>
            </div>
            <div className="verdict" data-v="refused" style={{ padding: "16px 20px" }}>
              <span className="seal" style={{ width: 50, height: 50 }}>
                <Cross />
              </span>
              <div>
                <h2 style={{ fontSize: 30 }}>Not Ada.</h2>
                <p className="small">BadSignature: not the key her account registered</p>
              </div>
            </div>
          </div>
          <div className="ticket" style={{ marginTop: 12 }}>
            <div className="ticket-head">
              <span>Ada answers</span>
              <span className="code">4F2A·91C0·7BE3</span>
            </div>
            <div className="verdict" data-v="confirmed" style={{ padding: "16px 20px" }}>
              <span className="seal" style={{ width: 50, height: 50 }}>
                <Check />
              </span>
              <div>
                <h2 style={{ fontSize: 30 }}>It's really Ada.</h2>
                <p className="small">ML-DSA-87, checked on chain with pqcVerify</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
