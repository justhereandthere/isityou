# Is it you? threat model

What *Is it you?* establishes: **a confirmed question was answered with the ML-DSA-87 key that the contact's
QoreChain account registered with proof of possession, before the question closed.** Nothing more: it proves
the account's key, not the person's face.

## Parties

| Party | Holds | Trusted for |
|---|---|---|
| Asker | QoreX account (secp256k1 + ML-DSA-87) | Knowing the contact's real address |
| Contact | QoreX account (secp256k1 + ML-DSA-87) | Their own answer |
| Impostor | The contact's chat, phone number or voice; any keys of their own | Nothing |
| Relayer | An eth-native account with its own ML-DSA-87 key | Recording questions and answers; paying gas |
| IsItYou | Questions, verdicts, used transfers | Every answer check |
| QoreChain | `pqcKeyStatus`, `pqcVerify`, the key registry | Key registration and signature verification |

## Attacks

| # | Attack | Result | Why |
|---|---|---|---|
| 1 | The impostor answers with an ML-DSA-87 key of their own | Refused, `BadSignature` | `pqcVerify` runs against the key `pqcKeyStatus` returns for the contact's address, not a key the answer supplies. |
| 2 | Q-Day: the impostor recovers the contact's secp256k1 key | Refused, `BadSignature` | The answer is only the ML-DSA-87 signature; the classical key plays no part in it. |
| 3 | Another real account answers for the contact | Refused, `BadSignature` | Same as 1. |
| 4 | Replay a real answer onto another question, chain or registry | Refused, `BadSignature` | The signed text names the code, asker, contact and registry, and carries the chain id prefix. |
| 5 | The relayer answers by itself | Refused, `BadSignature` | It holds no contact's ML-DSA-87 key. |
| 6 | A late answer, or a second one | Refused, `Expired`, `AlreadyAnswered` | `checkAnswer` and `answer` check `expiry` and `answeredAt`. |
| 7 | One transfer reused for two questions, or a code reused | Refused, `AlreadyAsked` | `askTxUsed[tx]` and the code's record. |
| 8 | The impostor sends the asker *their own* address and says "ask me here" | **Not prevented** | They would truthfully answer for their own account. The Ask page tells people to use an address they already had; this is the one thing the asker must get right. |
| 9 | The contact's whole wallet is stolen (seed phrase) | Not prevented | The thief then holds the contact's ML-DSA-87 key, as they hold the contact's money. |
| 10 | A compromised relayer records a question with a false asker | Misattribution, no false yes | The registry cannot read native memos; the server checks the transfer. The contact would see the asker named in the text QoreX shows before they sign, and a yes still needs the contact's key. |
| 11 | The relayer refuses service | Possible | Censorship, never forgery. Anyone can deploy the open contract with their own relayer. |
| 12 | The relayer's secp256k1 key leaks | Contained | Its EVM window is scoped to the registry with a small cap; everything it can submit is checked by the registry. |
| 13 | Q-Day on a contact with no key yet: register a key of one's own, then answer | Refused before asking | The server records a question only if the contact's ML-DSA-87 key is already registered and proven, so no key added later answers it (AI review F4). |
| 14 | Read a code off the chain and record it first, for other people or with another expiry | Refused | The code is `keccak256(asker, contact, time open, salt)`; the salt is seen only by the asker's browser and the server (F1, F2). |
| 15 | Send someone a link to a real confirmation of a question *they* did not ask | Warned | Unless the viewer asked it, the page says it proves nothing to them and offers to ask their own (F3). |

## Privacy

A question is public on chain: asker, contact, times and the asking transfer (whose memo carries the code
and link). The nickname an asker types stays in their browser. Nothing else is stored anywhere.

## Known limits

- Testnet only: `pqcVerify` and `pqcKeyStatus` are not active on mainnet yet.
- Ada's ML-DSA-87 key is held by the server so visitors can try the flow alone. Ada is a demo, not a person.
- No per-IP rate limit on the API; an inbox can be flooded with questions (F5, F6). Testnet QOR only.
- The impostor's tries are `eth_call`s and are not stored (a refused answer would store nothing anyway).
