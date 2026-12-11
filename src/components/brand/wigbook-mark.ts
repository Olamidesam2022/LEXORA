/**
 * Wigbook mark geometry: single source of truth.
 *
 * Read by <WigbookLogo /> and by scripts/generate-brand-assets.mjs, so the
 * in-app logo, favicons, PWA/native icons and OG image are all drawn from the
 * same shapes. Keep this file dependency-free (the script loads it directly
 * with Node's type stripping).
 *
 * Concept: two mirrored "B"s form the pages of an open book; their stacked
 * bowls are the rolled curls of a barrister's wig; a central hairpin "W"
 * binds them. Monoline strokes, drawn on centre-lines.
 */

export const WIGBOOK_COLORS = {
  /** Deep legal green (logo primary). */
  green: "#1B5632",
  /** Warm brass accent: spines and middle curls. */
  brass: "#B08A50",
  /** Parchment: mark/wordmark colour on dark or green backgrounds. */
  parchment: "#F7F5EE",
  /** Near-black charcoal. */
  charcoal: "#1B211E",
} as const;

/** Stroke width of every line in the mark. */
export const WIGBOOK_STROKE = 5.4;

/** Tight bounds of the mark (stroke included) in its own coordinates. */
export const WIGBOOK_MARK_BOX = { x: 4.3, y: 3.8, w: 72, h: 46.4 } as const;

/** Square app-icon tile (48×48) that carries the mark. */
export const WIGBOOK_TILE = { size: 48, radius: 11, markWidth: 41 } as const;

/** The right-hand "B" is the left-hand one mirrored about x = MIRROR / 2. */
const MIRROR = 80.6;
const mx = (x: number) => +(MIRROR - x).toFixed(2);
const id = (x: number) => x;
type X = (x: number) => number;

const topBowl = (x: X, sweep: 0 | 1) => `M${x(27)} 6.5H${x(12.6)}A5.4 5.4 0 0 ${sweep} ${x(12.6)} 17.3H${x(27)}`;
const middleBowl = (x: X, sweep: 0 | 1) => `M${x(18)} 17.3H${x(16.2)}A9.1 9.1 0 0 ${sweep} ${x(16.2)} 35.5H${x(18)}`;
const spine = (x: X) => `M${x(24.4)} 3.8V42`;

export const WIGBOOK_PATHS = {
  /** Accent strokes (spines, middle curls), drawn first so the primary strokes sit on top. */
  accent: [spine(id), spine(mx), middleBowl(id, 0), middleBowl(mx, 1)],
  /** Primary strokes. */
  primary: [
    topBowl(id, 0),
    topBowl(mx, 1),
    // Left lower bowl sweeping up into the hairpin "W", which ends as a falling stroke.
    "M27 35.5H12.9A5.75 5.75 0 0 0 12.9 47H24.4C31.6 47 36.3 42.8 36.3 35.6V10.7A4 4 0 0 1 44.3 10.7V32.4",
    // Right lower bowl sweeping left into the base of the hairpin.
    `M${mx(27)} 35.5H${mx(12.9)}A5.75 5.75 0 0 1 ${mx(12.9)} 47H53C46.6 47 42.2 44.6 39.8 38.4`,
  ],
} as const;

/** Tapered tip of the hairpin's falling stroke (filled, primary colour). */
export const WIGBOOK_TIP = "M41.6 32.3C41.6 35.4 43.1 37.9 45.9 39.6C46.8 37.2 47 34.8 47 32.3Z";

export interface WigbookMarkPalette {
  primary: string;
  accent: string;
  /** Tile fill; null for the free-standing mark. */
  tile: string | null;
}

export const WIGBOOK_MARK_PALETTES = {
  /** On light backgrounds. */
  light: { primary: WIGBOOK_COLORS.green, accent: WIGBOOK_COLORS.brass, tile: null },
  /** On dark backgrounds. */
  dark: { primary: WIGBOOK_COLORS.parchment, accent: WIGBOOK_COLORS.brass, tile: null },
  /** App icon / favicon: parchment mark on a green tile. */
  tile: { primary: WIGBOOK_COLORS.parchment, accent: WIGBOOK_COLORS.parchment, tile: WIGBOOK_COLORS.green },
} satisfies Record<string, WigbookMarkPalette>;

const stroke = (d: string, color: string) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${WIGBOOK_STROKE}" stroke-linejoin="round"/>`;

/** The mark's strokes in its own coordinates (see WIGBOOK_MARK_BOX). */
export function wigbookMarkStrokes(palette: WigbookMarkPalette): string {
  return (
    WIGBOOK_PATHS.accent.map((d) => stroke(d, palette.accent)).join("") +
    WIGBOOK_PATHS.primary.map((d) => stroke(d, palette.primary)).join("") +
    `<path d="${WIGBOOK_TIP}" fill="${palette.primary}"/>`
  );
}

/** Transform that fits the mark into the 48×48 tile. */
export function wigbookTileTransform() {
  const { size, markWidth } = WIGBOOK_TILE;
  const b = WIGBOOK_MARK_BOX;
  const k = markWidth / b.w;
  const tx = (size - b.w * k) / 2 - b.x * k;
  const ty = (size - b.h * k) / 2 - b.y * k;
  return { k: +k.toFixed(4), tx: +tx.toFixed(3), ty: +ty.toFixed(3) };
}

/** Square 48×48 icon body: tile + mark. `fullBleed` drops the corner rounding for OS-masked icons. */
export function wigbookTileSvgBody(fullBleed = false): string {
  const p = WIGBOOK_MARK_PALETTES.tile;
  const { k, tx, ty } = wigbookTileTransform();
  return (
    `<rect width="48" height="48" rx="${fullBleed ? 0 : WIGBOOK_TILE.radius}" fill="${p.tile}"/>` +
    `<g transform="translate(${tx} ${ty}) scale(${k})">${wigbookMarkStrokes(p)}</g>`
  );
}
