import { Link } from "react-router-dom";
import { APP_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";
import {
  WIGBOOK_COLORS,
  WIGBOOK_MARK_BOX,
  WIGBOOK_MARK_PALETTES,
  WIGBOOK_PATHS,
  WIGBOOK_STROKE,
  WIGBOOK_TILE,
  WIGBOOK_TIP,
  wigbookTileTransform,
} from "./wigbook-mark";

interface WigbookLogoProps {
  /** "mark": square app-icon tile. "full": mark + "Wigbook" wordmark. */
  variant?: "mark" | "full";
  /** Height in pixels (tile size for "mark", mark height for "full"). */
  size?: number;
  /** Show "Law Office Management System" under the wordmark (full variant only). */
  tagline?: boolean;
  /** On the dark-green sidebar: draw in parchment regardless of theme. */
  inverse?: boolean;
  /** Wrap in a router link. */
  to?: string;
  className?: string;
}

function MarkStrokes({ primary, accent }: { primary: string; accent: string }) {
  return (
    <>
      {WIGBOOK_PATHS.accent.map((d) => (
        <path key={d} d={d} fill="none" stroke={accent} strokeWidth={WIGBOOK_STROKE} strokeLinejoin="round" />
      ))}
      {WIGBOOK_PATHS.primary.map((d) => (
        <path key={d} d={d} fill="none" stroke={primary} strokeWidth={WIGBOOK_STROKE} strokeLinejoin="round" />
      ))}
      <path d={WIGBOOK_TIP} fill={primary} />
    </>
  );
}

/** Square app-icon tile: parchment mark on green. Reads on light and dark surfaces alike. */
export function WigbookIcon({ size = 40, className, title }: { size?: number; className?: string; title?: string }) {
  const p = WIGBOOK_MARK_PALETTES.tile;
  const { k, tx, ty } = wigbookTileTransform();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={cn("shrink-0", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <rect width="48" height="48" rx={WIGBOOK_TILE.radius} fill={p.tile} />
      <g transform={`translate(${tx} ${ty}) scale(${k})`}>
        <MarkStrokes primary={p.primary} accent={p.accent} />
      </g>
    </svg>
  );
}

/** Free-standing mark. Primary strokes follow `currentColor`; the spines and middle curls stay brass. */
export function WigbookMark({ size = 32, className }: { size?: number; className?: string }) {
  const b = WIGBOOK_MARK_BOX;
  return (
    <svg
      height={size}
      width={(size * b.w) / b.h}
      viewBox={`${b.x} ${b.y} ${b.w} ${b.h}`}
      className={cn("shrink-0", className)}
      aria-hidden
    >
      <MarkStrokes primary="currentColor" accent={WIGBOOK_COLORS.brass} />
    </svg>
  );
}

export function WigbookLogo({ variant = "full", size, tagline = false, inverse = false, to, className }: WigbookLogoProps) {
  const content =
    variant === "mark" ? (
      <WigbookIcon size={size ?? 40} title={APP_NAME} className={className} />
    ) : (
      <span
        role="img"
        aria-label={APP_NAME}
        className={cn(
          "inline-flex items-center",
          inverse ? "text-[#F7F5EE]" : "text-[#1B5632] dark:text-[#F7F5EE]",
          className,
        )}
        style={{ gap: (size ?? 30) * 0.36 }}
      >
        <WigbookMark size={size ?? 30} />
        <span className="min-w-0 text-left" aria-hidden>
          <span className="block font-semibold leading-none tracking-[-0.01em]" style={{ fontSize: (size ?? 30) * 0.8 }}>
            {APP_NAME}
          </span>
          {tagline && (
            <span
              className={cn(
                "mt-1 block whitespace-nowrap font-semibold uppercase leading-tight tracking-[0.08em]",
                inverse ? "text-sidebar-foreground/65" : "text-muted-foreground",
              )}
              style={{ fontSize: Math.max(8.5, (size ?? 30) * 0.24) }}
            >
              Law Office Management System
            </span>
          )}
        </span>
      </span>
    );

  if (!to) return content;

  return (
    <Link to={to} className="inline-flex min-h-11 items-center" aria-label={`${APP_NAME} home`}>
      {content}
    </Link>
  );
}
