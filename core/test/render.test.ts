import { describe, it, expect } from "vitest";
import { analyze, sampleUtxos } from "../src/calc";
import { renderTree, badgeMetadata } from "../src/render";
import { toPng } from "../src/png";
import { writeFileSync, mkdirSync } from "node:fs";

const NOW = Date.UTC(2026, 11, 18) / 1000;

describe("renderTree", () => {
  const a = analyze(sampleUtxos("og", { firstYear: 2014, btc: 3.2, now: NOW }), NOW);
  it("is deterministic for the same seed", () => {
    expect(renderTree(a, { seed: "abc", now: NOW })).toBe(renderTree(a, { seed: "abc", now: NOW }));
  });
  it("differs for different seeds", () => {
    expect(renderTree(a, { seed: "abc", now: NOW })).not.toBe(renderTree(a, { seed: "abd", now: NOW }));
  });
  it("draws one path per ring plus a glow for each halving ring", () => {
    const svg = renderTree(a, { seed: "abc", now: NOW });
    expect(svg.startsWith("<svg")).toBe(true);
    expect((svg.match(/stroke="#fff4d6"/g) || []).length).toBe(a.ringList.filter((r) => r.halving).length);
    expect(svg).toContain(`${a.rings} rings`);
  });
  it("never leaks a Bitcoin address", () => {
    const svg = renderTree(a, { seed: "commit", now: NOW });
    expect(svg).not.toMatch(/bc1|tb1/);
    const md = badgeMetadata(a, { seed: "commit", image: "ipfs://x", commitment: "ff" });
    expect(JSON.stringify(md)).not.toMatch(/bc1/);
  });
  it("renders a valid PNG", () => {
    const png = toPng(renderTree(a, { seed: "abc", now: NOW }), 400);
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    mkdirSync("out", { recursive: true });
    writeFileSync("out/sample-tree.png", png);
    writeFileSync("out/sample-tree.svg", renderTree(a, { seed: "abc", now: NOW }));
  });
  it("handles an empty wallet and a brand-new one", () => {
    expect(renderTree(analyze([], NOW), { seed: "x", now: NOW })).toContain("0 rings");
    const fresh = analyze([{ txid: "a", vout: 0, value: 5e5, blockTime: NOW - 86400 * 30 }], NOW);
    expect(renderTree(fresh, { seed: "x", now: NOW })).toContain("Seed");
  });
});
