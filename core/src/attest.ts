/**
 * Attestation: the verifier's signed statement about a tree.
 * Byte layout is fixed and mirrored exactly by the Anchor program
 * (programs/rings/src/attestation.rs). 90 bytes:
 *
 *   0..6    "RINGS1"           magic + version
 *   6..38   solana wallet      32-byte pubkey the badge belongs to
 *   38      tier               0 Seed .. 4 Sequoia
 *   39      rings              whole years held
 *   40      halvings           halvings survived
 *   41      address count      how many BTC addresses were merged
 *   42..74  commitment         sha256(domain || salt || sorted addresses)
 *   74..82  issued_at          i64 LE unix seconds
 *   82..90  expires_at         i64 LE unix seconds
 */
import { ed25519 } from "@noble/curves/ed25519";
import { sha256 } from "@noble/hashes/sha256";
import { base58 } from "@scure/base";

export const ATTESTATION_LEN = 90;
export const MAGIC = new TextEncoder().encode("RINGS1");
export const ED25519_PROGRAM_ID = "Ed25519SigVerify111111111111111111111111111";

export interface Attestation {
  wallet: string; // base58
  tier: number;
  rings: number;
  halvings: number;
  addressCount: number;
  commitment: Uint8Array; // 32
  issuedAt: number;
  expiresAt: number;
}

export function commitment(addresses: string[], salt: Uint8Array): Uint8Array {
  if (salt.length !== 32) throw new Error("salt must be 32 bytes");
  const sorted = [...new Set(addresses)].sort().join("\n");
  const dom = new TextEncoder().encode("RINGS-commit-v1");
  const body = new TextEncoder().encode(sorted);
  const buf = new Uint8Array(dom.length + 32 + body.length);
  buf.set(dom, 0);
  buf.set(salt, dom.length);
  buf.set(body, dom.length + 32);
  return sha256(buf);
}

export function encodeAttestation(a: Attestation): Uint8Array {
  const wallet = base58.decode(a.wallet);
  if (wallet.length !== 32) throw new Error("wallet must be a 32-byte base58 pubkey");
  if (a.commitment.length !== 32) throw new Error("commitment must be 32 bytes");
  for (const [k, v] of [["tier", a.tier], ["rings", a.rings], ["halvings", a.halvings], ["addressCount", a.addressCount]] as const)
    if (!Number.isInteger(v) || v < 0 || v > 255) throw new Error(`${k} out of range`);
  if (a.tier > 4) throw new Error("tier out of range");
  const out = new Uint8Array(ATTESTATION_LEN);
  const dv = new DataView(out.buffer);
  out.set(MAGIC, 0);
  out.set(wallet, 6);
  out[38] = a.tier;
  out[39] = a.rings;
  out[40] = a.halvings;
  out[41] = a.addressCount;
  out.set(a.commitment, 42);
  dv.setBigInt64(74, BigInt(a.issuedAt), true);
  dv.setBigInt64(82, BigInt(a.expiresAt), true);
  return out;
}

export function decodeAttestation(b: Uint8Array): Attestation {
  if (b.length !== ATTESTATION_LEN) throw new Error("bad length");
  for (let i = 0; i < 6; i++) if (b[i] !== MAGIC[i]) throw new Error("bad magic");
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return {
    wallet: base58.encode(b.slice(6, 38)),
    tier: b[38],
    rings: b[39],
    halvings: b[40],
    addressCount: b[41],
    commitment: b.slice(42, 74),
    issuedAt: Number(dv.getBigInt64(74, true)),
    expiresAt: Number(dv.getBigInt64(82, true)),
  };
}

export function signAttestation(message: Uint8Array, attesterSecret: Uint8Array) {
  const signature = ed25519.sign(message, attesterSecret);
  const publicKey = ed25519.getPublicKey(attesterSecret);
  return { signature, publicKey };
}

/**
 * Data for a native Ed25519SigVerify instruction holding one signature,
 * with everything inline (instruction index 0xFFFF = "this instruction").
 * Same layout as @solana/web3.js Ed25519Program.createInstructionWithPublicKey.
 * Put it immediately before the `record_badge` instruction in the same transaction.
 */
export function ed25519InstructionData(publicKey: Uint8Array, signature: Uint8Array, message: Uint8Array): Uint8Array {
  const HEADER = 16, PK = HEADER, SIG = PK + 32, MSG = SIG + 64;
  const out = new Uint8Array(MSG + message.length);
  const dv = new DataView(out.buffer);
  out[0] = 1; // number of signatures
  out[1] = 0; // padding
  dv.setUint16(2, SIG, true);
  dv.setUint16(4, 0xffff, true);
  dv.setUint16(6, PK, true);
  dv.setUint16(8, 0xffff, true);
  dv.setUint16(10, MSG, true);
  dv.setUint16(12, message.length, true);
  dv.setUint16(14, 0xffff, true);
  out.set(publicKey, PK);
  out.set(signature, SIG);
  out.set(message, MSG);
  return out;
}
