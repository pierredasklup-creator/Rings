// Builds site/dist/index.html: bundles the real RINGS core (calculator + renderer)
// into the page so the website draws trees with exactly the same code as the NFT images.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const { build } = createRequire(join(here, "../core/package.json"))("esbuild");
const r = await build({
  entryPoints: [join(here, "../core/src/browser.ts")],
  bundle: true, format: "iife", globalName: "RC", minify: true, write: false, target: "es2019",
});
const core = r.outputFiles[0].text;
const html = readFileSync(join(here, "src.html"), "utf8").replace("/*__CORE__*/", () => core);
mkdirSync(join(here, "dist"), { recursive: true });
writeFileSync(join(here, "dist/index.html"), html);
// Standalone version for Vercel / any static host: full document skeleton.
const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta property="og:title" content="RINGS · your Bitcoin, grown into a tree">
<meta property="og:description" content="Prove how much Bitcoin you hold, and how long you've held it, without moving a single sat. Every year you held is a ring.">
<meta property="og:type" content="website">
<meta property="og:url" content="https://rings-psi.vercel.app/">
<meta property="og:image" content="https://rings-psi.vercel.app/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A glowing Bitcoin tree-ring cross-section under a Solana aurora: How old is your Bitcoin?">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="RINGS · your Bitcoin, grown into a tree">
<meta name="twitter:description" content="Prove how long you've held your Bitcoin without moving a sat. Every year you held is a ring.">
<meta name="twitter:image" content="https://rings-psi.vercel.app/og.png">
<style>body{margin:0}[hidden]{display:none!important}img{max-width:100%}</style>
</head>
<body>
${html}
</body>
</html>`;
mkdirSync(join(here, "public"), { recursive: true });
writeFileSync(join(here, "public/index.html"), page);
console.log("dist/index.html", (html.length / 1024).toFixed(1) + " KB");

// Split version for Vercel (site/vercel/): index.html + core.js + app.js. This is what is live.
{
  const src = readFileSync(join(here, "src.html"), "utf8");
  const last = src.lastIndexOf("<script>\n{"), end = src.lastIndexOf("</script>");
  const app = src.slice(last + 8, end).trim() + "\n";
  const body = src.slice(0, last)
    .replace("<script>/*__CORE__*/</script>", '<script src="core.js"></script>')
    .replace(/<meta name="claude:(search|viewport-fit-sides)"[^>]*>\n/g, "") + '<script src="app.js"></script>\n';
  const head = page.slice(0, page.indexOf("<body>") + 6);
  const coreReadable = (await build({ entryPoints: [join(here, "../core/src/browser.ts")], bundle: true, format: "iife", globalName: "RC", write: false, target: "es2019", legalComments: "none" })).outputFiles[0].text;
  mkdirSync(join(here, "vercel"), { recursive: true });
  writeFileSync(join(here, "vercel/index.html"), head + "\n" + body + "</body>\n</html>\n");
  writeFileSync(join(here, "vercel/app.js"), app);
  writeFileSync(join(here, "vercel/core.js"), coreReadable);
  console.log("vercel/ written");
}


// Browser signature checker (bip322-js), loaded only when someone verifies their own wallet.
{
  const req = createRequire(join(here, "../core/package.json"));
  const r = await build({ entryPoints: [join(here, "../core/src/verify-browser.ts")], bundle: true, format: "iife", globalName: "RV", minify: true, platform: "browser", target: "es2020", inject: [join(here, "../core/src/buffer-shim.ts")], define: { global: "globalThis" }, write: false, legalComments: "none" });
  writeFileSync(join(here, "vercel/verify.js"), r.outputFiles[0].text);
  writeFileSync(join(here, "dist/verify.js"), r.outputFiles[0].text);

  // Link-preview image (1200x630) rendered with the real tree renderer.
  const RC = new Function(core + ";return RC;")();
  const NOW = Math.floor(Date.UTC(2026, 11, 18) / 1000);
  const a = RC.analyze(RC.sampleUtxos("rings-hero", { firstYear: 2013, btc: 6.5, count: 7, now: NOW }), NOW);
  const tree = RC.renderTree(a, { seed: "rings-hero", now: NOW, label: false, idPrefix: "og" }).replace(/^<svg /, '<svg x="640" y="0" ');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1020"/><stop offset=".7" stop-color="#07060a"/><stop offset="1" stop-color="#140b05"/></linearGradient>
<linearGradient id="au" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#14f195" stop-opacity=".35"/><stop offset=".5" stop-color="#8fd0ff" stop-opacity=".25"/><stop offset="1" stop-color="#9945ff" stop-opacity=".4"/></linearGradient>
<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="m"><rect width="1200" height="260" fill="url(#fade)"/></mask>
<linearGradient id="fire" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff1c9"/><stop offset=".35" stop-color="#ffc65a"/><stop offset=".75" stop-color="#f7931a"/><stop offset="1" stop-color="#d9480f"/></linearGradient></defs>
<rect width="1200" height="630" fill="url(#bg)"/><rect width="1200" height="260" fill="url(#au)" mask="url(#m)"/>
<radialGradient id="rm" cx=".5" cy=".47" r=".5"><stop offset=".72" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><mask id="tm"><rect x="600" y="-10" width="680" height="680" fill="url(#rm)"/></mask><g mask="url(#tm)"><svg x="600" y="-10" width="680" height="680" viewBox="0 0 1000 1000">${tree.replace(/^<svg x="640" y="0" /, "<svg ")}</svg></g>
<g font-family="Fraunces 144pt" font-weight="700"><text x="72" y="250" font-size="70" fill="#f5efe4">Your Bitcoin,</text><text x="72" y="338" font-size="70" fill="#f5efe4">grown into a <tspan fill="url(#fire)">tree.</tspan></text></g>
<g font-family="Inter"><text x="74" y="410" font-size="28" fill="#c9c2d6">Every year you held is a ring.</text><text x="74" y="450" font-size="28" fill="#c9c2d6">Proven on Solana. Not a sat moved.</text></g>
<g font-family="JetBrains Mono"><text x="74" y="140" font-size="24" fill="#ffc65a" letter-spacing="6">RINGS</text><text x="74" y="560" font-size="22" fill="#8fd0ff">rings-psi.vercel.app</text></g></svg>`;
  const { Resvg } = req("@resvg/resvg-js");
  const png = new Resvg(svg, { fitTo: { mode: "width", value: 1200 }, font: { fontFiles: [join(here, "assets/Fraunces-Bold.ttf")], loadSystemFonts: true, defaultFontFamily: "Inter" } }).render().asPng();
  writeFileSync(join(here, "vercel/og.png"), png);
  console.log("verify.js + og.png written");
}
