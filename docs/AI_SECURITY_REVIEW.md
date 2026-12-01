# AI security review

**Date:** 1 December 2026.
**Reviewer:** an independent Claude Code subagent (Claude Opus 5.5).
**Scope:** `IsItYou.sol`, every API route, the server, the frontend and the built config, read-only.

The reviewer got the code and the docs, not the builder's conclusions. It was asked whether anything could make
a user see a false "confirmed". The building agent reproduced each finding before fixing it.

**Headline:** the reviewer found no way to forge a "yes": every answer is checked on chain against the contact's
key. It did find four ways to mislead the asker without forging anything. All four are fixed.

## Findings and what was done

| ID | Severity | Finding | Status |
|---|---|---|---|
| F1 | Medium | The question code was chosen by the asker's browser and visible in the memo. Someone watching the chain could record that code first for their own accounts, answer it themselves, and the asker's page would say "It's really Tobi". | **Fixed.** The server now derives the code as `keccak256(asker, contact, time open, salt)`, where the salt is seen only by the asker's browser and the server. A code read off the chain can't be recorded for anyone else. The nickname is stored only after recording, keyed to code and contact. Covered by tests. |
| F2 | Medium | Anyone could re-submit someone's question with a one-minute expiry. | **Fixed** by the same change: the time open is part of the code, and the server sets the closing time itself. |
| F3 | Medium | A real confirmation from someone else's question showed the same green verdict to anyone the link was sent to. | **Fixed.** Unless the viewer asked the question (this browser recorded it, or the connected wallet is the asker), the page says "This is not your question… it proves nothing to you". |
| F4 | Medium | A contact with no key could be asked. Someone holding only their classical key (Q-Day) could then register a key of their own and answer. | **Fixed.** The server records a question only if the contact's ML-DSA-87 key is already registered and proven. The Ask page explains why it refuses. Covered by tests. |
| F5 | Low | No rate limits: the Ada loop and parallel calls spend relayer gas. | Documented (testnet). |
| F6 | Low | An inbox can be flooded with questions; `questionsFor` is unbounded. | Documented; QoreX activity still carries the real memo. |
| F7 | Low | Internal error text was returned to callers. | **Fixed.** |
| F8 | Info | Chain separation relies on the constructor's chain-id string. | Noted; deployed with `qorechain-diana`. |
| F9 | Info | An unused REST proxy route. | **Removed.** |

## What the reviewer confirmed holds (19 attacks; selection)

- **Wrong key:** an impostor's key is never used, because the key comes from `pqcKeyStatus(contact)`.
- **Replay:** an answer can't be replayed across questions or registries.
- **Answers:** a second or late answer is refused.
- **Direct writes:** only the relayer can call `ask` or `answer`.
- **Transfers:** a transfer can't be reused for a second question; a classical-only or misdirected transfer is refused.
- **Ada:** she can't be used to answer someone else's question.
- **Secrets:** none reach the client bundle.

## Result

Tests went from 195 to 203 (37 contract, 166 web). The fixes were deployed to https://isityou-qore.vercel.app and
proven again on the live testnet: question recorded, impostor `BadSignature`, Ada confirmed, second answer refused.
