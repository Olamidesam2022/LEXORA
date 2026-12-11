#!/usr/bin/env node
/**
 * Generates every Wigbook brand asset from the hand-written mark geometry in
 * src/components/brand/wigbook-mark.ts, so all sizes and formats match.
 *
 *   npm run brand:assets
 *
 * Outputs
 *   public/brand/wigbook-mark.svg, wigbook-logo.svg, wigbook-logo-light.svg, wigbook-logo-dark.svg
 *   public/favicon.svg, favicon.ico (16/32/48), favicon-32x32.png, apple-touch-icon.png (180),
 *   public/icon-192.png, icon-512.png, icon-maskable-512.png, og-image.png (1200×630)
 *   android/app/src/main/res/mipmap-[density], drawable-[orientation-density]/splash.png
 *   ios/App/App/Assets.xcassets/AppIcon.appiconset, Splash.imageset
 *
 * The wordmark is converted to outlines with opentype.js (Manrope ExtraBold,
 * the app's UI font), so the SVGs render identically without the font installed.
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
  WIGBOOK_MARK_PALETTES,
  wigbookMarkSvgBody,
} from "../src/components/brand/wigbook-mark.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const out = (...p) => path.join(root, ...p);

const loadFont = (weight) =>
  opentype.parse(readFileSync(require.resolve(`@fontsource/manrope/files/manrope-latin-${weight}-normal.woff`)).buffer);
const fontBold = loadFont(800);
const fontMedium = loadFont(600);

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

/** Mark scaled to `size` at (x, y). */
const placedMark = (x, y, size, fullBleed = false, palette = WIGBOOK_MARK_PALETTES.tile) =>
  `<g transform="translate(${fmt(x)} ${fmt(y)}) scale(${fmt(size / 48)})">${wigbookMarkSvgBody(palette, fullBleed)}</g>`;

const markSvg = (fullBleed = false) => svgDoc(48, 48, wigbookMarkSvgBody(WIGBOOK_MARK_PALETTES.tile, fullBleed));

/** Horizontal lockup: mark + "Wigbook". Wordmark colour depends on the background it sits on. */
function logoSvg(textColor) {
  const h = 48;
  const gap = 12;
  const word = textPath(fontBold, "Wigbook", 30, 48 + gap, 34.5, textColor, -0.3);
  return svgDoc(48 + gap + word.width + 1, h, placedMark(0, 0, 48) + word.svg);
}

function ogImageSvg() {
  const W = 1200;
  const H = 630;
  const markSize = 168;
  const name = textPath(fontBold, "Wigbook", 50, 0, 0, C.charcoal, -0.5);
  const rest = textPath(fontMedium, " — Law Office Management System", 50, 0, 0, C.green);
  const lineW = name.width + rest.width;
  const startX = (W - lineW) / 2;
  const baseline = 440;
  const nameP = textPath(fontBold, "Wigbook", 50, startX, baseline, C.charcoal, -0.5);
  const restP = textPath(fontMedium, " — Law Office Management System", 50, startX + name.width, baseline, C.green);
  const body =
    `<rect width="${W}" height="${H}" fill="${C.parchment}"/>` +
    placedMark((W - markSize) / 2, 168, markSize) +
    nameP.svg +
    restP.svg +
    `<rect x="${(W - 96) / 2}" y="500" width="96" height="6" rx="3" fill="${C.brass}"/>`;
  return svgDoc(W, H, body, "Wigbook — Law Office Management System");
}

/** Mark centred on a solid background (splash screens, Android foreground layers). */
function centredSvg(w, h, markSize, background, fullBleed = false) {
  const bg = background ? `<rect width="${w}" height="${h}" fill="${background}"/>` : "";
  return svgDoc(w, h, bg + placedMark((w - markSize) / 2, (h - markSize) / 2, markSize, fullBleed));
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
    dir.writeUInt8(0, o + 2);
    dir.writeUInt8(0, o + 3);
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
  const mark = markSvg();
  await write("public/brand/wigbook-mark.svg", mark);
  await write("public/brand/wigbook-logo.svg", logoSvg(C.charcoal));
  await write("public/brand/wigbook-logo-light.svg", logoSvg(C.charcoal));
  await write("public/brand/wigbook-logo-dark.svg", logoSvg(C.parchment));
  await write("public/favicon.svg", mark);
  const og = ogImageSvg();
  await write("public/brand/og-image.svg", og);

  // Web rasters
  const fullBleed = markSvg(true);
  await write("public/favicon.ico", ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(mark, size) })))));
  await write("public/favicon-32x32.png", await png(mark, 32));
  await write("public/apple-touch-icon.png", await png(fullBleed, 180));
  await write("public/icon-192.png", await png(mark, 192));
  await write("public/icon-512.png", await png(mark, 512));
  // Maskable: mark inside the 80% safe zone on a full-bleed green field.
  await write("public/icon-maskable-512.png", await png(centredSvg(512, 512, 400, C.green, true), 512));
  await write("public/og-image.png", await png(og, 1200, 630));

  // Android launcher icons
  const res = "android/app/src/main/res";
  const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(densities)) {
    const icon = Math.round(48 * k);
    const fg = Math.round(108 * k);
    await write(`${res}/mipmap-${d}/ic_launcher.png`, await png(mark, icon));
    await write(
      `${res}/mipmap-${d}/ic_launcher_round.png`,
      // Mark inset so the page corners stay inside the circle.
      await png(centredSvg(48, 48, 38, C.green, true), icon, icon, (s) => s.composite([{ input: circleMask(icon), blend: "dest-in" }])),
    );
    // Adaptive foreground: 108dp canvas, artwork within the 66dp safe zone; background colour set in values.
    await write(`${res}/mipmap-${d}/ic_launcher_foreground.png`, await png(centredSvg(108, 108, 66, null, true), fg));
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
    const size = Math.round(Math.min(w, h) * 0.32);
    await write(`${res}/${dir}/splash.png`, await png(centredSvg(w, h, size, C.green), w, h));
  }

  // iOS
  const xc = "ios/App/App/Assets.xcassets";
  await write(`${xc}/AppIcon.appiconset/AppIcon-512@2x.png`, await png(fullBleed, 1024, 1024, (s) => s.flatten({ background: C.green })));
  const iosSplash = await png(centredSvg(2732, 2732, 560, C.green), 2732);
  for (const f of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) {
    await write(`${xc}/Splash.imageset/${f}`, iosSplash);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
