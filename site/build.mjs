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
<meta name="twitter:card" content="summary">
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
