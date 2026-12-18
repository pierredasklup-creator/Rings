/**
 * @rings/sdk: read a wallet's RINGS badge from any Solana RPC and check it.
 * No web3.js dependency: pass in any `getAccountInfo(base58) => Uint8Array | null`.
 *
 *   const rings = new RingsClient({ getAccountData });
 *   if (await rings.check(wallet, { minTier: "Oak", minRings: 3 })) { ... }
 */
import { sha256 } from "@noble/hashes/sha256";
import { ed25519 } from "@noble/curves/ed25519";
import { base58 } from "@scure/base";
import { TIERS, TierName } from "./calc";

export const RINGS_PROGRAM_ID = "9ipfym6eeZLoZgfoobexBd57tPsYo7eQwzWiQtq4uvcU";

function onCurve(b: Uint8Array) {
  try { ed25519.ExtendedPoint.fromHex(b); return true; } catch { return false; }
}

/** Solana's find_program_address, in pure TS. */
export function findProgramAddress(seeds: Uint8Array[], programId: string): [string, number] {
  const pid = base58.decode(programId);
  const marker = new TextEncoder().encode("ProgramDerivedAddress");
  for (let bump = 255; bump >= 0; bump--) {
    const parts = [...seeds, Uint8Array.of(bump), pid, marker];
    const buf = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) { buf.set(p, o); o += p.length; }
    const h = sha256(buf);
    if (!onCurve(h)) return [base58.encode(h), bump];
  }
  throw new Error("no viable bump");
}

export function badgeAddress(wallet: string, programId = RINGS_PROGRAM_ID) {
  return findProgramAddress([new TextEncoder().encode("badge"), base58.decode(wallet)], programId)[0];
}

export interface Badge {
  owner: string; tier: number; tierName: TierName; rings: number; halvings: number; addressCount: number;
  commitment: string; issuedAt: number; expiresAt: number; updatedAt: number; revoked: boolean;
}

/** Account discriminator = sha256("account:Badge")[0..8] (Anchor convention). */
export const BADGE_DISCRIMINATOR = sha256(new TextEncoder().encode("account:Badge")).slice(0, 8);

export function decodeBadge(data: Uint8Array): Badge {
  for (let i = 0; i < 8; i++) if (data[i] !== BADGE_DISCRIMINATOR[i]) throw new Error("not a RINGS badge");
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let o = 8;
  const owner = base58.encode(data.slice(o, o + 32)); o += 32;
  const tier = data[o++], rings = data[o++], halvings = data[o++], addressCount = data[o++];
  const commitment = Array.from(data.slice(o, o + 32), (b) => b.toString(16).padStart(2, "0")).join(""); o += 32;
  const issuedAt = Number(dv.getBigInt64(o, true)); o += 8;
  const expiresAt = Number(dv.getBigInt64(o, true)); o += 8;
  const updatedAt = Number(dv.getBigInt64(o, true)); o += 8;
  const revoked = data[o++] === 1;
  return { owner, tier, tierName: TIERS[tier]?.name ?? "Seed", rings, halvings, addressCount, commitment, issuedAt, expiresAt, updatedAt, revoked };
}

export interface Rule { minTier?: TierName | number; minRings?: number; minHalvings?: number }

export class RingsClient {
  constructor(private opts: { getAccountData: (address: string) => Promise<Uint8Array | null>; programId?: string; now?: () => number }) {}
  async badge(wallet: string): Promise<Badge | null> {
    const data = await this.opts.getAccountData(badgeAddress(wallet, this.opts.programId));
    if (!data) return null;
    try { return decodeBadge(data); } catch { return null; }
  }
  /** Same rule as the on-chain `check` instruction. */
  async check(wallet: string, rule: Rule = {}): Promise<boolean> {
    const b = await this.badge(wallet);
    if (!b) return false;
    const minTier = typeof rule.minTier === "string" ? TIERS.findIndex((t) => t.name === rule.minTier) : rule.minTier ?? 0;
    const now = this.opts.now ? this.opts.now() : Math.floor(Date.now() / 1000);
    return !b.revoked && now < b.expiresAt && b.tier >= minTier && b.rings >= (rule.minRings ?? 0) && b.halvings >= (rule.minHalvings ?? 0);
  }
}
