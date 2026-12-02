import { describe, expect, it } from "vitest";
import { encodePacked, keccak256 } from "viem";
import { ADA_EVM, askMemo, questionCode, shortCode } from "../src/lib/chain.js";

const ME = "0x68e5bc90e79fdb8a084b20161047939e1104950d";
const SALT = "0x" + "11".repeat(32);

describe("question codes", () => {
  it("are keccak256 of asker, contact, time open and salt, packed as the server checks them", () => {
    expect(questionCode(ME, ADA_EVM, 900, SALT as `0x${string}`)).toBe(
      keccak256(encodePacked(["address", "address", "uint32", "bytes32"], [ME, ADA_EVM, 900, SALT as `0x${string}`])),
    );
  });
  it("do not depend on address letter case", () => {
    expect(questionCode(ME, ADA_EVM, 900, SALT as `0x${string}`)).toBe(questionCode(ME, ADA_EVM.toLowerCase() as `0x${string}`, 900, SALT as `0x${string}`));
  });
  it("swap asker and contact and the code changes", () => {
    expect(questionCode(ME, ADA_EVM, 900, SALT as `0x${string}`)).not.toBe(questionCode(ADA_EVM, ME, 900, SALT as `0x${string}`));
  });
  it("fit the memo, which shows the first twelve hex digits", () => {
    const c = questionCode(ME, ADA_EVM, 3600, SALT as `0x${string}`);
    expect(c).toMatch(/^0x[0-9a-f]{64}$/);
    expect(askMemo(c)).toContain(shortCode(c));
    expect(new TextEncoder().encode(askMemo(c)).length).toBeLessThanOrEqual(256);
  });
});
