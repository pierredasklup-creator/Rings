/**
 * The RINGS verifier ("attester"), v1.
 * 1. Checks every Bitcoin signature binds the same Solana wallet.
 * 2. Makes sure no address is already growing someone else's tree.
 * 3. Reads UTXOs, computes the tree, signs an attestation for the Solana program.
 */
import { randomBytes } from "node:crypto";
import { checkProof } from "./verify";
import { analyze, Utxo, TreeAnalysis } from "./calc";
import { commitment, encodeAttestation, signAttestation, ed25519InstructionData } from "./attest";
import { renderTree } from "./render";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";

export const MAX_ADDRESSES = 20;
export const BADGE_TTL_SEC = 90 * 86_400; // badges must be refreshed every 90 days

export interface AddressProof { address: string; message: string; signature: string }

/** Maps hash(address) -> Solana wallet, so one coin can only grow one tree. Swap for a database in production. */
export class AddressRegistry {
  private m = new Map<string, string>();
  private key(a: string) { return bytesToHex(sha256(new TextEncoder().encode("RINGS-addr-v1:" + a))); }
  owner(a: string) { return this.m.get(this.key(a)); }
  claim(a: string, wallet: string) { this.m.set(this.key(a), wallet); }
}

export interface AttestResult {
  analysis: TreeAnalysis;
  attestation: Uint8Array;
  signature: Uint8Array;
  attesterPublicKey: Uint8Array;
  ed25519Ix: Uint8Array;
  commitmentHex: string;
  /** give this to the user only; with it they can later prove which addresses are behind the tree */
  saltHex: string;
  svg: string;
}

export async function attest(input: {
  solanaWallet: string;
  proofs: AddressProof[];
  fetchUtxos: (address: string) => Promise<Utxo[]>;
  attesterSecret: Uint8Array;
  registry: AddressRegistry;
  usedNonces: Set<string>;
  now?: number; // ms
}): Promise<AttestResult> {
  const { proofs, solanaWallet } = input;
  if (!proofs.length) throw new Error("no addresses");
  if (proofs.length > MAX_ADDRESSES) throw new Error(`at most ${MAX_ADDRESSES} addresses per tree`);
  const nowMs = input.now ?? Date.now();
  const addrs = new Set<string>();
  for (const p of proofs) {
    const r = checkProof(p, { solanaWallet, now: nowMs });
    if (!r.ok) throw new Error(`${p.address}: ${r.reason}`);
    if (input.usedNonces.has(r.challenge!.nonce)) throw new Error(`${p.address}: nonce already used`);
    const owner = input.registry.owner(p.address);
    if (owner && owner !== solanaWallet) throw new Error(`${p.address}: already grows another wallet's tree`);
    addrs.add(p.address);
  }
  const utxos = (await Promise.all([...addrs].map((a) => input.fetchUtxos(a)))).flat();
  const now = Math.floor(nowMs / 1000);
  const analysis = analyze(utxos, now);

  const salt = new Uint8Array(randomBytes(32));
  const c = commitment([...addrs], salt);
  const attestation = encodeAttestation({
    wallet: solanaWallet,
    tier: analysis.tier,
    rings: analysis.rings,
    halvings: analysis.halvingsSurvived.length,
    addressCount: addrs.size,
    commitment: c,
    issuedAt: now,
    expiresAt: now + BADGE_TTL_SEC,
  });
  const { signature, publicKey } = signAttestation(attestation, input.attesterSecret);
  // Only commit side effects once everything succeeded
  for (const p of proofs) {
    input.usedNonces.add(p.message.split("\n")[3].slice(7));
    input.registry.claim(p.address, solanaWallet);
  }
  const commitmentHex = bytesToHex(c);
  return {
    analysis,
    attestation,
    signature,
    attesterPublicKey: publicKey,
    ed25519Ix: ed25519InstructionData(publicKey, signature, attestation),
    commitmentHex,
    saltHex: bytesToHex(salt),
    svg: renderTree(analysis, { seed: commitmentHex, now }),
  };
}
