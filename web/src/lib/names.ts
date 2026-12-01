// What the asker calls the person they asked. Stays in this browser: the chain only knows addresses.
import { ADA_EVM } from "./chain.js";

const KEY = (code: string) => `isityou:name:${code.toLowerCase()}`;

export function remember(code: string, name: string) {
  try {
    localStorage.setItem(KEY(code), name.slice(0, 40));
  } catch {
    /* private mode: the page falls back to the address */
  }
}

export function nameFor(code: string, contact?: string): string | null {
  if (contact && contact.toLowerCase() === ADA_EVM.toLowerCase()) return "Ada";
  try {
    return localStorage.getItem(KEY(code));
  } catch {
    return null;
  }
}
