import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") redirect("/login?next=/admin");

  const nav = [
    { href: "/admin", label: "Overview" },
    { href: "/admin/matches", label: "Matches" },
    { href: "/admin/plans", label: "Plans" },
    { href: "/admin/regional-pricing", label: "Regional Pricing" },
    { href: "/admin/exchange-rates", label: "Exchange Rates" },
    { href: "/admin/regional-settings", label: "Regional Settings" },
    { href: "/admin/payment-settings", label: "Payment Settings" },
    { href: "/admin/users", label: "Users" },
    { href: "/admin/payments", label: "Payments" },
    { href: "/admin/subscriptions", label: "Subscriptions" },
  ];
  const websiteContentNav = [
    { href: "/admin/trust-seals", label: "Trust Seals" },
    { href: "/admin/testimonials", label: "Testimonials" },
    { href: "/admin/partners", label: "Partners" },
    { href: "/admin/payment-methods", label: "Payment Methods" },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 grid md:grid-cols-[200px_1fr] gap-6">
      <aside className="bg-sd-card border border-sd-border rounded-2xl p-3 h-fit sticky top-[64px]">
        <div className="text-xs font-bold tracking-widest text-sd-muted px-2 mb-2">ADMIN</div>
        <nav className="space-y-1">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="block px-3 py-2 rounded-xl text-sm hover:bg-sd-bg border border-transparent hover:border-sd-border">
              {n.label}
            </Link>
          ))}
          <div className="px-3 pt-4 pb-1 text-[10px] font-bold tracking-widest text-sd-muted">WEBSITE CONTENT</div>
          {websiteContentNav.map((n) => (
            <Link key={n.href} href={n.href} className="block px-3 py-2 rounded-xl text-sm hover:bg-sd-bg border border-transparent hover:border-sd-border">
              {n.label}
            </Link>
          ))}
          <Link href="/" className="block px-3 py-2 rounded-xl text-sm text-sd-muted hover:text-white">← Back to site</Link>
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
