# How AI was used to build *Is it you?*

*Is it you?* was built by **Claude Code** (Anthropic's coding agent, model Claude Opus 5.5) working in the
terminal, on the live testnet and in the browser, with one human setting direction and the bar. This file is
the full record: how the work was split, how the agent worked, how its output was checked, what went wrong,
and what the agent could not do.

## At a glance

| | |
|---|---|
| Agent | Claude Code, Claude Opus 5.5, in a terminal with shell, file, browser (AppleScript into Chrome) and screen access |
| Human | Chose the idea from the agent's shortlist, set the quality bar ("no drop in quality", more than 100 tests), approved every action in the human's own QoreX wallet |
| Time | One working session on 1 December 2026, from empty scaffold to a deployed, tested, documented app |
| Code | About 4,300 lines (Solidity, TypeScript, CSS), excluding the generated ABI and the scaffold's libraries |
| Tests | 203: 37 Foundry tests (every signature real ML-DSA-87, one fuzzed) and 166 vitest tests |
| On chain | The agent deployed the registry, made and funded two accounts, registered their keys, and asked and answered real questions on diana |
| Commits | Every commit is authored by the human's account; commits the agent wrote carry a `Co-Authored-By: Claude` line |

## Who did what

| The agent | The human |
|---|---|
| Proposed the idea (answer "is it really you?" with the account's post-quantum key, not the chat) and its scope | Picked it from a shortlist, after rejecting several the agent proposed |
| Designed the contract, the asking transfer, the relayer and the demo characters (Ada and the impostor) | Set the bar: distinct design, no template look, more than 100 tests |
| Wrote `IsItYou.sol`, its tests, the server, the API, the pages, the styles, the docs | Owns the QoreX wallet the agent used for the browser tests; gave the agent its testnet password for that purpose |
| Generated and funded the relayer and Ada accounts, registered their keys, deployed | Decided which GitHub account and Vercel team the work goes to |
| Tested on the live testnet from a script, then in Chrome through the real QoreX extension | Posts the demo video on X |
| Screenshotted every page at desktop and phone widths and fixed what looked wrong | |

## How the agent worked

1. **Reuse what was already proven.** The same team had shipped two QoreChain apps (Bouncer and Allowance).
   The agent carried over the pieces that had survived real use (the step-streaming API, the prebuilt
   Vercel bundling that avoids an ESM/CommonJS crash, the ML-DSA-87 test harness, the scoped relayer window)
   and wrote everything specific to this app fresh, including a new visual identity: the brief said the
   apps must not look alike.
2. **Contract first, with real cryptography.** `IsItYou.sol` and 37 tests came before any server code. The
   tests install stand-ins for the `pqcVerify` and `pqcKeyStatus` precompiles with `vm.etch`; the
   `pqcVerify` stand-in calls a Node script through `vm.ffi` that runs real FIPS 204 ML-DSA-87 from
   `@qorechain/pqc`. A test passes only if the cryptography really holds: the impostor, another friend, a
   replay onto another question, chain or registry, a changed byte, a flipped signature bit and the relayer
   answering for itself are all refused by real verification, not by a mock that returns `false`.
3. **Make the contract write the signed text.** The text a contact signs (`answerMessage`) is built by the
   contract and read by the page, so the page, QoreX and the chain sign and check the same bytes. It names
   the asker, the contact, the question and the registry, which is what makes every replay test fail.
4. **Put the question outside the chat.** The agent's key design choice: the question travels as a 1 uqor
   hybrid-signed transfer from the asker to the contact, its memo carrying the code and the answer link. It
   lands in the contact's QoreX activity whatever happened to the chat in doubt, and it is the hybrid-signed
   transaction the Quantum Pass asks for, doing real work instead of being a token gesture.
5. **Prove it on the live chain before the browser.** `web/scripts/e2e.ts` asks Ada a real question with a
   real hybrid-signed transfer, lets the impostor try, lets Ada answer, then tries again. On the first run on
   diana: question recorded, impostor `BadSignature` from the real `pqcVerify` precompile, Ada confirmed,
   second answer `AlreadyAnswered`. Only then did the agent open Chrome.
6. **Drive the real wallet.** In Chrome the agent unlocked QoreX, connected, approved the asking transfer
   (checking the memo QoreX displayed), ran the impostor and Ada, then had Ada ask the human's own account
   and answered it through QoreX's `signArbitrary`: the human's ML-DSA-87 signature, checked on chain by
   `pqcVerify`. Every hash in the README comes from these runs.
7. **Look at it.** Headless Chrome screenshots of every page at 1440 px, inside 375 px frames, and the
   1600×900 cover; the agent read each image and fixed what it saw (below).
8. **Ship and check again.** The same end-to-end script ran against the production URL after the Vercel
   deploy; GitHub Actions runs the contract suite, the type check, the web suite and the build on every push.

## The demo video, made by the agent

- **Recording:** the agent drove the live site in Chrome while recording the screen with `ffmpeg`
  (avfoundation, cropped and scaled to 1920×1080), logging the second each action started. It asked Ada from
  QoreX, let the impostor and Ada answer, then had Ada ask the human's account and answered it in QoreX:
  every on-screen result is a real testnet transaction.
- **Retakes, for reasons it found itself:** the agent reviewed each take as a contact sheet of frames. Take
  one never scrolled (a missing semicolon in its injected helper); take two showed the macOS Dock (the
  cursor was parked at the bottom edge); take three carried a stuck Chrome tab tooltip; take four revealed a
  real bug: the memo box on the page switched to the next code while QoreX was still approving the first.
  The agent fixed the bug in the app, redeployed, and recorded take five.
- **QoreX popups:** approvals open on their own macOS space and record as black; the agent found those
  frames by brightness and composited the cropped popup over a dimmed still of the page.
- **Captions and cards:** written in HTML in the app's own typefaces, rendered by headless Chrome to
  transparent PNGs, overlaid per scene.
- **Music:** original, synthesized by the agent in Python (numpy): Fmaj9, Am7, Dm9, B♭maj7♯11 at 74 BPM,
  loudness-normalized to −23 LUFS.

## Decisions the agent made, and why

- **One question per transfer, one answer per question, a day at most.** Each limit closes a specific
  abuse (transfer reuse, answer reuse, stale confirmations) and each has a refusal code the page can explain.
- **`verifyAnswer` separate from `checkAnswer`.** It checks only the cryptography, so the impostor demo can
  ask the real precompiles for a verdict with an `eth_call` that writes nothing, and the page can tell a
  real-but-late answer from a fake one.
- **The relayer can answer for nobody.** It holds no contact's key; a test proves that whatever it signs is
  refused. Its EVM window is scoped to the registry, so a leak of its classical key reaches nothing else.
- **An honest limit, said where it matters.** A yes proves the account's key, not the face. If the chat
  supplies the address, the impostor can answer for their own account. The agent put this warning beside the
  address field, not only in the threat model.

## The AI as an independent security reviewer

On the last day the building agent did not grade its own work. It started a separate reviewer agent with
read-only access, the code and the docs, and none of the builder's conclusions. The reviewer was asked for
findings tied to a `file:line` with a concrete attack, and for at least eight attacks the code already stops.

The reviewer reported no way to forge a yes, but four ways to mislead an asker without forging anything: a code read off the chain recorded first by an attacker, a forced one-minute expiry, someone else's confirmation shown as yours, and a key registered after the question by a Q-Day attacker. The agent reproduced all four, redesigned question codes (now derived from asker, contact, time open and a secret salt), required a proven key before asking, added a 'this is not your question' warning, and redeployed. The tests rose from 195 to 203.

The full report, finding by finding, is [docs/AI_SECURITY_REVIEW.md](docs/AI_SECURITY_REVIEW.md). The loop has three steps:

1. An independent AI review.
2. The building agent reproduces each finding in the code.
3. A fix with a test, or a documented limit, then deploy and a production smoke test.

That loop is how AI was used on correctness, not only on speed.

## Bugs and flaws the agent caught

| What | How it was caught | Fix |
|---|---|---|
| Inline code names (`pqcKeyStatus`) broke mid-word | Desktop screenshot | `overflow-wrap: anywhere` instead of `break-all` |
| The header wrapped onto two lines on phones | Screenshot in a 375 px frame (the first phone screenshot was misleading: headless Chrome has a minimum width, so the agent re-shot inside an iframe) | Short nav labels below 640 px |
| The "asked in" link pointed at an EVM hash format for a native transaction | Reading the question page after the browser run | `explorerNativeTx`, with a test |
| The memo preview showed a zero-padded fake code | Comparing the page with what QoreX displayed | The code is drawn when the page opens, so the preview is the real memo |
| The memo box switched to a new code while QoreX was still approving the first | Reviewing a video take frame by frame | The code stays fixed until the question is recorded |
| The page called the contact "them" while they were reading it | Answering as the contact in the browser | "Waiting for your answer", "Confirmed: it's you" |
| The `e2e` script would not run from outside the web package (top-level await compiled to CommonJS, packages unresolvable) | Running it | Moved under `web/scripts` |
| A commit with author flags kept in a shell variable silently failed under zsh | The command's own error output | Author set in the repository's git config |
| Vercel's CLI rewrote `.env.local` while linking | The agent checked the file after the CLI said it had changed it | Verified the secrets were intact before deploying |

## What the agent could not do, or did not do

- It cannot hold the human's wallet: it used the testnet password the human gave it for the human's testnet
  account, and only on testnet.
- It did not post anything publicly in the human's name; the human posts the demo video.
- Ada's key is held by the server so that a visitor alone can try the flow. The agent labelled Ada a demo
  everywhere she appears.

## Reproduce it

```bash
cd contracts && pnpm install && pnpm run forge-std && forge test      # 37, real ML-DSA-87 via vm.ffi
cd ../web && pnpm install && pnpm test                                  # 166
pnpm dev                                                                # needs .env.local (see .env.example)
pnpm tsx scripts/e2e.ts <asker.json>                                    # the live-testnet run described above
```
