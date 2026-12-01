// Server-side configuration from the environment (Vercel settings, or web/.env.local locally).

function need(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const relayerMnemonic = () => need("RELAYER_MNEMONIC");
export const adaMnemonic = () => need("ADA_MNEMONIC");
