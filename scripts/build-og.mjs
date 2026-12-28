// Generates one 1200x630 Open Graph image per documented trail into
// public/og/trails/<slug>.png. Existing files are kept unless --force is passed
// so builds stay fast and the committed cards remain pixel-stable; run
// `npm run data:og` after editing a trail's name or headline figures.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalog = JSON.parse(fs.readFileSync(path.join(root, "public", "data", "catalog.json"), "utf8"));
const outDir = path.join(root, "public", "og", "trails");
const force = process.argv.includes("--force");
fs.mkdirSync(outDir, { recursive: true });

const PAPER = "#f4f4f2";
const INK = "#141414";
const MUTED = "#5f5f5a";
const FAINT = "#8d8d87";
const LINE = "#d9d9d3";
const ACCENT = "#b0482c";

const esc = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const num = (value) => Math.round(value).toLocaleString("en-US");

function wrap(text, maxChars, maxLines = 2) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxChars || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1].slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
    return kept;
  }
  return lines;
}

function buildCard(route) {
  const [mainRaw, ...rest] = route.name.split(" · ");
  const main = mainRaw || route.name;
  const sub = rest.join(" · ");

  const mainSize = main.length <= 15 ? 86 : main.length <= 24 ? 72 : 60;
  const mainLines = wrap(main, Math.floor(1040 / (mainSize * 0.5)));
  const subSize = 42;
  const subLines = sub ? wrap(sub, Math.floor(1040 / (subSize * 0.48)), 2) : [];

  let y = 232;
  const mainSvg = mainLines
    .map((line, index) => {
      const el = `<text x="64" y="${Math.round(y + index * mainSize * 0.98)}" font-family="Georgia, 'Times New Roman', serif" font-size="${mainSize}" fill="${INK}" letter-spacing="-1">${esc(line)}</text>`;
      return el;
    })
    .join("");
  y += (mainLines.length - 1) * mainSize * 0.98 + 62;
  const subSvg = subLines
    .map((line, index) => {
      const el = `<text x="64" y="${Math.round(y + index * subSize * 1.1)}" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="${subSize}" fill="${MUTED}">${esc(line)}</text>`;
      return el;
    })
    .join("");

  const stagesValue = route.stageCount > 0 ? `${route.stageCount} stages` : route.type;
  const stats = [
    ["DISTANCE", `${(route.distanceM / 1000).toFixed(1)} km`],
    ["ASCENT", `+${num(route.ascentM)} m`],
    ["HIGH POINT", `${num(route.maxElevationM)} m`],
    [route.stageCount > 0 ? "STAGES" : "TYPE", stagesValue],
  ];
  const statsSvg = stats
    .map(([label, value], index) => {
      const x = 64 + index * 270;
      return (
        `<text x="${x}" y="448" font-family="Arial, Helvetica, sans-serif" font-size="13" letter-spacing="2" fill="${FAINT}">${esc(label)}</text>` +
        `<text x="${x}" y="492" font-family="Arial, Helvetica, sans-serif" font-size="31" font-weight="600" fill="${INK}">${esc(value)}</text>`
      );
    })
    .join("");

  const meta = [route.continent, route.countries.join(", ")].filter(Boolean).join("  ·  ").toUpperCase();

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${PAPER}"/>
  <rect x="0" y="0" width="1200" height="6" fill="${INK}"/>
  <g transform="translate(64 52)">
    <path d="M2.2 16L7.6 6.4l2.7 4.8 2-3.4L17.8 16H2.2Z" transform="translate(0 -2) scale(1.5)" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="40" y="21" font-family="Georgia, 'Times New Roman', serif" font-size="27" fill="${INK}">Trail <tspan font-style="italic">Atlas</tspan></text>
  </g>
  <text x="1136" y="72" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="13" letter-spacing="2" fill="${FAINT}">${esc(meta)}</text>
  <line x1="64" y1="104" x2="1136" y2="104" stroke="${LINE}" stroke-width="1"/>
  <rect x="64" y="150" width="44" height="4" fill="${ACCENT}"/>
  ${mainSvg}
  ${subSvg}
  ${statsSvg}
  <line x1="64" y1="532" x2="1136" y2="532" stroke="${LINE}" stroke-width="1"/>
  <text x="64" y="574" font-family="Arial, Helvetica, sans-serif" font-size="17" fill="${MUTED}">Interactive map · elevation profile · stages</text>
  <text x="1136" y="574" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="17" fill="${INK}">trailatlas.vercel.app/trails/${esc(route.slug)}</text>
</svg>`;
}

let written = 0;
for (const route of catalog.routes) {
  const target = path.join(outDir, `${route.slug}.png`);
  if (!force && fs.existsSync(target)) continue;
  const svg = buildCard(route);
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: false }).toFile(target);
  written++;
}
console.log(`og cards → public/og/trails (${written} generated, ${catalog.routes.length} total)`);
