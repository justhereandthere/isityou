import type { ReactNode } from "react";
import { DEMO_VIDEO, REGISTRY, REGISTRY_QOR, RELAYER_QOR, explorerAddress } from "../lib/chain.js";
import { Mark } from "./Mark.js";

export const REPO = "https://github.com/justhereandthere/isityou";

export function Shell({ children, here }: { children: ReactNode; here?: string }) {
  const cur = (p: string) => (here === p ? { "aria-current": "page" as const } : {});
  return (
    <>
      <header className="top">
        <div className="wrap">
          <a className="brand" href="/">
            <Mark />
            Is it you?
          </a>
          <nav className="nav" aria-label="Main">
            <a href="/ask" {...cur("ask")}>Ask<span className="hide-sm"> someone</span></a>
            <a href="/ask?to=ada" {...cur("try")}>Try<span className="hide-sm"> with Ada</span></a>
            <a href="/inbox" {...cur("inbox")}>Inbox</a>
            <a href={REPO} className="hide-sm">Code</a>
          </nav>
        </div>
      </header>
      <main>{children}</main>
      <footer className="foot">
        <div className="wrap">
          <div>
            <a className="brand" href="/" style={{ fontSize: 19 }}>
              <Mark size={22} />
              Is it you?
            </a>
            <p style={{ maxWidth: 380, margin: "12px 0 0" }}>
              When a message from a friend feels off, ask their account. Only the post-quantum key it registered can answer, and QoreChain checks it.
              Built on the diana testnet for Build Before Q-Day. MIT licence.
            </p>
          </div>
          <div>
            <h4>On chain</h4>
            <ul>
              <li>
                Registry{" "}
                <a className="mono" href={explorerAddress(REGISTRY_QOR)} target="_blank" rel="noreferrer">
                  {REGISTRY}
                </a>
              </li>
              <li>
                Relayer{" "}
                <a className="mono" href={explorerAddress(RELAYER_QOR)} target="_blank" rel="noreferrer">
                  {RELAYER_QOR}
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h4>More</h4>
            <ul>
              {DEMO_VIDEO && <li><a href={DEMO_VIDEO}>Demo video</a></li>}
              <li><a href={REPO}>Source code</a></li>
              <li><a href={`${REPO}/blob/main/docs/THREAT_MODEL.md`}>Threat model</a></li>
              <li><a href="https://build.qorechain.io/p/is-it-you">Build Before Q-Day</a></li>
            </ul>
          </div>
        </div>
      </footer>
    </>
  );
}
