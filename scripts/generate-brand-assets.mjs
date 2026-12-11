#!/usr/bin/env node
/**
 * Generates every Wigbook brand asset from the hand-written mark geometry in
 * src/components/brand/wigbook-mark.ts, so all sizes and formats match.
 *
 *   npm run brand:assets
 *
 * Outputs
 *   public/brand/  wigbook-mark.svg (on light), wigbook-mark-dark.svg (on dark), wigbook-icon.svg (green tile),
 *                  wigbook-logo.svg = wigbook-logo-light.svg (on light), wigbook-logo-dark.svg (on dark), og-image.svg
 *   public/        favicon.svg, favicon.ico (16/32/48), favicon-32x32.png, apple-touch-icon.png (180),
 *                  icon-192.png, icon-512.png, icon-maskable-512.png, og-image.png (1200×630)
 *   android/app/src/main/res/mipmap-[density], drawable-[orientation-density]/splash.png
 *   ios/App/App/Assets.xcassets/AppIcon.appiconset, Splash.imageset
 *
 * The wordmark is converted to outlines with opentype.js (Manrope, the app's UI
 * font), so the SVGs render identically without the font installed.
 */
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import opentype from "opentype.js";
import sharp from "sharp";
import {
  WIGBOOK_COLORS as C,
  WIGBOOK_MARK_BOX as BOX,
  WIGBOOK_MARK_PALETTES as PALETTES,
  wigbookMarkStrokes,
  wigbookTileSvgBody,
} from "../src/components/brand/wigbook-mark.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const out = (...p) => path.join(root, ...p);

const loadFont = (weight) =>
  opentype.parse(readFileSync(require.resolve(`@fontsource/manrope/files/manrope-latin-${weight}-normal.woff`)).buffer);
const fontWord = loadFont(600);
const fontTag = loadFont(500);

const fmt = (n) => Number(n.toFixed(2));

/** Outlined text as an SVG path, with its measured width. */
function textPath(font, text, size, x, baseline, fill, letterSpacing = 0) {
  let cursor = x;
  const parts = [];
  for (const glyph of font.stringToGlyphs(text)) {
    parts.push(glyph.getPath(cursor, baseline, size).toPathData(2));
    cursor += (glyph.advanceWidth / font.unitsPerEm) * size + letterSpacing;
  }
  return { svg: `<path fill="${fill}" d="${parts.join("")}"/>`, width: cursor - letterSpacing - x };
}

const svgDoc = (w, h, body, title = "Wigbook") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt(w)} ${fmt(h)}" width="${fmt(w)}" height="${fmt(h)}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`;

/** Free-standing mark scaled to `height`, top-left at (x, y). Returns markup and width. */
function placedMark(x, y, height, palette) {
  const k = height / BOX.h;
  return {
    svg: `<g transform="translate(${fmt(x - BOX.x * k)} ${fmt(y - BOX.y * k)}) scale(${fmt(k)})">${wigbookMarkStrokes(palette)}</g>`,
    width: BOX.w * k,
  };
}

/** Tile icon (48×48 design) scaled to `size` at (x, y). */
const placedTile = (x, y, size, fullBleed = false) =>
  `<g transform="translate(${fmt(x)} ${fmt(y)}) scale(${fmt(size / 48)})">${wigbookTileSvgBody(fullBleed)}</g>`;

const markSvg = (palette) => {
  const m = placedMark(0, 0, BOX.h, palette);
  return svgDoc(m.width, BOX.h, m.svg);
};
const tileSvg = (fullBleed = false) => svgDoc(48, 48, wigbookTileSvgBody(fullBleed));

/** Horizontal lockup: mark + "Wigbook", as in the reference artwork. */
function logoSvg(palette, textColor) {
  const h = 46.4;
  const mark = placedMark(0, 0, h, palette);
  const gap = h * 0.36;
  const word = textPath(fontWord, "Wigbook", h * 0.8, mark.width + gap, h * 0.74, textColor, -0.3);
  return svgDoc(mark.width + gap + word.width + 1, h, mark.svg + word.svg);
}

function ogImageSvg() {
  const W = 1200;
  const H = 630;
  const markH = 150;
  const markW = (BOX.w / BOX.h) * markH;
  const mark = placedMark((W - markW) / 2, 150, markH, PALETTES.light);
  const size = 50;
  const nameW = textPath(fontWord, "Wigbook", size, 0, 0, C.green, -0.5).width;
  const restW = textPath(fontTag, " — Law Office Management System", size, 0, 0, C.charcoal).width;
  const startX = (W - nameW - restW) / 2;
  const baseline = 412;
  const body =
    `<rect width="${W}" height="${H}" fill="${C.parchment}"/>` +
    mark.svg +
    textPath(fontWord, "Wigbook", size, startX, baseline, C.green, -0.5).svg +
    textPath(fontTag, " — Law Office Management System", size, startX + nameW, baseline, C.charcoal).svg +
    `<rect x="${(W - 96) / 2}" y="462" width="96" height="6" rx="3" fill="${C.brass}"/>`;
  return svgDoc(W, H, body, "Wigbook — Law Office Management System");
}

/** Tile-style artwork centred on a solid background (splash screens, Android layers). */
function centredSvg(w, h, size, background, { fullBleed = false, bare = false } = {}) {
  const bg = background ? `<rect width="${w}" height="${h}" fill="${background}"/>` : "";
  if (!bare) return svgDoc(w, h, bg + placedTile((w - size) / 2, (h - size) / 2, size, fullBleed));
  // Bare: parchment mark only (no tile), `size` = mark width.
  const markH = (size * BOX.h) / BOX.w;
  const m = placedMark((w - size) / 2, (h - markH) / 2, markH, { ...PALETTES.tile, tile: null });
  return svgDoc(w, h, bg + m.svg);
}

/** Render SVG text to PNG at an exact pixel size. */
async function png(svg, width, height = width, extra = (s) => s) {
  const [, , vbW, vbH] = svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
  const density = Math.min(2400, Math.max(72, Math.ceil(72 * Math.max(width / vbW, height / vbH))));
  return extra(sharp(Buffer.from(svg), { density }).resize(width, height, { fit: "fill" })).png({ compressionLevel: 9 }).toBuffer();
}

/** ICO container holding PNG-encoded images (supported by every current browser and Windows Vista+). */
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const dir = Buffer.alloc(16 * images.length);
  let offset = 6 + dir.length;
  images.forEach(({ size, data }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(data.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += data.length;
  });
  return Buffer.concat([header, dir, ...images.map((im) => im.data)]);
}

async function write(rel, data) {
  const file = out(rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
  console.log("  wrote", rel);
}

const circleMask = (size) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`);

async function main() {
  console.log("Wigbook brand assets");

  // SVG sources
  await write("public/brand/wigbook-mark.svg", markSvg(PALETTES.light));
  await write("public/brand/wigbook-mark-dark.svg", markSvg(PALETTES.dark));
  const tile = tileSvg();
  await write("public/brand/wigbook-icon.svg", tile);
  const logoLight = logoSvg(PALETTES.light, C.green);
  await write("public/brand/wigbook-logo.svg", logoLight);
  await write("public/brand/wigbook-logo-light.svg", logoLight);
  await write("public/brand/wigbook-logo-dark.svg", logoSvg(PALETTES.dark, C.parchment));
  await write("public/favicon.svg", tile);
  const og = ogImageSvg();
  await write("public/brand/og-image.svg", og);

  // Web rasters
  const fullBleed = tileSvg(true);
  await write("public/favicon.ico", ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(tile, size) })))));
  await write("public/favicon-32x32.png", await png(tile, 32));
  await write("public/apple-touch-icon.png", await png(fullBleed, 180));
  await write("public/icon-192.png", await png(tile, 192));
  await write("public/icon-512.png", await png(tile, 512));
  // Maskable: mark inside the 80% safe zone on a full-bleed green field.
  await write("public/icon-maskable-512.png", await png(centredSvg(512, 512, 330, C.green, { bare: true }), 512));
  await write("public/og-image.png", await png(og, 1200, 630));

  // Android launcher icons
  const res = "android/app/src/main/res";
  const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(densities)) {
    const icon = Math.round(48 * k);
    const fg = Math.round(108 * k);
    await write(`${res}/mipmap-${d}/ic_launcher.png`, await png(tile, icon));
    await write(
      `${res}/mipmap-${d}/ic_launcher_round.png`,
      // Mark inset so it stays inside the circle.
      await png(centredSvg(48, 48, 34, C.green, { bare: true }), icon, icon, (s) => s.composite([{ input: circleMask(icon), blend: "dest-in" }])),
    );
    // Adaptive foreground: 108dp canvas, mark within the 66dp safe zone; background colour set in values.
    await write(`${res}/mipmap-${d}/ic_launcher_foreground.png`, await png(centredSvg(108, 108, 62, null, { bare: true }), fg));
  }

  // Android splash screens
  const splashes = {
    drawable: [480, 320],
    "drawable-land-mdpi": [480, 320],
    "drawable-land-hdpi": [800, 480],
    "drawable-land-xhdpi": [1280, 720],
    "drawable-land-xxhdpi": [1600, 960],
    "drawable-land-xxxhdpi": [1920, 1280],
    "drawable-port-mdpi": [320, 480],
    "drawable-port-hdpi": [480, 800],
    "drawable-port-xhdpi": [720, 1280],
    "drawable-port-xxhdpi": [960, 1600],
    "drawable-port-xxxhdpi": [1280, 1920],
  };
  for (const [dir, [w, h]] of Object.entries(splashes)) {
    const size = Math.round(Math.min(w, h) * 0.4);
    await write(`${res}/${dir}/splash.png`, await png(centredSvg(w, h, size, C.green, { bare: true }), w, h));
  }

  // iOS
  const xc = "ios/App/App/Assets.xcassets";
  await write(`${xc}/AppIcon.appiconset/AppIcon-512@2x.png`, await png(fullBleed, 1024, 1024, (s) => s.flatten({ background: C.green })));
  const iosSplash = await png(centredSvg(2732, 2732, 700, C.green, { bare: true }), 2732);
  for (const f of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) {
    await write(`${xc}/Splash.imageset/${f}`, iosSplash);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
