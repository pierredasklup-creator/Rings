/**
 * RINGS calculator: turns a list of unspent Bitcoin outputs (UTXOs) into
 * stack size, coin-days, tier, rings and halvings survived.
 *
 * Pure and deterministic: same UTXOs + same `now` => same result.
 * Runs in Node and the browser (no dependencies).
 */

export interface Utxo {
  txid: string;
  vout: number;
  /** value in satoshis */
  value: number;
  /** unix seconds of the block that confirmed it; null/undefined = unconfirmed */
  blockTime?: number | null;
}

export const SATS_PER_BTC = 100_000_000;
export const DAY = 86_400;
/** Mean Gregorian year in seconds. A "ring" is one of these. */
export const YEAR = Math.round(365.2425 * DAY);
/** A coin must be at least this big to grow a ring (stops dust from faking age). */
export const RING_MIN_SATS = 100_000; // 0.001 BTC
/** Most rings a tree can show. Bitcoin's genesis was Jan 2009, so this is plenty. */
export const MAX_RINGS = 32;

/** Halving block times (unix seconds). The 2028 one is an estimate and only counts once it has passed. */
export const HALVINGS: { height: number; time: number; label: string }[] = [
  { height: 210_000, time: 1354116278, label: "2012" }, // 2012-11-28
  { height: 420_000, time: 1468082773, label: "2016" }, // 2016-07-09
  { height: 630_000, time: 1589225023, label: "2020" }, // 2020-05-11
  { height: 840_000, time: 1713571767, label: "2024" }, // 2024-04-20
  { height: 1_050_000, time: 1838000000, label: "2028" }, // ~2028 (estimate)
];

export const TIERS = [
  { id: 0, name: "Seed", minSats: 0 },
  { id: 1, name: "Sapling", minSats: 1_000_000 }, // 0.01 BTC
  { id: 2, name: "Oak", minSats: 10_000_000 }, // 0.1 BTC
  { id: 3, name: "Redwood", minSats: 100_000_000 }, // 1 BTC
  { id: 4, name: "Sequoia", minSats: 1_000_000_000 }, // 10 BTC
] as const;

export type TierName = (typeof TIERS)[number]["name"];

export interface Ring {
  /** 1 = innermost (oldest) ring */
  index: number;
  /** unix seconds, start and end of this ring's year */
  start: number;
  end: number;
  /** sats held (still unspent today) that were already confirmed by the end of this ring's year */
  heldSats: number;
  /** a halving happened during this ring's year while coins were held */
  halving: string | null;
}

export interface TreeAnalysis {
  sats: number;
  btc: number;
  utxoCount: number;
  /** sum of value(BTC) x days unspent */
  coinDays: number;
  /** value-weighted mean age in days */
  avgAgeDays: number;
  oldestTime: number | null;
  tier: number;
  tierName: TierName;
  /** whole years since the oldest ring-eligible coin was confirmed */
  rings: number;
  ringList: Ring[];
  /** halvings that happened while at least RING_MIN_SATS of today's coins were already held */
  halvingsSurvived: string[];
  /** 0..64, how full the canopy is (log of stack) */
  leaves: number;
  /** airdrop weight, see `airdropWeight` */
  weight: number;
}

export function tierFor(sats: number): number {
  let t = 0;
  for (const tier of TIERS) if (sats >= tier.minSats) t = tier.id;
  return t;
}

/**
 * Airdrop weight. Grows with ring age, grows gently with stack size
 * (so a whale can't swamp everyone), and gives a small bonus per halving.
 *   weight = (1 + rings) * tierMultiplier * (1 + 0.1 * halvings)
 */
export function airdropWeight(rings: number, tier: number, halvings: number): number {
  const mult = [1, 1.25, 1.5, 1.75, 2][tier] ?? 1;
  return round2((1 + Math.min(rings, MAX_RINGS)) * mult * (1 + 0.1 * halvings));
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/** Remove duplicate outpoints (same coin seen through two merged addresses). */
export function dedupe(utxos: Utxo[]): Utxo[] {
  const seen = new Set<string>();
  const out: Utxo[] = [];
  for (const u of utxos) {
    const k = `${u.txid}:${u.vout}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(u);
  }
  return out;
}

export function analyze(utxosIn: Utxo[], now: number = Math.floor(Date.now() / 1000)): TreeAnalysis {
  const utxos = dedupe(utxosIn).filter((u) => Number.isFinite(u.value) && u.value > 0);
  let sats = 0;
  let weighted = 0; // sats * seconds
  for (const u of utxos) {
    sats += u.value;
    const t = u.blockTime ?? now;
    weighted += u.value * Math.max(0, now - Math.min(t, now));
  }
  const coinDays = weighted / SATS_PER_BTC / DAY;
  const avgAgeDays = sats > 0 ? weighted / sats / DAY : 0;

  const eligible = utxos
    .filter((u) => u.value >= RING_MIN_SATS && u.blockTime != null && u.blockTime <= now)
    .sort((a, b) => (a.blockTime as number) - (b.blockTime as number));
  const oldestTime = eligible.length ? (eligible[0].blockTime as number) : null;
  const rings = oldestTime == null ? 0 : Math.min(MAX_RINGS, Math.floor((now - oldestTime) / YEAR));

  // Ring k (1 = oldest) spans [oldest + (k-1)y, oldest + k*y].
  const ringList: Ring[] = [];
  const halvingsSurvived: string[] = [];
  if (oldestTime != null) {
    for (let k = 1; k <= rings; k++) {
      const start = oldestTime + (k - 1) * YEAR;
      const end = oldestTime + k * YEAR;
      let held = 0;
      for (const u of eligible) if ((u.blockTime as number) <= end) held += u.value;
      const h = HALVINGS.find((x) => x.time > start && x.time <= end && x.time <= now);
      ringList.push({ index: k, start, end, heldSats: held, halving: h ? h.label : null });
    }
    for (const h of HALVINGS) {
      if (h.time > now) continue;
      let heldAtHalving = 0;
      for (const u of eligible) if ((u.blockTime as number) < h.time) heldAtHalving += u.value;
      if (heldAtHalving >= RING_MIN_SATS) halvingsSurvived.push(h.label);
    }
  }

  const tier = tierFor(sats);
  const leaves = sats <= 0 ? 0 : Math.max(1, Math.min(64, Math.round(8 * Math.log10(1 + sats / 10_000))));
  return {
    sats,
    btc: sats / SATS_PER_BTC,
    utxoCount: utxos.length,
    coinDays: round2(coinDays),
    avgAgeDays: round2(avgAgeDays),
    oldestTime,
    tier,
    tierName: TIERS[tier].name,
    rings,
    ringList,
    halvingsSurvived,
    leaves,
    weight: airdropWeight(rings, tier, halvingsSurvived.length),
  };
}

/** Does this tree pass an airdrop / gate rule? Mirrors the on-chain `check`. */
export function qualifies(
  a: Pick<TreeAnalysis, "tier" | "rings" | "halvingsSurvived">,
  rule: { minTier?: number; minRings?: number; minHalvings?: number },
): boolean {
  return (
    a.tier >= (rule.minTier ?? 0) &&
    a.rings >= (rule.minRings ?? 0) &&
    a.halvingsSurvived.length >= (rule.minHalvings ?? 0)
  );
}

/** Tiny seeded PRNG (mulberry32) so sample data and art are deterministic. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a 32-bit hash of a string. Used to seed art from a commitment / address. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Sample UTXOs for demos and offline previews. Deterministic from `seed`.
 * Clearly fake txids (they start with "sample").
 */
export function sampleUtxos(seed: string, opts: { firstYear?: number; btc?: number; count?: number; now?: number } = {}): Utxo[] {
  const r = rng(hash32(seed));
  const now = opts.now ?? Math.floor(Date.now() / 1000);
  const firstYear = opts.firstYear ?? 2013 + Math.floor(r() * 12);
  const start = Date.UTC(firstYear, Math.floor(r() * 12), 1 + Math.floor(r() * 27)) / 1000;
  const total = Math.round((opts.btc ?? 10 ** (r() * 4 - 2.5)) * SATS_PER_BTC);
  const count = opts.count ?? 2 + Math.floor(r() * 7);
  const parts = Array.from({ length: count }, () => 0.2 + r());
  const sum = parts.reduce((a, b) => a + b, 0);
  const out: Utxo[] = [];
  for (let i = 0; i < count; i++) {
    const t = i === 0 ? start : start + Math.floor(r() * Math.max(1, now - start - DAY));
    out.push({
      txid: "sample" + hash32(seed + i).toString(16).padStart(8, "0") + "0".repeat(50),
      vout: i,
      value: Math.max(546, Math.round((total * parts[i]) / sum)),
      blockTime: Math.min(t, now - DAY),
    });
  }
  return out;
}
