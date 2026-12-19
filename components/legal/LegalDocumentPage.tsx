import Link from "next/link";

export default function LegalDocumentPage({
  title,
  effectiveDate,
  lastUpdated,
  version,
  html,
}: {
  title: string;
  effectiveDate: string;
  lastUpdated: string;
  version: string;
  html: string;
}) {
  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <Link href="/" className="text-sm text-sd-muted hover:text-white">← Back to home</Link>
      <div className="mt-5 rounded-2xl border border-sd-border bg-sd-card p-6 md:p-9">
        <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-emerald-400">Legal Document</div>
        <h1 className="mt-2 text-2xl md:text-3xl font-black">{title}</h1>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-sd-muted">
          <span>Version: <span className="font-mono text-white">{version}</span></span>
          <span>Effective date: <span className="text-white">{effectiveDate}</span></span>
          <span>Last updated: <span className="text-white">{lastUpdated}</span></span>
        </div>
        <article
          className="legal-document mt-8 text-sm leading-7 text-white/80"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </div>
  );
}
