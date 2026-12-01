import { describe, expect, it } from "vitest";
import { ago, date, freshCode, short, until } from "../src/lib/format.js";

describe("text helpers", () => {
  it("shortens addresses", () => {
    expect(short("qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40345", 10, 6)).toBe("qor1drjmey…c40345");
    expect(short("qor1abc")).toBe("qor1abc");
  });
  it.each([
    [30, "30s ago"],
    [600, "10m ago"],
    [7200, "2h ago"],
    [172800, "2d ago"],
  ])("%i seconds ago reads %s", (s, t) => expect(ago(1000 - s, 1000)).toBe(t));
  it.each([
    [86400, "in 1 day"],
    [3 * 3600, "in 3 hours"],
    [3600, "in 1 hour"],
    [15 * 60, "in 15 minutes"],
    [30, "in 1 minute"],
    [-5, "in 1 minute"],
  ])("%i seconds ahead reads %s", (s, t) => expect(until(1000 + s, 1000)).toBe(t));
  it("formats dates with day, month and time", () => {
    expect(date(1_764_000_000)).toMatch(/^\d{1,2} [A-Z][a-z]{2}, \d{2}:\d{2}$/);
  });
});

describe("question codes", () => {
  it("are 32 fresh bytes as lowercase hex", () => {
    const a = freshCode();
    expect(a).toMatch(/^0x[0-9a-f]{64}$/);
    expect(freshCode()).not.toBe(a);
  });
  it("never repeat across many draws", () => {
    const seen = new Set(Array.from({ length: 500 }, freshCode));
    expect(seen.size).toBe(500);
  });
});
