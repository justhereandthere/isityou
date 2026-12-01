// End to end on the diana testnet against a running server (pnpm dev): an account held in a local
// mnemonic file asks Ada a question with a real hybrid-signed transfer, an impostor tries to answer,
// then Ada answers. Run from web/: pnpm tsx scripts/e2e.ts <asker.json> [base]
import { StargateClient } from "@cosmjs/stargate";
import { EthNativeSigner, deriveUnifiedAccount, msg } from "@qorechain/sdk";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { ADA_EVM, ADA_QOR, CHAIN_ID, REST, RPC, askMemo, questionCode } from "../src/lib/chain.js";

const [file, base = "http://localhost:5192"] = process.argv.slice(2);
const asker = await deriveUnifiedAccount(JSON.parse(readFileSync(file, "utf8")).mnemonic, 0);
const salt = `0x${randomBytes(32).toString("hex")}` as `0x${string}`;
const seconds = 900;
const code = questionCode(asker.evm as `0x${string}`, ADA_EVM, seconds, salt);

const a = (await (await fetch(`${REST}/cosmos/auth/v1beta1/accounts/${asker.cosmos}`)).json()) as { account: Record<string, any> };
const acc = a.account.base_account ?? a.account;
const transport = await StargateClient.connect(RPC);
const sent = await new EthNativeSigner(asker, { signMode: "hybrid", rest: REST }).signAndBroadcast(transport, {
  chainId: CHAIN_ID,
  accountNumber: BigInt(acc.account_number),
  sequence: BigInt(acc.sequence),
  fee: { amount: [{ denom: "uqor", amount: "60000" }], gas: "400000" },
  messages: [msg.bank.send({ fromAddress: asker.cosmos, toAddress: ADA_QOR, amount: [{ denom: "uqor", amount: "1" }] })],
  memo: askMemo(code),
});
transport.disconnect();
console.log("asked in", sent.transactionHash);

const post = async (path: string, body: object) => {
  const r = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const lines = (await r.text()).trim().split("\n").map((l) => JSON.parse(l));
  console.log(path, lines.map((l) => l.step).join(" > "), JSON.stringify(lines.at(-1)));
  return lines.at(-1);
};
await post("/api/ask", { salt, seconds, asker: asker.cosmos, contact: ADA_QOR, askTx: sent.transactionHash });
await post("/api/impostor", { code });
await post("/api/ada", { code });
await post("/api/ada", { code });
console.log(`${base}/q/${code.slice(2)}`);
