# Is it you? web and API

Scaffolded with `create-qorechain-dapp` (viem-wagmi template). Pages read the registry over the EVM JSON-RPC;
the API runs as Vercel Functions (`api/`), locally inside the Vite dev server.

| Route | What |
|---|---|
| `/` | Landing |
| `/ask` | Ask an account: a hybrid-signed 1 uqor transfer carries the question |
| `/ask?to=ada` | Ask Ada, the demo friend |
| `/q/<code>` | The question: its verdict, answering for the contact, the impostor and Ada for the demo |
| `/inbox` | Questions asked of you and by you |

| API | What |
|---|---|
| `POST /api/ask` | Check the asking transfer, dry-run `checkAsk`, record the question |
| `POST /api/answer` | Check the QoreX signature, dry-run `checkAnswer`, record the answer |
| `POST /api/ada` | Ada answers a question addressed to her |
| `POST /api/impostor` | A fresh key tries; `verifyAnswer` gives the verdict; nothing is written |

`pnpm dev` (port 5192), `pnpm test` (158 tests), `pnpm deploy` (prebuilt Build Output to Vercel).
