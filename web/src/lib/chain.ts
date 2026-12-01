// What the page and the server agree on. No secrets: this file is shipped to the browser.
import { encodePacked, keccak256, type Hex } from "viem";

export const CHAIN_ID = "qorechain-diana";
export const EVM_RPC = "https://evm-testnet.qore.host";
export const REST = "https://api-testnet.qore.host";
export const RPC = "https://rpc-testnet.qore.host";

/** The IsItYou registry on the diana testnet, in both encodings. */
export const REGISTRY = "0x0686E2E6A2E82C32305d10dd2F970E977F9D9188" as const;
export const REGISTRY_QOR = "qor1q6rw9e4zaqkryvzazrwjl9cwjalemyvgqrw4kt";
export const REGISTRY_DEPLOY_TX = "0x5c706642b2608ac8f5f7de4a6dd825d3c88632524ff0ef00850e7cd68baf3211";
/** The relayer: records questions and answers and pays the gas. It can answer for nobody. */
export const RELAYER_EVM = "0xB777e30764C38a7AfC99433e61E4D07CdF91B064" as const;
export const RELAYER_QOR = "qor1kam7xpmycw984lyegvlxrexs0n0ervry4cfu2y";
/** Ada, the demo friend: a real account with her own ML-DSA-87 key, held by the server. */
export const ADA_QOR = "qor1y5jkfrky0vkuwhwpjh4z4fq53hh05kjz0kypth";
export const ADA_EVM = "0x2525648eC47b2dC75DC195Ea2AA4148DEeFA5A42" as const;

export const PQC_VERIFY = "0x0000000000000000000000000000000000000a01" as const;
export const PQC_STATUS = "0x0000000000000000000000000000000000000a02" as const;

/** How long a question stays open. The registry allows a day at most. */
export const WINDOWS = [
  { label: "15 minutes", seconds: 15 * 60 },
  { label: "1 hour", seconds: 60 * 60 },
  { label: "1 day", seconds: 24 * 60 * 60 },
] as const;
export const MAX_OPEN = 24 * 60 * 60;

/**
 * A question's code is derived, not chosen: keccak256(asker, contact, seconds open, salt). The salt is 32 random
 * bytes only the asker's browser and the server see; the memo carries just the code. So a code read off the
 * chain cannot be recorded first by someone else, for other people or with another closing time.
 */
export const questionCode = (asker: Hex, contact: Hex, seconds: number, salt: Hex): Hex =>
  keccak256(encodePacked(["address", "address", "uint32", "bytes32"], [asker, contact, seconds, salt]));

/** A question code is 32 bytes; people see its first 6 bytes as three groups, like "4f2a·91c0·7be3". */
export const shortCode = (code: string) => {
  const h = code.replace(/^0x/, "").slice(0, 12).toUpperCase();
  return `${h.slice(0, 4)}·${h.slice(4, 8)}·${h.slice(8, 12)}`;
};
/**
 * The memo of the 1 uqor transfer that asks the question. It travels to the contact on chain, so it
 * shows up in their QoreX activity whatever happened to the chat they were impersonated in.
 */
export const askMemo = (code: string) => `Is it you? ${shortCode(code)} · answer at ${SITE_HOST}${questionPath(code)}`;

export const SITE_HOST = "isityou-qore.vercel.app";

/** The page that shows a question's verdict and lets the contact answer. */
export const questionPath = (code: string) => `/q/${code.replace(/^0x/, "").toLowerCase()}`;

export const explorerTx = (hash: string) =>
  `https://explore.qore.network/tx/${hash.startsWith("0x") && hash.length === 66 && !/[A-F]/.test(hash) ? hash : hash.replace(/^0x/, "").toUpperCase()}?network=testnet`;
/** A native (Cosmos-lane) transaction: the explorer wants the hash uppercase, without 0x. */
export const explorerNativeTx = (hash: string) => `https://explore.qore.network/tx/${hash.replace(/^0x/, "").toUpperCase()}?network=testnet`;
export const explorerAddress = (addr: string) => `https://explore.qore.network/address/${addr}?network=testnet`;

/** IsItYou.Refusal, in words. Index = enum value. */
export const REFUSALS = [
  { code: "None", title: "Accepted", detail: "Every check passed." },
  { code: "NoQuestion", title: "No such question", detail: "Nothing was asked with this code. Check the link." },
  { code: "Expired", title: "Too late", detail: "The question closed before it was answered. Ask again if you still need to know." },
  { code: "AlreadyAnswered", title: "Already answered", detail: "This question has its answer. Each question is answered once." },
  { code: "AlreadyAsked", title: "Already asked", detail: "A question with this code, or carried by this transfer, is already on record." },
  { code: "BadQuestion", title: "Not a question we can ask", detail: "Ask someone other than yourself, and keep it open for a day at most." },
  { code: "NoKey", title: "No post-quantum key on chain", detail: "The account has not registered an ML-DSA-87 key. QoreX registers it with the account's first transaction." },
  { code: "KeyNotProven", title: "Key registered without proof", detail: "The ML-DSA-87 key was registered without a proof of possession." },
  { code: "BadSignature", title: "Not them", detail: "pqcVerify refused it: the answer was not signed by the key this account registered." },
] as const;

/** IsItYou.verdict(code). */
export const VERDICTS = ["open", "confirmed", "expired", "missing"] as const;
export type Verdict = (typeof VERDICTS)[number];

/** The 2:10 demo, as posted on X. */
export const DEMO_VIDEO = "https://x.com/mcgrodeth/status/2127769158897250708";
