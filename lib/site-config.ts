/**
 * Central site branding config.
 * NEXT_PUBLIC_ prefix is required so client components (Navbar, Footer, etc.) can read it.
 */
export const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME?.trim() || "ScoreDash";
