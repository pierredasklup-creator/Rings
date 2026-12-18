/**
 * RINGS generative tree-ring renderer.
 *
 * Deterministic: (analysis, seed) => the same SVG string, byte for byte.
 * The SVG is the NFT image; `toPng` in ./png.ts rasterises it for metadata.
 * No DOM needed, so it runs in Node, the browser, or a serverless function.
 */
import { TreeAnalysis, TIERS, rng, hash32, YEAR } from "./calc";

export interface RenderOptions {
  /** Anything unique to the tree, e.g. the on-chain commitment hex. Never the BTC address. */
  seed: string;
  /** Pixel size of the square image. Default 1000. */
  size?: number;
  /** Draw only the first N rings (for grow animations). Default: all. */
  upToRing?: number;
  /** Show tier / ring count text. Default true. */
  label?: boolean;
  /** Fraction of leaves to keep, 0..1 (used by the "lose leaves" animation). Default 1. */
  leafKeep?: number;
  /** Seconds now, used for the partial outer ring that is still growing. */
  now?: number;
  /** Only the wood disc + leaves, transparent background (for 3D textures). */
  bare?: boolean;
  /** Prefix for SVG ids so several trees can share one HTML page. */
  idPrefix?: string;
}

export const BARK = [
  { tier: "Seed", base: "#6e5136", hi: "#a07a52" },
  { tier: "Sapling", base: "#5c4630", hi: "#9c8160" },
  { tier: "Oak", base: "#4a3423", hi: "#86664a" },
  { tier: "Redwood", base: "#6a2a1a", hi: "#b4583a" },
  { tier: "Sequoia", base: "#5a1f16", hi: "#d0704a" },
];

const WOOD = ["#a8480a", "#d96f0f", "#f7931a", "#ffb340", "#ffd27a", "#ffe6b0"];

function hex(c: string) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a: string, b: string, t: number) {
  const x = hex(a), y = hex(b);
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
}
function ramp(stops: string[], t: number) {
  const s = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(s));
  return mix(stops[i], stops[i + 1], s - i);
}
const f = (n: number) => (Math.round(n * 10) / 10).toString();

/** A wobbly closed loop, like a real growth ring. */
function loop(cx: number, cy: number, r: number, harm: number[][], wob: number, steps = 96) {
  let d = "";
  for (let i = 0; i <= steps; i++) {
    const th = (i / steps) * Math.PI * 2;
    let k = 1;
    for (const [n, amp, ph] of harm) k += wob * amp * Math.sin(n * th + ph);
    const x = cx + Math.cos(th) * r * k;
    const y = cy + Math.sin(th) * r * k;
    d += (i ? "L" : "M") + f(x) + " " + f(y);
  }
  return d + "Z";
}

export function renderTree(a: TreeAnalysis, opts: RenderOptions): string {
  const S = 1000;
  const size = opts.size ?? 1000;
  const p = opts.idPrefix ?? "r" + (hash32(opts.seed) % 1e6).toString(36);
  const r = rng(hash32("rings:" + opts.seed));
  const now = opts.now ?? Math.floor(Date.now() / 1000);
  const total = a.ringList.length;
  const shown = Math.max(0, Math.min(total, opts.upToRing ?? total));
  const rings = a.ringList.slice(0, shown);
  const bark = BARK[a.tier] ?? BARK[0];
  const cx = 500, cy = 468;

  // Shared shape harmonics (every ring of a tree has the same lean, like real wood)
  const harm: number[][] = [];
  for (let n = 2; n <= 6; n++) harm.push([n, (0.5 + r()) / (n * 1.6), r() * Math.PI * 2]);

  // Ring widths: log of coins held that year, plus a partial ring for this year
  const pith = 16;
  const barkW = 22 + a.tier * 3;
  const maxR = 318;
  const widths = rings.map((g) => (0.4 + Math.log10(1 + g.heldSats / 100_000)) * (0.8 + 0.4 * r()));
  const partialFrac =
    a.oldestTime == null ? 0 : Math.min(1, ((now - a.oldestTime) % YEAR) / YEAR);
  const partialW = a.sats > 0 ? 0.35 + 0.65 * partialFrac : 0;
  const sumW = widths.reduce((x, y) => x + y, 0) + partialW * 1.2 + 0.0001;
  const avail = maxR - pith - barkW;
  // Young trees stay small; old trees fill the frame
  const fill = Math.min(1, 0.32 + 0.68 * Math.min(1, (total + 1) / 12));
  const scale = (avail * fill) / sumW;

  const radii: number[] = [];
  let acc = pith;
  for (const w of widths) radii.push((acc += w * scale));
  const growR = acc + partialW * 1.2 * scale;
  const outerR = growR + barkW;

  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${S} ${S}" role="img" aria-label="${TIERS[a.tier].name} tree with ${a.rings} rings">`,
  );
  out.push(`<defs>
<radialGradient id="${p}sky" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="#14203a"/><stop offset=".55" stop-color="#0b0d18"/><stop offset="1" stop-color="#07060a"/></radialGradient>
<radialGradient id="${p}halo" cx="50%" cy="50%" r="50%"><stop offset=".55" stop-color="#8fd0ff" stop-opacity=".16"/><stop offset="1" stop-color="#8fd0ff" stop-opacity="0"/></radialGradient>
<radialGradient id="${p}core" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff2c8"/><stop offset="1" stop-color="#f7931a" stop-opacity="0"/></radialGradient>
<filter id="${p}glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>
</defs>`);
  const bare = !!opts.bare;
  if (!bare) out.push(`<rect width="${S}" height="${S}" fill="url(#${p}sky)"/>`);

  // Stars
  let stars = "";
  for (let i = 0; i < 70; i++) {
    const x = r() * S, y = r() * S * 0.95, s = r();
    if (Math.hypot(x - cx, y - cy) < outerR + 30) continue;
    stars += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.6 + s * 1.4)}" fill="${s > 0.85 ? "#ffd9a0" : "#cfe9ff"}" opacity="${f(0.25 + s * 0.6)}"/>`;
  }
  if (!bare) {
    out.push(`<g>${stars}</g>`);
    out.push(`<circle cx="${cx}" cy="${cy}" r="${f(outerR + 90)}" fill="url(#${p}halo)"/>`);
  }

  // Shadow + bark
  if (!bare) out.push(`<ellipse cx="${cx}" cy="${f(cy + outerR + 34)}" rx="${f(outerR * 0.9)}" ry="18" fill="#000" opacity=".45"/>`);
  out.push(`<path d="${loop(cx, cy, outerR, harm, 0.05)}" fill="${bark.base}"/>`);
  let barkTex = "";
  const nb = 140;
  for (let i = 0; i < nb; i++) {
    const th = (i / nb) * Math.PI * 2 + r() * 0.03;
    const r1 = growR + 2 + r() * 4, r2 = outerR - r() * 6;
    barkTex += `M${f(cx + Math.cos(th) * r1)} ${f(cy + Math.sin(th) * r1)}L${f(cx + Math.cos(th) * r2)} ${f(cy + Math.sin(th) * r2)}`;
  }
  out.push(`<path d="${barkTex}" stroke="${bark.hi}" stroke-width="2.2" opacity=".55" stroke-linecap="round"/>`);
  // Light edge on the upper-left of the bark
  out.push(`<path d="${loop(cx, cy, outerR - 1.5, harm, 0.05)}" fill="none" stroke="${bark.hi}" stroke-width="2" opacity=".5" stroke-dasharray="${f(outerR * 2.2)} ${f(outerR * 6)}" stroke-dashoffset="${f(outerR * 4.4)}"/>`);

  // Growing ring (this year, sapwood)
  out.push(`<path d="${loop(cx, cy, growR, harm, 0.05)}" fill="#ffefc9"/>`);

  // Rings, outermost first so inner ones paint over
  for (let i = rings.length - 1; i >= 0; i--) {
    const t = rings.length <= 1 ? 0.3 : i / (rings.length - 1);
    const wob = 0.012 + 0.04 * (radii[i] / maxR);
    const col = ramp(WOOD, 0.08 + t * 0.85);
    out.push(`<path d="${loop(cx, cy, radii[i], harm, wob)}" fill="${col}" stroke="${mix(col, "#3a1602", 0.55)}" stroke-width="${f(1.2 + (1 - t) * 1.2)}"/>`);
  }
  // Halving rings glow
  for (let i = 0; i < rings.length; i++) {
    if (!rings[i].halving) continue;
    const wob = 0.012 + 0.04 * (radii[i] / maxR);
    const d = loop(cx, cy, radii[i], harm, wob);
    out.push(`<path d="${d}" fill="none" stroke="#ffcf6a" stroke-width="14" opacity=".9" filter="url(#${p}glow)"/>`);
    out.push(`<path d="${d}" fill="none" stroke="#fff4d6" stroke-width="3"/>`);
  }
  // Pith
  out.push(`<circle cx="${cx}" cy="${cy}" r="${pith}" fill="#7a3305"/>`);
  out.push(`<circle cx="${cx}" cy="${cy}" r="${pith * 2.2}" fill="url(#${p}core)" opacity=".55"/>`);

  // Cracks (radial checks), unique per tree
  const nc = 2 + Math.floor(r() * 3);
  let cracks = "";
  for (let i = 0; i < nc; i++) {
    const th = r() * Math.PI * 2;
    const len = (0.25 + r() * 0.45) * growR;
    const r0 = growR - len;
    const bend = (r() - 0.5) * 0.12;
    cracks += `M${f(cx + Math.cos(th) * growR)} ${f(cy + Math.sin(th) * growR)}Q${f(cx + Math.cos(th + bend) * (r0 + len / 2))} ${f(cy + Math.sin(th + bend) * (r0 + len / 2))} ${f(cx + Math.cos(th) * r0)} ${f(cy + Math.sin(th) * r0)}`;
  }
  if (rings.length > 2) out.push(`<path d="${cracks}" stroke="#2a0f02" stroke-width="2.4" fill="none" opacity=".55" stroke-linecap="round"/>`);

  // Leaves: canopy around the upper arc; count = stack health
  const keep = opts.leafKeep ?? 1;
  const nLeaves = Math.round(a.leaves * keep);
  let leaves = "";
  for (let i = 0; i < nLeaves; i++) {
    const th = -Math.PI / 2 + (r() - 0.5) * Math.PI * 1.5;
    const rr = outerR + 10 + r() * 36;
    const x = cx + Math.cos(th) * rr, y = cy + Math.sin(th) * rr;
    const rot = (th * 180) / Math.PI + 90 + (r() - 0.5) * 50;
    const s = 0.7 + r() * 0.7;
    const c = r() > 0.4 ? "#8fd0ff" : "#b8f0d8";
    leaves += `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${f(s)})" d="M0 -14C8 -8 8 6 0 14C-8 6 -8 -8 0 -14Z" fill="${c}" opacity="${f(0.55 + r() * 0.4)}"/>`;
  }
  if (!bare) out.push(`<g>${leaves}</g>`);

  if (opts.label !== false && !bare) {
    const tn = TIERS[a.tier].name;
    const h = a.halvingsSurvived.length;
    out.push(`<g font-family="Fraunces, Georgia, 'Times New Roman', serif" text-anchor="middle">
<text x="500" y="905" fill="#ffe6b0" font-size="46" font-weight="600">${tn} · ${a.rings} ${a.rings === 1 ? "ring" : "rings"}</text>
<text x="500" y="948" fill="#8fd0ff" font-size="22" letter-spacing="1">${h} ${h === 1 ? "halving" : "halvings"} survived · RINGS</text>
</g>`);
  }
  out.push(`</svg>`);
  return out.join("");
}

/** Metaplex-style JSON metadata for the badge. Deliberately leaves out any BTC address. */
export function badgeMetadata(a: TreeAnalysis, opts: { seed: string; image: string; commitment: string }) {
  return {
    name: `RINGS · ${TIERS[a.tier].name} · ${a.rings} rings`,
    symbol: "RINGS",
    description:
      "A soulbound proof of Bitcoin held over time. Every ring is a year the holder's coins stayed put. No Bitcoin address is stored or shown.",
    image: opts.image,
    attributes: [
      { trait_type: "Tier", value: TIERS[a.tier].name },
      { trait_type: "Rings", value: a.rings },
      { trait_type: "Halvings survived", value: a.halvingsSurvived.length },
      { trait_type: "Commitment", value: opts.commitment },
    ],
  };
}
