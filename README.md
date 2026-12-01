# Is it you?

[![Built on QoreChain](https://build.qorechain.io/badge/is-it-you.svg)](https://build.qorechain.io/p/is-it-you) [![ci](https://github.com/justhereandthere/isityou/actions/workflows/ci.yml/badge.svg)](https://github.com/justhereandthere/isityou/actions/workflows/ci.yml)

**Ask the account, not the chat.**

A friend's chat says it's them and asks you for money. The account may have been taken over, the number
SIM-swapped, the voice cloned. *Is it you?* sends your question to their **QoreChain account** instead, and
only the **ML-DSA-87** key that account registered can answer it. The `IsItYou` contract looks the key up
with `pqcKeyStatus` and checks the answer with `pqcVerify`: confirmed, or not them. Nobody can say yes on
their behalf, not the impostor, not our relayer, and not a future quantum computer that breaks secp256k1.

- **Live:** https://isityou-qore.vercel.app
- **Try it in a minute:** https://isityou-qore.vercel.app/ask?to=ada: ask Ada, our demo friend, let an impostor answer first, then Ada
- **Guide for judges:** [docs/TRY_IT.md](docs/TRY_IT.md)
- **Demo video (2:10):** [on X](https://x.com/mcgrodeth/status/2127769158897250708) · [download](docs/isityou-demo.mp4)
- Built for [Build Before Q-Day](https://build.qorechain.io), Quantum Pass track: [project page](https://build.qorechain.io/p/is-it-you). MIT licence.

![Is it you?](docs/cover.png)

## How it works

```
 Asker (QoreX)                          Is it you? server                     IsItYou (diana)
 ─────────────                          ─────────────────                     ───────────────
 sends the contact 1 uqor, hybrid- ──►  inspectTransaction: committed,
 signed, memo "Is it you? 4F2A·…"       ML-DSA-87 layer verified, from the
   (it lands in their QoreX activity,   asker, to the contact, this memo
    outside the chat in doubt)          checkAsk (free dry run) ───────────►  one question per code,
                                        relayer: ask(code, asker, contact,     one per transfer, ≤ 1 day
                                                     expiry, askTx) ───────►
 Contact (QoreX)
 signs "Yes, it's me…" ────────────►   QoreSign: both halves ok?
                                        checkAnswer (free dry run) ────────►  pqcKeyStatus(contact):
                                        relayer: answer(code, sig) ────────►  registered, proven
                                                                              pqcVerify(key, sig, text)
 Anyone opens /q/<code> ◄────────────── verdict(code): open · confirmed · expired
```

The text the contact signs is built by the contract itself (`answerMessage`), so the page and the chain can
never disagree on a byte. QoreX signs `"qorechain-msg-v1|qorechain-diana|" + text` (QoreSign message-signing v1):

```
Is it you?

Yes, it's me. I hold this account and I'm answering 0x68e5bc90e79fdb8a084b20161047939e1104950d.

Me: 0x2525648ec47b2dc75dc195ea2aa4148deefa5a42
Question: 0xb549c3e91d3642588cb6bb14cd31d5e12fbb55bb64b8c7c604cecf24e66a22a3
Registry: 0x0686e2e6a2e82c32305d10dd2f970e977f9d9188
```

It names the asker, the contact, the question and the registry, so an answer can confirm nothing else.

### What the registry refuses

| Attempt | Refusal |
|---|---|
| Whoever took over the chat signs "Yes, it's me" with a real ML-DSA-87 key of their own | `BadSignature` |
| Another friend, with their own real key, answers for the contact | `BadSignature` |
| A real answer to one question replayed on another, another chain or another registry | `BadSignature` |
| The relayer answers on its own | `BadSignature` |
| An answer after the question closed | `Expired` |
| A second answer | `AlreadyAnswered` |
| One transfer carrying two questions, or two questions with one code | `AlreadyAsked` |
| A contact with no ML-DSA-87 key, or one registered without proof of possession | `NoKey`, `KeyNotProven` |

The demo shows the first row live: `/api/impostor` makes a fresh ML-DSA-87 key, signs the exact text, and
asks the registry's `verifyAnswer` (an `eth_call` through the real precompiles). It says `BadSignature`.

## Quantum Pass requirements → evidence

| Requirement | Where |
|---|---|
| Built with `create-qorechain-dapp` | First commit [`2bcd749`](../../commit/2bcd749) is the untouched output of `npx create-qorechain-dapp@0.14.0 web --template viem-wagmi` and `… contracts --template foundry`; the template's `scripts/window.ts` registered the relayer's and Ada's ML-DSA-87 keys and opened the deploy window |
| Connects QoreX | `web/src/lib/qorex.ts`: `enable`, `getKey`, `signArbitrary`, `signAndBroadcast` (QoreX integrations kit) |
| Deployed on testnet | `IsItYou` `0x0686E2E6A2E82C32305d10dd2F970E977F9D9188` (`qor1q6rw9e4zaqkryvzazrwjl9cwjalemyvgqrw4kt`), deploy `0x5c706642b2608ac8f5f7de4a6dd825d3c88632524ff0ef00850e7cd68baf3211` |
| A hybrid-signed transaction | Every question is one: e.g. `5353A9BF28D22C09770DE23D74A1BC1EDECDB770432696CFAD8B70F403D7F1CD`, asked from QoreX in the browser, checked with `inspectTransaction` (tier `pqc`, ML-DSA-87 layer verified) before the registry recorded it |
| PQC checked in a contract | `pqcKeyStatus` (proof of possession required) and `pqcVerify` in `verifyAnswer`, `checkAnswer` and `answer` |

### Testnet transactions (qorechain-diana, EVM chain 9800)

| What | Hash |
|---|---|
| Registry deployment | `0x5c706642b2608ac8f5f7de4a6dd825d3c88632524ff0ef00850e7cd68baf3211` |
| Relayer and Ada funded (hybrid-signed) | `FD3809C8825099E9E12FC4F20A9DBD6FCD71C41EA29AFD1EDB0A9057984BCFAB` |
| Relayer's key registered | `CC08D1906898739F8D23E890327872F4EB6B861AAD2DD3A5C3840325F63B3BDE` |
| Ada's key registered | `2139730DF9D5D6246C94A4E1FA8618907160055D0E01F7D2A04077CEC66FE5E6` |
| First question to Ada (scripted, hybrid-signed) | `2F9002FDC6005F6E5D3D44CF337D2A643C174A5572F9F9BFD2EADB2B8BF965C2` → `ask` `0xbf3d8a82b46f54ed7ff3269fa6cc0c4800d28e752f1fe51b0b78f034fd553a11` |
| Ada's answer, checked by `pqcVerify` | `0x7412220b748e623b7870d3ed8d90b936b2955d1040b4ab10eb08ab6ef18153ec` |
| A question to Ada asked from QoreX in the browser (hybrid-signed) | `5353A9BF28D22C09770DE23D74A1BC1EDECDB770432696CFAD8B70F403D7F1CD` → `ask` `0xc9607b5e6bdf2fb44d1877f0dc316f6818b831df8246fae2a2f0c1b7616b8407` |
| An impostor's answer to it | `BadSignature` from `verifyAnswer` (an `eth_call`, nothing written) |
| Ada's answer to it | `0x0fc3fbe89f8c2d3d4182804864f44507a0d5f353dbbf690e746101c49a1b17f7` |
| Ada asks the test account (hybrid-signed) | `ED7C41131501AB621512CEEBB92D0DEFB89CE5106A1EB60641C0B3C747C4C50B` → `ask` `0x5f74ceeac98c6deaa12a09113bd4f343d50df03b22689c71192cc47230c3ca33` |
| The test account answers in QoreX (`signArbitrary`, ML-DSA-87), checked by `pqcVerify` | `0xe12214cd4d4e8d6c06711faed6f1deb73904889e52e6e39863a11e56a8977d9c` |

| Account | Address |
|---|---|
| Relayer (window scoped to the registry) | `qor1kam7xpmycw984lyegvlxrexs0n0ervry4cfu2y` |
| Ada, the demo friend | `qor1y5jkfrky0vkuwhwpjh4z4fq53hh05kjz0kypth` |
| Test account (asker and contact) | `qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40345` |

## Security in short

An independent AI security review, with what was fixed and what remains, is in
[docs/AI_SECURITY_REVIEW.md](docs/AI_SECURITY_REVIEW.md).

The full model is in [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

- **Only the contact's key can say yes.** The relayer submits and pays gas; whatever it signs, `pqcVerify` refuses.
- **A yes proves the key, not the face.** Ask the address you already had for them, never one the doubtful chat sends you. The Ask page says so beside the field.
- **No owner, no upgrade path, no database.** The registry is the record; the inbox reads it straight from chain.
- **The relayer's window is scoped** to the registry (`allowed_targets`), so a leak of its classical key reaches nothing else.

## Run it yourself

```bash
# contracts: 37 tests, every signature a real ML-DSA-87 signature (one fuzzed)
cd contracts && pnpm install && pnpm run forge-std && forge test

# web + API (the Vite dev server runs the same handlers as Vercel)
cd web && pnpm install
pnpm test                         # 166 tests
cp .env.example .env.local        # RELAYER_MNEMONIC, ADA_MNEMONIC
pnpm dev                          # http://localhost:5192
pnpm tsx scripts/e2e.ts <asker.json>   # ask Ada, impostor, Ada, on the live testnet
```

The Foundry tests install stand-ins for the precompiles with `vm.etch`. The `pqcVerify` stand-in runs a real
ML-DSA-87 verification through `vm.ffi` (the QoreChain pqc kit), so a test passes only if the cryptography holds.

## Credits

- Scaffolded with [create-qorechain-dapp](https://www.npmjs.com/package/create-qorechain-dapp) 0.14.0.
- QoreChain kits: `@qorechain/sdk`, `@qorechain/evm`, `@qorechain/qoresign`, `@qorechain/qorex-types`, `@qorechain/pqc`.
- Open source: viem, React, Vite, cosmjs-types, @cosmjs/stargate, @scure/base, Foundry, forge-std, esbuild, vitest.
- Fonts: Bricolage Grotesque, Inter and JetBrains Mono (SIL Open Font Licence, via Fontsource).
- Built with AI assistance: see [AI_USAGE.md](AI_USAGE.md).
