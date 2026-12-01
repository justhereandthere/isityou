// What this browser knows about questions it asked: the name the asker gave the contact, and that it asked.
// Stays in this browser: the chain only knows addresses. Everything is keyed by code AND contact, and written
// only once the question is on record, so a code someone else recorded for other people never borrows a name.
import { ADA_EVM } from "./chain.js";

const KEY = (code: string) => `isityou:asked:${code.toLowerCase()}`;
type Asked = { contact: string; name?: string };

function read(code: string): Asked | null {
  try {
    const v = localStorage.getItem(KEY(code));
    return v ? (JSON.parse(v) as Asked) : null;
  } catch {
    return null;
  }
}

/** Remember that this browser asked `code` of `contact` (any address form), under an optional name. */
export function rememberAsked(code: string, contact: string, name?: string) {
  try {
    localStorage.setItem(KEY(code), JSON.stringify({ contact: contact.toLowerCase(), name: name?.slice(0, 40) }));
  } catch {
    /* private mode: the page falls back to the address */
  }
}

/** Did this browser ask this question, of this contact? */
export function askedHere(code: string, contact: string, contactQor?: string): boolean {
  const a = read(code);
  return !!a && (a.contact === contact.toLowerCase() || (!!contactQor && a.contact === contactQor.toLowerCase()));
}

/** The name this browser gave the contact of `code`, only if the question on record is to that same contact. */
export function nameFor(code: string, contact: string, contactQor?: string): string | null {
  if (contact.toLowerCase() === ADA_EVM.toLowerCase()) return "Ada";
  const a = read(code);
  return a && askedHere(code, contact, contactQor) ? (a.name ?? null) : null;
}
