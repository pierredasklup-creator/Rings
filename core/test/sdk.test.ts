import { describe, it, expect } from "vitest";
import { base58 } from "@scure/base";
import { PublicKey } from "@solana/web3.js";
import { findProgramAddress, badgeAddress, decodeBadge, BADGE_DISCRIMINATOR, RingsClient } from "../src/sdk";

describe("PDA derivation", () => {
  it("matches @solana/web3.js findProgramAddressSync exactly", () => {
    const cases: Uint8Array[][] = [[new Uint8Array()], [new TextEncoder().encode("config")], [new TextEncoder().encode("badge"), base58.decode("9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin")]];
    for (const seeds of cases) {
      const [ref, refBump] = PublicKey.findProgramAddressSync(seeds.map((s) => Buffer.from(s)), new PublicKey("9ipfym6eeZLoZgfoobexBd57tPsYo7eQwzWiQtq4uvcU"));
      const [addr, bump] = findProgramAddress(seeds, "9ipfym6eeZLoZgfoobexBd57tPsYo7eQwzWiQtq4uvcU");
      expect(addr).toBe(ref.toBase58());
      expect(bump).toBe(refBump);
    }
  });
  it("derives a stable badge address", () => {
    const w = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
    expect(badgeAddress(w)).toBe(badgeAddress(w));
    expect(base58.decode(badgeAddress(w)).length).toBe(32);
  });
});

function encodeBadge(b: { owner: string; tier: number; rings: number; halvings: number; expiresAt: number; revoked?: boolean }) {
  const d = new Uint8Array(8 + 32 + 4 + 32 + 8 * 3 + 1 + 8 + 1);
  const dv = new DataView(d.buffer);
  d.set(BADGE_DISCRIMINATOR, 0);
  d.set(base58.decode(b.owner), 8);
  d[40] = b.tier; d[41] = b.rings; d[42] = b.halvings; d[43] = 1;
  dv.setBigInt64(76, 1000n, true);
  dv.setBigInt64(84, BigInt(b.expiresAt), true);
  dv.setBigInt64(92, 1000n, true);
  d[100] = b.revoked ? 1 : 0;
  return d;
}

describe("RingsClient", () => {
  const w = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
  const mk = (badge: Uint8Array | null) => new RingsClient({ getAccountData: async () => badge, now: () => 2000 });
  it("decodes a badge account", () => {
    expect(decodeBadge(encodeBadge({ owner: w, tier: 2, rings: 7, halvings: 2, expiresAt: 5000 }))).toMatchObject({ owner: w, tierName: "Oak", rings: 7, halvings: 2, revoked: false });
  });
  it("checks rules like the on-chain instruction", async () => {
    const c = mk(encodeBadge({ owner: w, tier: 2, rings: 7, halvings: 2, expiresAt: 5000 }));
    expect(await c.check(w, { minTier: "Oak", minRings: 3 })).toBe(true);
    expect(await c.check(w, { minTier: "Redwood" })).toBe(false);
    expect(await c.check(w, { minHalvings: 3 })).toBe(false);
  });
  it("false for missing, expired or revoked badges", async () => {
    expect(await mk(null).check(w)).toBe(false);
    expect(await mk(encodeBadge({ owner: w, tier: 4, rings: 9, halvings: 3, expiresAt: 1500 })).check(w)).toBe(false);
    expect(await mk(encodeBadge({ owner: w, tier: 4, rings: 9, halvings: 3, expiresAt: 5000, revoked: true })).check(w)).toBe(false);
  });
});
