import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ADA_EVM,
  ADA_QOR,
  MAX_OPEN,
  REFUSALS,
  REGISTRY,
  REGISTRY_QOR,
  RELAYER_EVM,
  RELAYER_QOR,
  SITE_HOST,
  VERDICTS,
  WINDOWS,
  askMemo,
  explorerAddress,
  explorerTx,
  questionPath,
  shortCode,
} from "../src/lib/chain.js";
import { abi } from "../src/lib/abi.js";
import { isQor, toEvm, toQor } from "../src/lib/read.js";

const sol = readFileSync(new URL("../../contracts/src/IsItYou.sol", import.meta.url), "utf8");
const CODE = "0x4f2a91c07be3d0c1b2a3948576a6b7c8d9e0f1a2b3c4d5e6f708192a3b4c5d6e";

describe("refusals", () => {
  it("match IsItYou.Refusal one for one, in order", () => {
    const body = sol.match(/enum Refusal \{([\s\S]*?)\}/)![1];
    const names = body.split("\n").map((l) => l.replace(/\/\/.*$/, "").trim().replace(/,$/, "")).filter(Boolean);
    expect(REFUSALS.map((r) => r.code)).toEqual(names);
  });
  it.each(REFUSALS.map((r) => [r.code, r]))("%s explains itself", (_c, r) => {
    expect(r.title.length).toBeGreaterThan(5);
    expect(r.detail.endsWith(".")).toBe(true);
  });
  it("BadSignature says plainly it is not them", () => {
    expect(REFUSALS[8]).toMatchObject({ code: "BadSignature", title: "Not them" });
  });
});

describe("verdicts", () => {
  it("follow IsItYou.verdict: 0 open, 1 confirmed, 2 expired, 3 missing", () => {
    expect(sol).toContain("0 open, 1 confirmed, 2 expired unanswered, 3 no such question");
    expect(VERDICTS).toEqual(["open", "confirmed", "expired", "missing"]);
  });
});

describe("time windows", () => {
  it("are the registry's MAX_OPEN at most", () => {
    expect(sol).toContain("MAX_OPEN = 1 days");
    expect(MAX_OPEN).toBe(86400);
    for (const w of WINDOWS) expect(w.seconds).toBeLessThanOrEqual(MAX_OPEN);
  });
  it("are offered shortest first", () => {
    const s = WINDOWS.map((w) => w.seconds);
    expect([...s].sort((a, b) => a - b)).toEqual(s);
  });
});

describe("codes and memos", () => {
  it("show a code as three groups of four", () => {
    expect(shortCode(CODE)).toBe("4F2A·91C0·7BE3");
    expect(shortCode(CODE.slice(2))).toBe("4F2A·91C0·7BE3");
  });
  it("link a question by its full code, lowercase, without 0x", () => {
    expect(questionPath(CODE)).toBe(`/q/${CODE.slice(2)}`);
    expect(questionPath(CODE.toUpperCase().replace("0X", "0x"))).toBe(`/q/${CODE.slice(2)}`);
  });
  it("carry the code and the answer link in the memo", () => {
    expect(askMemo(CODE)).toBe(`Is it you? 4F2A·91C0·7BE3 · answer at ${SITE_HOST}/q/${CODE.slice(2)}`);
  });
  it("fit QoreX's 256-byte memo", () => {
    expect(new TextEncoder().encode(askMemo("0x" + "f".repeat(64))).length).toBeLessThanOrEqual(256);
  });
  it("give every question its own memo", () => {
    expect(askMemo(CODE)).not.toBe(askMemo("0x" + "0".repeat(64)));
  });
});

describe("addresses", () => {
  it.each([
    ["registry", REGISTRY, REGISTRY_QOR],
    ["relayer", RELAYER_EVM, RELAYER_QOR],
    ["Ada", ADA_EVM, ADA_QOR],
  ])("the %s is the same 20 bytes in both encodings", (_n, evm, qor) => {
    expect(toEvm(qor)).toBe(evm.toLowerCase());
    expect(toQor(evm.toLowerCase() as `0x${string}`)).toBe(qor);
  });
  it.each([
    ["qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40345", true],
    [ADA_QOR, true],
    ["qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40346", false],
    ["0x68e5bc90e79fdb8a084b20161047939e1104950d", false],
    ["cosmos1drjmey88nldc5zztyqtpq3unncgsf9gdc40345", false],
    ["", false],
  ])("isQor(%j) is %s", (a, ok) => expect(isQor(a)).toBe(ok));
  it("links to the testnet explorer", () => {
    expect(explorerTx("0xeff2e65c1a")).toBe("https://explore.qore.network/tx/EFF2E65C1A?network=testnet");
    expect(explorerTx("0x" + "a".repeat(64))).toBe(`https://explore.qore.network/tx/0x${"a".repeat(64)}?network=testnet`);
    expect(explorerAddress(REGISTRY_QOR)).toContain("network=testnet");
  });
});

describe("the ABI", () => {
  const fns = abi.filter((x) => x.type === "function").map((x) => (x as { name: string }).name);
  it.each(["ask", "answer", "answerMessage", "checkAsk", "checkAnswer", "verifyAnswer", "questionOf", "verdict", "questionsBy", "questionsFor", "askTxUsed"])(
    "has %s",
    (n) => expect(fns).toContain(n),
  );
  it("has the Asked and Answered events", () => {
    const evs = abi.filter((x) => x.type === "event").map((x) => (x as { name: string }).name);
    expect(evs).toEqual(expect.arrayContaining(["Asked", "Answered"]));
  });
  const built = new URL("../../contracts/out/IsItYou.sol/IsItYou.json", import.meta.url);
  it.skipIf(!existsSync(built))("matches the compiled contract", () => {
    const out = JSON.parse(readFileSync(built, "utf8"));
    expect(abi).toEqual(out.abi);
  });
});

describe("native transaction links", () => {
  it("use the uppercase hash without 0x", async () => {
    const { explorerNativeTx } = await import("../src/lib/chain.js");
    expect(explorerNativeTx("0x" + "ab".repeat(32))).toBe(`https://explore.qore.network/tx/${"AB".repeat(32)}?network=testnet`);
    expect(explorerNativeTx("CD".repeat(32))).toContain("CD".repeat(32));
  });
});
