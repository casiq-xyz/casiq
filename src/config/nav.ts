import { BRAND } from "@/config/brand";

export const NAV = [
  { href: "/compare", label: "Compare" },
  { href: "/quotes", label: "Quotes" },
  { href: "/docs", label: "Docs" },
  { href: "/token", label: BRAND.symbol },
] as const;

/** Every public route, for the sitemap. */
export const ROUTES = ["/", "/compare", "/quotes", "/docs", "/token"] as const;
