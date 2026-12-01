import { beforeEach, describe, expect, it, vi } from "vitest";
import { askedHere, nameFor, rememberAsked } from "../src/lib/names.js";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
});

const TOBI = "0x68e5bc90e79fdb8a084b20161047939e1104950d";
const TOBI_QOR = "qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40345";
const IMPOSTOR = "0x2525648ec47b2dc75dc195ea2aa4148deefa5a43";

describe("what this browser asked", () => {
  it("names the contact of a question it asked", () => {
    rememberAsked("0xAB", TOBI_QOR, "Tobi");
    expect(nameFor("0xab", TOBI, TOBI_QOR)).toBe("Tobi");
    expect(askedHere("0xab", TOBI, TOBI_QOR)).toBe(true);
  });
  it("never lends the name to a question on record for someone else (a code recorded first by another person)", () => {
    rememberAsked("0xab", TOBI_QOR, "Tobi");
    expect(nameFor("0xab", IMPOSTOR)).toBeNull();
    expect(askedHere("0xab", IMPOSTOR)).toBe(false);
  });
  it("knows nothing of questions it did not ask", () => {
    expect(nameFor("0xcd", TOBI, TOBI_QOR)).toBeNull();
    expect(askedHere("0xcd", TOBI, TOBI_QOR)).toBe(false);
  });
  it("keeps names short", () => {
    rememberAsked("0x1", TOBI, "x".repeat(100));
    expect(nameFor("0x1", TOBI)).toHaveLength(40);
  });
  it("always knows Ada", () => {
    expect(nameFor("0x1", "0x2525648eC47b2dC75DC195Ea2AA4148DEeFA5A42")).toBe("Ada");
  });
  it("survives a browser that blocks storage", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    expect(() => rememberAsked("0x1", TOBI, "A")).not.toThrow();
    expect(nameFor("0x1", TOBI)).toBeNull();
    expect(askedHere("0x1", TOBI)).toBe(false);
  });
});
