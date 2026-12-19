import type { Metadata } from "next";
import fs from "fs";
import path from "path";
import LegalDocumentPage from "@/components/legal/LegalDocumentPage";
import { LEGAL_CONFIG, resolveLegalPlaceholders } from "@/lib/legal-config";
import { renderLegalMarkdown } from "@/lib/legal-markdown";

export const metadata: Metadata = {
  title: `Privacy Policy | ${LEGAL_CONFIG.siteName}`,
  description: `How ${LEGAL_CONFIG.siteName} collects, uses, and protects personal information.`,
};

export default function PrivacyPage() {
  const source = fs.readFileSync(path.join(process.cwd(), "privacypolicy.md"), "utf8");
  const html = renderLegalMarkdown(resolveLegalPlaceholders(source));
  return (
    <LegalDocumentPage
      title="Privacy Policy"
      effectiveDate={LEGAL_CONFIG.effectiveDate}
      lastUpdated={LEGAL_CONFIG.lastUpdated}
      version={LEGAL_CONFIG.privacyVersion}
      html={html}
    />
  );
}
