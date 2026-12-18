"use strict";
var RC = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // ../core/src/browser.ts
  var browser_exports = {};
  __export(browser_exports, {
    BARK: () => BARK,
    DAY: () => DAY,
    HALVINGS: () => HALVINGS,
    MAX_RINGS: () => MAX_RINGS,
    MESSAGE_FOOTER: () => MESSAGE_FOOTER,
    MESSAGE_HEADER: () => MESSAGE_HEADER,
    RING_MIN_SATS: () => RING_MIN_SATS,
    SATS_PER_BTC: () => SATS_PER_BTC,
    TIERS: () => TIERS,
    YEAR: () => YEAR,
    airdropWeight: () => airdropWeight,
    analyze: () => analyze,
    badgeMetadata: () => badgeMetadata,
    buildMessage: () => buildMessage,
    dedupe: () => dedupe,
    hash32: () => hash32,
    parseMessage: () => parseMessage,
    qualifies: () => qualifies,
    renderTree: () => renderTree,
    rng: () => rng,
    sampleUtxos: () => sampleUtxos,
    tierFor: () => tierFor
  });

  // ../core/src/calc.ts
  var SATS_PER_BTC = 1e8;
  var DAY = 86400;
  var YEAR = Math.round(365.2425 * DAY);
  var RING_MIN_SATS = 1e5;
  var MAX_RINGS = 32;
  var HALVINGS = [
    { height: 21e4, time: 1354116278, label: "2012" },
    // 2012-11-28
    { height: 42e4, time: 1468082773, label: "2016" },
    // 2016-07-09
    { height: 63e4, time: 1589225023, label: "2020" },
    // 2020-05-11
    { height: 84e4, time: 1713571767, label: "2024" },
    // 2024-04-20
    { height: 105e4, time: 1838e6, label: "2028" }
    // ~2028 (estimate)
  ];
  var TIERS = [
    { id: 0, name: "Seed", minSats: 0 },
    { id: 1, name: "Sapling", minSats: 1e6 },
    // 0.01 BTC
    { id: 2, name: "Oak", minSats: 1e7 },
    // 0.1 BTC
    { id: 3, name: "Redwood", minSats: 1e8 },
    // 1 BTC
    { id: 4, name: "Sequoia", minSats: 1e9 }
    // 10 BTC
  ];
  function tierFor(sats) {
    let t = 0;
    for (const tier of TIERS) if (sats >= tier.minSats) t = tier.id;
    return t;
  }
  function airdropWeight(rings, tier, halvings) {
    var _a;
    const mult = (_a = [1, 1.25, 1.5, 1.75, 2][tier]) != null ? _a : 1;
    return round2((1 + Math.min(rings, MAX_RINGS)) * mult * (1 + 0.1 * halvings));
  }
  function round2(n) {
    return Math.round(n * 100) / 100;
  }
  function dedupe(utxos) {
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const u of utxos) {
      const k = `${u.txid}:${u.vout}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(u);
    }
    return out;
  }
  function analyze(utxosIn, now = Math.floor(Date.now() / 1e3)) {
    var _a;
    const utxos = dedupe(utxosIn).filter((u) => Number.isFinite(u.value) && u.value > 0);
    let sats = 0;
    let weighted = 0;
    for (const u of utxos) {
      sats += u.value;
      const t = (_a = u.blockTime) != null ? _a : now;
      weighted += u.value * Math.max(0, now - Math.min(t, now));
    }
    const coinDays = weighted / SATS_PER_BTC / DAY;
    const avgAgeDays = sats > 0 ? weighted / sats / DAY : 0;
    const eligible = utxos.filter((u) => u.value >= RING_MIN_SATS && u.blockTime != null && u.blockTime <= now).sort((a, b) => a.blockTime - b.blockTime);
    const oldestTime = eligible.length ? eligible[0].blockTime : null;
    const rings = oldestTime == null ? 0 : Math.min(MAX_RINGS, Math.floor((now - oldestTime) / YEAR));
    const ringList = [];
    const halvingsSurvived = [];
    if (oldestTime != null) {
      for (let k = 1; k <= rings; k++) {
        const start = oldestTime + (k - 1) * YEAR;
        const end = oldestTime + k * YEAR;
        let held = 0;
        for (const u of eligible) if (u.blockTime <= end) held += u.value;
        const h = HALVINGS.find((x) => x.time > start && x.time <= end && x.time <= now);
        ringList.push({ index: k, start, end, heldSats: held, halving: h ? h.label : null });
      }
      for (const h of HALVINGS) {
        if (h.time > now) continue;
        let heldAtHalving = 0;
        for (const u of eligible) if (u.blockTime < h.time) heldAtHalving += u.value;
        if (heldAtHalving >= RING_MIN_SATS) halvingsSurvived.push(h.label);
      }
    }
    const tier = tierFor(sats);
    const leaves = sats <= 0 ? 0 : Math.max(1, Math.min(64, Math.round(8 * Math.log10(1 + sats / 1e4))));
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
      weight: airdropWeight(rings, tier, halvingsSurvived.length)
    };
  }
  function qualifies(a, rule) {
    var _a, _b, _c;
    return a.tier >= ((_a = rule.minTier) != null ? _a : 0) && a.rings >= ((_b = rule.minRings) != null ? _b : 0) && a.halvingsSurvived.length >= ((_c = rule.minHalvings) != null ? _c : 0);
  }
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = a + 1831565813 >>> 0;
      let t = a;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hash32(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function sampleUtxos(seed, opts = {}) {
    var _a, _b, _c, _d;
    const r = rng(hash32(seed));
    const now = (_a = opts.now) != null ? _a : Math.floor(Date.now() / 1e3);
    const firstYear = (_b = opts.firstYear) != null ? _b : 2013 + Math.floor(r() * 12);
    const start = Date.UTC(firstYear, Math.floor(r() * 12), 1 + Math.floor(r() * 27)) / 1e3;
    const total = Math.round(((_c = opts.btc) != null ? _c : 10 ** (r() * 4 - 2.5)) * SATS_PER_BTC);
    const count = (_d = opts.count) != null ? _d : 2 + Math.floor(r() * 7);
    const parts = Array.from({ length: count }, () => 0.2 + r());
    const sum = parts.reduce((a, b) => a + b, 0);
    const out = [];
    for (let i = 0; i < count; i++) {
      const t = i === 0 ? start : start + Math.floor(r() * Math.max(1, now - start - DAY));
      out.push({
        txid: "sample" + hash32(seed + i).toString(16).padStart(8, "0") + "0".repeat(50),
        vout: i,
        value: Math.max(546, Math.round(total * parts[i] / sum)),
        blockTime: Math.min(t, now - DAY)
      });
    }
    return out;
  }

  // ../core/src/render.ts
  var BARK = [
    { tier: "Seed", base: "#6e5136", hi: "#a07a52" },
    { tier: "Sapling", base: "#5c4630", hi: "#9c8160" },
    { tier: "Oak", base: "#4a3423", hi: "#86664a" },
    { tier: "Redwood", base: "#6a2a1a", hi: "#b4583a" },
    { tier: "Sequoia", base: "#5a1f16", hi: "#d0704a" }
  ];
  var WOOD = ["#a8480a", "#d96f0f", "#f7931a", "#ffb340", "#ffd27a", "#ffe6b0"];
  function hex(c) {
    const n = parseInt(c.slice(1), 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function mix(a, b, t) {
    const x = hex(a), y = hex(b);
    const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
    return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  }
  function ramp(stops, t) {
    const s = Math.max(0, Math.min(1, t)) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(s));
    return mix(stops[i], stops[i + 1], s - i);
  }
  var f = (n) => (Math.round(n * 10) / 10).toString();
  function loop(cx, cy, r, harm, wob, steps = 96) {
    let d = "";
    for (let i = 0; i <= steps; i++) {
      const th = i / steps * Math.PI * 2;
      let k = 1;
      for (const [n, amp, ph] of harm) k += wob * amp * Math.sin(n * th + ph);
      const x = cx + Math.cos(th) * r * k;
      const y = cy + Math.sin(th) * r * k;
      d += (i ? "L" : "M") + f(x) + " " + f(y);
    }
    return d + "Z";
  }
  function renderTree(a, opts) {
    var _a, _b, _c, _d, _e, _f;
    const S = 1e3;
    const size = (_a = opts.size) != null ? _a : 1e3;
    const p = (_b = opts.idPrefix) != null ? _b : "r" + (hash32(opts.seed) % 1e6).toString(36);
    const r = rng(hash32("rings:" + opts.seed));
    const now = (_c = opts.now) != null ? _c : Math.floor(Date.now() / 1e3);
    const total = a.ringList.length;
    const shown = Math.max(0, Math.min(total, (_d = opts.upToRing) != null ? _d : total));
    const rings = a.ringList.slice(0, shown);
    const bark = (_e = BARK[a.tier]) != null ? _e : BARK[0];
    const cx = 500, cy = 468;
    const harm = [];
    for (let n = 2; n <= 6; n++) harm.push([n, (0.5 + r()) / (n * 1.6), r() * Math.PI * 2]);
    const pith = 16;
    const barkW = 22 + a.tier * 3;
    const maxR = 318;
    const widths = rings.map((g) => (0.4 + Math.log10(1 + g.heldSats / 1e5)) * (0.8 + 0.4 * r()));
    const partialFrac = a.oldestTime == null ? 0 : Math.min(1, (now - a.oldestTime) % YEAR / YEAR);
    const partialW = a.sats > 0 ? 0.35 + 0.65 * partialFrac : 0;
    const sumW = widths.reduce((x, y) => x + y, 0) + partialW * 1.2 + 1e-4;
    const avail = maxR - pith - barkW;
    const fill = Math.min(1, 0.32 + 0.68 * Math.min(1, (total + 1) / 12));
    const scale = avail * fill / sumW;
    const radii = [];
    let acc = pith;
    for (const w of widths) radii.push(acc += w * scale);
    const growR = acc + partialW * 1.2 * scale;
    const outerR = growR + barkW;
    const out = [];
    out.push(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${S} ${S}" role="img" aria-label="${TIERS[a.tier].name} tree with ${a.rings} rings">`
    );
    out.push(`<defs>
<radialGradient id="${p}sky" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="#14203a"/><stop offset=".55" stop-color="#0b0d18"/><stop offset="1" stop-color="#07060a"/></radialGradient>
<radialGradient id="${p}halo" cx="50%" cy="50%" r="50%"><stop offset=".55" stop-color="#8fd0ff" stop-opacity=".16"/><stop offset="1" stop-color="#8fd0ff" stop-opacity="0"/></radialGradient>
<radialGradient id="${p}core" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff2c8"/><stop offset="1" stop-color="#f7931a" stop-opacity="0"/></radialGradient>
<filter id="${p}glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>
</defs>`);
    const bare = !!opts.bare;
    if (!bare) out.push(`<rect width="${S}" height="${S}" fill="url(#${p}sky)"/>`);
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
    if (!bare) out.push(`<ellipse cx="${cx}" cy="${f(cy + outerR + 34)}" rx="${f(outerR * 0.9)}" ry="18" fill="#000" opacity=".45"/>`);
    out.push(`<path d="${loop(cx, cy, outerR, harm, 0.05)}" fill="${bark.base}"/>`);
    let barkTex = "";
    const nb = 140;
    for (let i = 0; i < nb; i++) {
      const th = i / nb * Math.PI * 2 + r() * 0.03;
      const r1 = growR + 2 + r() * 4, r2 = outerR - r() * 6;
      barkTex += `M${f(cx + Math.cos(th) * r1)} ${f(cy + Math.sin(th) * r1)}L${f(cx + Math.cos(th) * r2)} ${f(cy + Math.sin(th) * r2)}`;
    }
    out.push(`<path d="${barkTex}" stroke="${bark.hi}" stroke-width="2.2" opacity=".55" stroke-linecap="round"/>`);
    out.push(`<path d="${loop(cx, cy, outerR - 1.5, harm, 0.05)}" fill="none" stroke="${bark.hi}" stroke-width="2" opacity=".5" stroke-dasharray="${f(outerR * 2.2)} ${f(outerR * 6)}" stroke-dashoffset="${f(outerR * 4.4)}"/>`);
    out.push(`<path d="${loop(cx, cy, growR, harm, 0.05)}" fill="#ffefc9"/>`);
    for (let i = rings.length - 1; i >= 0; i--) {
      const t = rings.length <= 1 ? 0.3 : i / (rings.length - 1);
      const wob = 0.012 + 0.04 * (radii[i] / maxR);
      const col = ramp(WOOD, 0.08 + t * 0.85);
      out.push(`<path d="${loop(cx, cy, radii[i], harm, wob)}" fill="${col}" stroke="${mix(col, "#3a1602", 0.55)}" stroke-width="${f(1.2 + (1 - t) * 1.2)}"/>`);
    }
    for (let i = 0; i < rings.length; i++) {
      if (!rings[i].halving) continue;
      const wob = 0.012 + 0.04 * (radii[i] / maxR);
      const d = loop(cx, cy, radii[i], harm, wob);
      out.push(`<path d="${d}" fill="none" stroke="#ffcf6a" stroke-width="14" opacity=".9" filter="url(#${p}glow)"/>`);
      out.push(`<path d="${d}" fill="none" stroke="#fff4d6" stroke-width="3"/>`);
    }
    out.push(`<circle cx="${cx}" cy="${cy}" r="${pith}" fill="#7a3305"/>`);
    out.push(`<circle cx="${cx}" cy="${cy}" r="${pith * 2.2}" fill="url(#${p}core)" opacity=".55"/>`);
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
    const keep = (_f = opts.leafKeep) != null ? _f : 1;
    const nLeaves = Math.round(a.leaves * keep);
    let leaves = "";
    for (let i = 0; i < nLeaves; i++) {
      const th = -Math.PI / 2 + (r() - 0.5) * Math.PI * 1.5;
      const rr = outerR + 10 + r() * 36;
      const x = cx + Math.cos(th) * rr, y = cy + Math.sin(th) * rr;
      const rot = th * 180 / Math.PI + 90 + (r() - 0.5) * 50;
      const s = 0.7 + r() * 0.7;
      const c = r() > 0.4 ? "#8fd0ff" : "#b8f0d8";
      leaves += `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${f(s)})" d="M0 -14C8 -8 8 6 0 14C-8 6 -8 -8 0 -14Z" fill="${c}" opacity="${f(0.55 + r() * 0.4)}"/>`;
    }
    if (!bare) out.push(`<g>${leaves}</g>`);
    if (opts.label !== false && !bare) {
      const tn = TIERS[a.tier].name;
      const h = a.halvingsSurvived.length;
      out.push(`<g font-family="Fraunces, Georgia, 'Times New Roman', serif" text-anchor="middle">
<text x="500" y="905" fill="#ffe6b0" font-size="46" font-weight="600">${tn} \xB7 ${a.rings} ${a.rings === 1 ? "ring" : "rings"}</text>
<text x="500" y="948" fill="#8fd0ff" font-size="22" letter-spacing="1">${h} ${h === 1 ? "halving" : "halvings"} survived \xB7 RINGS</text>
</g>`);
    }
    out.push(`</svg>`);
    return out.join("");
  }
  function badgeMetadata(a, opts) {
    return {
      name: `RINGS \xB7 ${TIERS[a.tier].name} \xB7 ${a.rings} rings`,
      symbol: "RINGS",
      description: "A soulbound proof of Bitcoin held over time. Every ring is a year the holder's coins stayed put. No Bitcoin address is stored or shown.",
      image: opts.image,
      attributes: [
        { trait_type: "Tier", value: TIERS[a.tier].name },
        { trait_type: "Rings", value: a.rings },
        { trait_type: "Halvings survived", value: a.halvingsSurvived.length },
        { trait_type: "Commitment", value: opts.commitment }
      ]
    };
  }

  // ../core/src/message.ts
  var MESSAGE_HEADER = "RINGS v1: prove my Bitcoin, move nothing.";
  var MESSAGE_FOOTER = "Signing this does not move funds or approve any transaction.";
  function buildMessage(c) {
    return [
      MESSAGE_HEADER,
      `Bitcoin address: ${c.btcAddress}`,
      `Solana wallet: ${c.solanaWallet}`,
      `Nonce: ${c.nonce}`,
      `Issued: ${c.issuedAt}`,
      MESSAGE_FOOTER
    ].join("\n");
  }
  function parseMessage(msg) {
    const lines = msg.replace(/\r\n/g, "\n").split("\n");
    if (lines.length !== 6 || lines[0] !== MESSAGE_HEADER || lines[5] !== MESSAGE_FOOTER) return null;
    const get = (i, k) => lines[i].startsWith(k + ": ") ? lines[i].slice(k.length + 2) : null;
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
  return __toCommonJS(browser_exports);
})();
