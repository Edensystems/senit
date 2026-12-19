import type { Metadata } from "next";
import fs from "fs";
import path from "path";
import LegalDocumentPage from "@/components/legal/LegalDocumentPage";
import { LEGAL_CONFIG, resolveLegalPlaceholders } from "@/lib/legal-config";
import { renderLegalMarkdown } from "@/lib/legal-markdown";

export const metadata: Metadata = {
  title: `Terms and Conditions | ${LEGAL_CONFIG.siteName}`,
  description: `Terms and Conditions governing use of the ${LEGAL_CONFIG.siteName} platform.`,
};

export default function TermsPage() {
  const source = fs.readFileSync(path.join(process.cwd(), "Termsandcondition.md"), "utf8");
  const html = renderLegalMarkdown(resolveLegalPlaceholders(source));
  return (
    <LegalDocumentPage
      title="Terms and Conditions"
      effectiveDate={LEGAL_CONFIG.effectiveDate}
      lastUpdated={LEGAL_CONFIG.lastUpdated}
      version={LEGAL_CONFIG.termsVersion}
      html={html}
    />
  );
}
