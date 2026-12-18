/** Rasterise a tree SVG to PNG (Node only) for NFT metadata `image`. */
import { Resvg } from "@resvg/resvg-js";
export function toPng(svg: string, width = 1000): Buffer {
  return new Resvg(svg, { fitTo: { mode: "width", value: width }, font: { loadSystemFonts: true, defaultFontFamily: "serif" } }).render().asPng();
}
