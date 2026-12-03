/*
 * Casiq mark: public/brand/mark.webp (drawn by referensi/tools/make-assets.mjs until the owner's file replaces it through
 * apply-owner-assets.mjs; bump the ?v= below when the file changes). Plain <img>, not next/image, so small sizes never render blank.
 */
const MARK_SRC = "/brand/mark.webp?v=6029cbd4";
export const TILE_SRC = "/brand/mark-tile.webp?v=bee71854";

export function MarkGlyph({ size = 24 }: { size?: number }) {
  return <img src={MARK_SRC} alt="" width={size} height={size} style={{ width: size, height: size }} data-testid="brand-mark" aria-hidden="true" />;
}
