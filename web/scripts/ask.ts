// Ask any account a question from an account held in a local mnemonic file, through a running server.
//   pnpm tsx scripts/ask.ts <asker.json> <contact qor1…> [seconds open: 900 | 3600 | 86400] [base]
import { StargateClient } from "@cosmjs/stargate";
import { EthNativeSigner, deriveUnifiedAccount, msg } from "@qorechain/sdk";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { CHAIN_ID, REST, RPC, askMemo, questionCode, questionPath } from "../src/lib/chain.js";
import { bech32ToHex } from "@qorechain/sdk";

const [file, contact, open = "3600", base = "http://localhost:5192"] = process.argv.slice(2);
const asker = await deriveUnifiedAccount(JSON.parse(readFileSync(file, "utf8")).mnemonic, 0);
const salt = `0x${randomBytes(32).toString("hex")}` as `0x${string}`;
const code = questionCode(asker.evm as `0x${string}`, bech32ToHex(contact) as `0x${string}`, Number(open), salt);
const a = (await (await fetch(`${REST}/cosmos/auth/v1beta1/accounts/${asker.cosmos}`)).json()) as { account: Record<string, any> };
const acc = a.account.base_account ?? a.account;
const transport = await StargateClient.connect(RPC);
const sent = await new EthNativeSigner(asker, { signMode: "hybrid", rest: REST }).signAndBroadcast(transport, {
  chainId: CHAIN_ID,
  accountNumber: BigInt(acc.account_number),
  sequence: BigInt(acc.sequence),
  fee: { amount: [{ denom: "uqor", amount: "60000" }], gas: "400000" },
  messages: [msg.bank.send({ fromAddress: asker.cosmos, toAddress: contact, amount: [{ denom: "uqor", amount: "1" }] })],
  memo: askMemo(code),
});
transport.disconnect();
const r = await fetch(`${base}/api/ask`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ salt, seconds: Number(open), asker: asker.cosmos, contact, askTx: sent.transactionHash }),
});
console.log((await r.text()).trim().split("\n").at(-1));
console.log(`${base}${questionPath(code)}`);
