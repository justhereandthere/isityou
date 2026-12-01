export const short = (s: string, head = 8, tail = 6) => (s.length > head + tail + 1 ? `${s.slice(0, head)}…${s.slice(-tail)}` : s);

export const ago = (unix: number, now = Date.now() / 1000) => {
  const s = Math.max(0, Math.floor(now - unix));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

/** "in 3 days", "in 5 hours", "in 12 minutes". */
export const until = (unix: number, now = Date.now() / 1000) => {
  const s = Math.max(0, Math.floor(unix - now));
  const say = (n: number, unit: string) => `in ${n} ${unit}${n === 1 ? "" : "s"}`;
  if (s >= 86400) return say(Math.round(s / 86400), "day");
  if (s >= 3600) return say(Math.round(s / 3600), "hour");
  return say(Math.max(1, Math.round(s / 60)), "minute");
};

export const date = (unix: number) =>
  new Date(unix * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** A fresh 32-byte question code from the browser's CSPRNG. */
export function freshCode(): `0x${string}` {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return `0x${Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")}`;
}
