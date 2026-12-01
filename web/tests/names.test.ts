import { beforeEach, describe, expect, it, vi } from "vitest";
import { nameFor, remember } from "../src/lib/names.js";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
});

describe("names", () => {
  it("remembers what the asker calls someone, per question", () => {
    remember("0xAB", "Tobi");
    expect(nameFor("0xab")).toBe("Tobi");
    expect(nameFor("0xcd")).toBeNull();
  });
  it("keeps names short", () => {
    remember("0x1", "x".repeat(100));
    expect(nameFor("0x1")).toHaveLength(40);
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
    expect(() => remember("0x1", "A")).not.toThrow();
    expect(nameFor("0x1")).toBeNull();
  });
});
