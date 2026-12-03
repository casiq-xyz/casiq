/*
 * Casiq mark: public/brand/mark.webp (the owner's logo, built by referensi/tools/apply-owner-assets.mjs;
 * bump the ?v= below when the file changes). Plain <img>, not next/image, so small sizes never render blank.
 */
const MARK_SRC = "/brand/mark.webp?v=74df908d";
export const TILE_SRC = "/brand/mark-tile.webp?v=e36a34b1";

export function MarkGlyph({ size = 24 }: { size?: number }) {
  return <img src={MARK_SRC} alt="" width={size} height={size} style={{ width: size, height: size }} data-testid="brand-mark" aria-hidden="true" />;
}
