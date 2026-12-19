/**
 * Legal/business configuration placeholders.
 * These values must be replaced with verified business details before publication.
 */
export const LEGAL_CONFIG = {
  siteName: process.env.NEXT_PUBLIC_SITE_NAME?.trim() || "ScoreDash",
  legalBusinessName: process.env.NEXT_PUBLIC_LEGAL_BUSINESS_NAME?.trim() || "[INSERT REGISTERED BUSINESS OR LEGAL ENTITY NAME]",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "[INSERT OFFICIAL SUPPORT EMAIL]",
  privacyEmail: process.env.NEXT_PUBLIC_PRIVACY_EMAIL?.trim() || "[INSERT PRIVACY CONTACT EMAIL]",
  websiteUrl: process.env.NEXT_PUBLIC_APP_URL?.trim() || "[INSERT OFFICIAL WEBSITE URL]",
  businessAddress: process.env.NEXT_PUBLIC_BUSINESS_ADDRESS?.trim() || "[INSERT BUSINESS ADDRESS, IF APPLICABLE]",
  termsVersion: process.env.NEXT_PUBLIC_TERMS_VERSION?.trim() || "1.0",
  privacyVersion: process.env.NEXT_PUBLIC_PRIVACY_VERSION?.trim() || "1.0",
  effectiveDate: process.env.NEXT_PUBLIC_LEGAL_EFFECTIVE_DATE?.trim() || "19 December 2026",
  lastUpdated: process.env.NEXT_PUBLIC_LEGAL_LAST_UPDATED?.trim() || "19 December 2026",
} as const;

export function resolveLegalPlaceholders(text: string): string {
  return text
    .replaceAll("[INSERT REGISTERED BUSINESS OR LEGAL ENTITY NAME]", LEGAL_CONFIG.legalBusinessName)
    .replaceAll("[INSERT REGISTERED BUSINESS NAME]", LEGAL_CONFIG.legalBusinessName)
    .replaceAll("[INSERT OFFICIAL SUPPORT EMAIL]", LEGAL_CONFIG.supportEmail)
    .replaceAll("[INSERT SUPPORT EMAIL]", LEGAL_CONFIG.supportEmail)
    .replaceAll("[INSERT PRIVACY CONTACT EMAIL]", LEGAL_CONFIG.privacyEmail)
    .replaceAll("[INSERT OFFICIAL WEBSITE URL]", LEGAL_CONFIG.websiteUrl)
    .replaceAll("[INSERT WEBSITE URL]", LEGAL_CONFIG.websiteUrl)
    .replaceAll("[INSERT BUSINESS ADDRESS, IF APPLICABLE]", LEGAL_CONFIG.businessAddress);
}
