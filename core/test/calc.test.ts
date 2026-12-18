import { describe, it, expect } from "vitest";
import { analyze, tierFor, airdropWeight, qualifies, sampleUtxos, YEAR, DAY, RING_MIN_SATS, Utxo } from "../src/calc";

const NOW = Date.UTC(2026, 11, 18) / 1000; // 2026-12-18
const t = (y: number, m = 1, d = 1) => Date.UTC(y, m - 1, d) / 1000;

describe("tiers", () => {
  it("maps stack size to tier at the boundaries", () => {
    expect(tierFor(0)).toBe(0);
    expect(tierFor(999_999)).toBe(0);
    expect(tierFor(1_000_000)).toBe(1); // 0.01 BTC Sapling
    expect(tierFor(10_000_000)).toBe(2); // 0.1 Oak
    expect(tierFor(100_000_000)).toBe(3); // 1 Redwood
    expect(tierFor(1_000_000_000)).toBe(4); // 10 Sequoia
    expect(tierFor(21e14)).toBe(4);
  });
});

describe("analyze", () => {
  it("empty wallet is a seed with no rings", () => {
    const a = analyze([], NOW);
    expect(a).toMatchObject({ sats: 0, rings: 0, tier: 0, coinDays: 0, leaves: 0, oldestTime: null });
  });

  it("computes coin-days as value x days unspent", () => {
    const u: Utxo[] = [
      { txid: "a", vout: 0, value: 100_000_000, blockTime: NOW - 10 * DAY }, // 1 BTC x 10 d
      { txid: "b", vout: 0, value: 50_000_000, blockTime: NOW - 4 * DAY }, // 0.5 BTC x 4 d
    ];
    const a = analyze(u, NOW);
    expect(a.coinDays).toBe(12);
    expect(a.btc).toBe(1.5);
    expect(a.avgAgeDays).toBe(8);
    expect(a.tier).toBe(3);
  });

  it("counts whole years since the oldest eligible coin as rings", () => {
    const a = analyze([{ txid: "a", vout: 0, value: 20_000_000, blockTime: NOW - 11 * YEAR - DAY }], NOW);
    expect(a.rings).toBe(11);
    expect(a.ringList).toHaveLength(11);
    expect(a.ringList[0].index).toBe(1);
  });

  it("ignores dust for ring age, so old dust can't fake an old tree", () => {
    const a = analyze(
      [
        { txid: "dust", vout: 0, value: RING_MIN_SATS - 1, blockTime: t(2013) },
        { txid: "real", vout: 0, value: 5_000_000, blockTime: t(2024, 6) },
      ],
      NOW,
    );
    expect(a.rings).toBe(2);
    expect(a.oldestTime).toBe(t(2024, 6));
  });

  it("unconfirmed coins count toward stack but have zero age", () => {
    const a = analyze([{ txid: "m", vout: 0, value: 1e8, blockTime: null }], NOW);
    expect(a.sats).toBe(1e8);
    expect(a.coinDays).toBe(0);
    expect(a.rings).toBe(0);
  });

  it("dedupes the same coin seen via two merged addresses", () => {
    const u = { txid: "x", vout: 1, value: 1e7, blockTime: t(2020) };
    expect(analyze([u, { ...u }], NOW).sats).toBe(1e7);
  });

  it("marks halvings survived and the ring each halving falls in", () => {
    const a = analyze([{ txid: "a", vout: 0, value: 3e8, blockTime: t(2015, 3) }], NOW);
    expect(a.halvingsSurvived).toEqual(["2016", "2020", "2024"]);
    const glowing = a.ringList.filter((r) => r.halving).map((r) => r.halving);
    expect(glowing).toEqual(["2016", "2020", "2024"]);
  });

  it("does not count the future 2028 halving", () => {
    const a = analyze([{ txid: "a", vout: 0, value: 3e8, blockTime: t(2010) }], NOW);
    expect(a.halvingsSurvived).not.toContain("2028");
    expect(a.halvingsSurvived).toHaveLength(4);
  });

  it("ring thickness data grows as later coins arrive", () => {
    const a = analyze(
      [
        { txid: "a", vout: 0, value: 1e6, blockTime: t(2018) },
        { txid: "b", vout: 0, value: 9e6, blockTime: t(2022) },
      ],
      NOW,
    );
    expect(a.ringList[0].heldSats).toBe(1e6);
    expect(a.ringList[a.ringList.length - 1].heldSats).toBe(1e7);
  });

  it("moving coins shrinks the tree on refresh (loses leaves)", () => {
    const before = analyze([{ txid: "a", vout: 0, value: 2e8, blockTime: t(2017) }, { txid: "b", vout: 0, value: 2e7, blockTime: t(2023) }], NOW);
    const after = analyze([{ txid: "b", vout: 0, value: 2e7, blockTime: t(2023) }], NOW);
    expect(after.rings).toBeLessThan(before.rings);
    expect(after.leaves).toBeLessThan(before.leaves);
    expect(after.tier).toBeLessThan(before.tier);
  });

  it("is deterministic", () => {
    const u = sampleUtxos("alice", { now: NOW });
    expect(analyze(u, NOW)).toEqual(analyze(sampleUtxos("alice", { now: NOW }), NOW));
  });
});

describe("airdrop weight and rules", () => {
  it("grows with rings, gently with tier, and with halvings", () => {
    expect(airdropWeight(0, 0, 0)).toBe(1);
    expect(airdropWeight(10, 0, 0)).toBe(11);
    expect(airdropWeight(10, 4, 0)).toBe(22); // whale only 2x a seed of same age
    expect(airdropWeight(10, 0, 3)).toBe(14.3);
  });
  it("qualifies mirrors the on-chain check", () => {
    const a = { tier: 2, rings: 3, halvingsSurvived: ["2024"] };
    expect(qualifies(a, { minTier: 2, minRings: 3 })).toBe(true);
    expect(qualifies(a, { minTier: 3 })).toBe(false);
    expect(qualifies(a, { minRings: 4 })).toBe(false);
    expect(qualifies(a, { minHalvings: 2 })).toBe(false);
  });
});
