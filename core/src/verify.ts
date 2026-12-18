/**
 * Bitcoin message signature verification.
 * Supports BIP-322 (simple + full; P2WPKH, P2SH-P2WPKH, P2TR) and
 * BIP-137 / "legacy" signatures (P2PKH, and segwit flavours many wallets still emit).
 * Uses bip322-js (https://github.com/ACken2/bip322-js), which is what most
 * Ordinals/Runes tooling uses.
 */
import { Verifier } from "bip322-js";
import { buildMessage, parseMessage, Challenge } from "./message";

export type SigFormat = "bip322" | "bip137";

export function detectFormat(signatureBase64: string): SigFormat {
  const raw = Buffer.from(signatureBase64, "base64");
  // BIP-137 signatures are exactly 65 bytes: 1 header byte (27..42) + r + s.
  return raw.length === 65 && raw[0] >= 27 && raw[0] <= 42 ? "bip137" : "bip322";
}

export function addressType(address: string): "p2pkh" | "p2sh" | "p2wpkh" | "p2tr" | "p2wsh" | "unknown" {
  if (/^(bc1p|tb1p|bcrt1p)[0-9a-z]{58}$/.test(address)) return "p2tr";
  if (/^(bc1q|tb1q|bcrt1q)[0-9a-z]{38}$/.test(address)) return "p2wpkh";
  if (/^(bc1q|tb1q|bcrt1q)[0-9a-z]{58}$/.test(address)) return "p2wsh";
  if (/^[13mn2][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(address)) return address[0] === "1" || address[0] === "m" || address[0] === "n" ? "p2pkh" : "p2sh";
  return "unknown";
}

/** True if `signature` is a valid BIP-322 or BIP-137 signature of `message` by `address`. Never throws. */
export function verifyBitcoinSignature(address: string, message: string, signature: string): boolean {
  try {
    return Verifier.verifySignature(address, message, signature);
  } catch {
    return false;
  }
}

export interface ProofCheck {
  ok: boolean;
  reason?: string;
  challenge?: Challenge;
  format?: SigFormat;
}

/** Full check of one address proof: message shape, address match, wallet match, freshness, signature. */
export function checkProof(
  p: { address: string; message: string; signature: string },
  expect: { solanaWallet: string; maxAgeSec?: number; now?: number },
): ProofCheck {
  const c = parseMessage(p.message);
  if (!c) return { ok: false, reason: "message is not a RINGS v1 message" };
  if (c.btcAddress !== p.address) return { ok: false, reason: "message names a different Bitcoin address" };
  if (c.solanaWallet !== expect.solanaWallet) return { ok: false, reason: "message names a different Solana wallet" };
  if (buildMessage(c) !== p.message.replace(/\r\n/g, "\n")) return { ok: false, reason: "message not canonical" };
  const now = expect.now ?? Date.now();
  const age = (now - Date.parse(c.issuedAt)) / 1000;
  if (age > (expect.maxAgeSec ?? 600) || age < -60) return { ok: false, reason: "message expired" };
  if (addressType(p.address) === "p2wsh" || addressType(p.address) === "unknown")
    return { ok: false, reason: "address type not supported (use a single-key address)" };
  if (!verifyBitcoinSignature(p.address, p.message, p.signature)) return { ok: false, reason: "bad signature" };
  return { ok: true, challenge: c, format: detectFormat(p.signature) };
}
