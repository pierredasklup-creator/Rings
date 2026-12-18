/**
 * The one message a user signs with their Bitcoin wallet.
 * It binds a Bitcoin address to a Solana wallet. It is not a transaction:
 * signing it cannot move coins or approve anything.
 */
export interface Challenge {
  btcAddress: string;
  solanaWallet: string;
  nonce: string; // 16 hex chars, single use
  issuedAt: string; // ISO-8601 UTC
}

export const MESSAGE_HEADER = "RINGS v1: prove my Bitcoin, move nothing.";
export const MESSAGE_FOOTER = "Signing this does not move funds or approve any transaction.";

export function buildMessage(c: Challenge): string {
  return [
    MESSAGE_HEADER,
    `Bitcoin address: ${c.btcAddress}`,
    `Solana wallet: ${c.solanaWallet}`,
    `Nonce: ${c.nonce}`,
    `Issued: ${c.issuedAt}`,
    MESSAGE_FOOTER,
  ].join("\n");
}

export function parseMessage(msg: string): Challenge | null {
  const lines = msg.replace(/\r\n/g, "\n").split("\n");
  if (lines.length !== 6 || lines[0] !== MESSAGE_HEADER || lines[5] !== MESSAGE_FOOTER) return null;
  const get = (i: number, k: string) => (lines[i].startsWith(k + ": ") ? lines[i].slice(k.length + 2) : null);
  const btcAddress = get(1, "Bitcoin address");
  const solanaWallet = get(2, "Solana wallet");
  const nonce = get(3, "Nonce");
  const issuedAt = get(4, "Issued");
  if (!btcAddress || !solanaWallet || !nonce || !issuedAt) return null;
  if (!/^[0-9a-f]{16}$/.test(nonce)) return null;
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(solanaWallet)) return null;
  if (Number.isNaN(Date.parse(issuedAt))) return null;
  return { btcAddress, solanaWallet, nonce, issuedAt };
}
