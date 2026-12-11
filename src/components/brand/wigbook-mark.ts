/**
 * Wigbook mark geometry: single source of truth.
 *
 * Read by <WigbookLogo /> and by scripts/generate-brand-assets.mjs, so the
 * in-app logo, favicons, PWA/native icons and OG image are all drawn from the
 * same shapes. Keep this file dependency-free (the script loads it directly
 * with Node's type stripping).
 *
 * Concept: a barrister's wig whose rolled side curls are the two pages of an
 * open book. 48×48 grid.
 */

export const WIGBOOK_COLORS = {
  /** Deep legal green: the existing app theme colour (--sidebar / theme-color). */
  green: "#153D32",
  /** Warm brass accent. */
  brass: "#C9A44C",
  /** Parchment: the existing light foreground used on green. */
  parchment: "#F6F4ED",
  /** Near-black charcoal for the wordmark on light backgrounds. */
  charcoal: "#1B211E",
} as const;

export const WIGBOOK_VIEWBOX = 48;

/** Rounded tile that carries the mark. */
export const WIGBOOK_TILE_RADIUS = 11;

/** Left and right book pages (the wig's side lappets); outer bottom corners curl under. */
export const WIGBOOK_PAGES = [
  "M22.6 22C18.6 20.2 12.6 20 7.4 22V37.4Q7.4 39.6 9.6 39.2C14.4 38.2 19 38.6 22.6 40.6Z",
  "M25.4 22C29.4 20.2 35.4 20 40.6 22V37.4Q40.6 39.6 38.4 39.2C33.6 38.2 29 38.6 25.4 40.6Z",
] as const;

/** Rolled curls across the pages: read as both wig rolls and lines of text. */
export const WIGBOOK_ROLLS = [
  "M11 28.6C14.6 27.6 17.6 27.6 19.8 28.4",
  "M11 33.8C14.6 32.8 17.6 32.8 19.8 33.6",
  "M28.2 28.4C30.4 27.6 33.4 27.6 37 28.6",
  "M28.2 33.6C30.4 32.8 33.4 32.8 37 33.8",
] as const;

/** Wig crown sitting on the book's spine. */
export const WIGBOOK_CROWN = "M12.4 23.2C12.4 4.8 35.6 4.8 35.6 23.2Z";

/** Rolls across the crown. */
export const WIGBOOK_CROWN_ROLLS = [
  "M17.6 15.4C21.6 13.6 26.4 13.6 30.4 15.4",
  "M15.6 20C20.6 18.4 27.4 18.4 32.4 20",
] as const;

export const WIGBOOK_STROKES = {
  /** Outline that separates the crown from the pages (tile colour). */
  crownGap: 2.4,
  rolls: 2.6,
} as const;

export interface WigbookMarkPalette {
  tile: string | null;
  pages: string;
  crown: string;
  lines: string;
}

export const WIGBOOK_MARK_PALETTES = {
  /** Default: green tile, works on light and dark surfaces. */
  tile: { tile: WIGBOOK_COLORS.green, pages: WIGBOOK_COLORS.parchment, crown: WIGBOOK_COLORS.brass, lines: WIGBOOK_COLORS.green },
} satisfies Record<string, WigbookMarkPalette>;

/** Inner SVG markup for the mark (no <svg> wrapper). `fullBleed` drops the tile rounding for OS-masked icons. */
export function wigbookMarkSvgBody(palette: WigbookMarkPalette = WIGBOOK_MARK_PALETTES.tile, fullBleed = false): string {
  const tile = palette.tile
    ? `<rect width="48" height="48" rx="${fullBleed ? 0 : WIGBOOK_TILE_RADIUS}" fill="${palette.tile}"/>`
    : "";
  const gap = palette.tile ?? "none";
  const pages = WIGBOOK_PAGES.map((d) => `<path d="${d}" fill="${palette.pages}"/>`).join("");
  const rolls = WIGBOOK_ROLLS.map(
    (d) => `<path d="${d}" fill="none" stroke="${palette.lines}" stroke-width="${WIGBOOK_STROKES.rolls}" stroke-linecap="round"/>`,
  ).join("");
  const crown = `<path d="${WIGBOOK_CROWN}" fill="${palette.crown}" stroke="${gap}" stroke-width="${WIGBOOK_STROKES.crownGap}" stroke-linejoin="round"/>`;
  const crownRoll = WIGBOOK_CROWN_ROLLS.map(
    (d) => `<path d="${d}" fill="none" stroke="${palette.lines}" stroke-width="${WIGBOOK_STROKES.rolls}" stroke-linecap="round"/>`,
  ).join("");
  return `${tile}${pages}${rolls}${crown}${crownRoll}`;
}
