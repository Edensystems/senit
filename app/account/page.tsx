import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isVipActive } from "@/lib/subscription";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { resolveRegionalContext, formatDateTime, formatDate } from "@/lib/geo/geo.service";
import { formatCurrency } from "@/lib/currency.service";
import AccountRegionSettings from "@/components/AccountRegionSettings";
import PrivacyRequests from "@/components/PrivacyRequests";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const session = await getSession();
  if (!session) return null; // middleware redirects
  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  const vip = await isVipActive(session.userId);
  const subs = await prisma.subscription.findMany({ where: { userId: session.userId }, orderBy: { createdAt: "desc" }, take: 10, include: { plan: true } });
  const pays = await prisma.payment.findMany({ where: { userId: session.userId }, orderBy: { createdAt: "desc" }, take: 10 });

  const h = headers();
  const c = cookies();
  const { regional } = await resolveRegionalContext({
    headers: h as any,
    cookies: c as any,
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null,
    userCountry: user?.countryCode || null,
    userCountrySource: user?.countrySource || null,
    userTimezone: user?.timezone || null,
  });

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-black">My Account</h1>

      <div className="mt-6 bg-sd-card border border-sd-border rounded-2xl p-5">
        <div className="font-bold">{user?.firstName} {user?.lastName}</div>
        <div className="text-sm text-sd-muted">{user?.email} · {user?.phoneNumber}</div>
        <div className="mt-3">
          {vip.active ? (
            <span className="inline-flex bg-emerald-500 text-white text-xs font-bold px-3 py-1 rounded-full">
              VIP active until {formatDateTime((vip.subscription as any).expiresAt, regional)} ({regional.timezone})
            </span>
          ) : (
            <span className="inline-flex bg-amber-500 text-sd-bg text-xs font-bold px-3 py-1 rounded-full">No active VIP — <Link href="/#packages" className="underline ml-1">Subscribe</Link></span>
          )}
        </div>
      </div>

      <AccountRegionSettings
        savedCountry={user?.countryCode}
        savedCurrency={user?.currency}
        savedTimezone={user?.timezone}
        savedSource={user?.countrySource}
      />

      <PrivacyRequests />

      <h2 className="font-bold mt-8">Subscriptions</h2>
      <div className="mt-3 space-y-2">
        {subs.length === 0 ? <div className="text-sm text-sd-muted">No subscriptions yet.</div> : subs.map((s) => (
          <div key={s.id} className="bg-sd-card border border-sd-border rounded-xl px-4 py-3 flex justify-between items-center text-sm">
            <div>
              <span className="font-bold">{(s as any).plan.name}</span> · {formatDate(s.startsAt, regional)} → {formatDate(s.expiresAt, regional)}
              <span className={`ml-2 px-2 py-0.5 rounded-full text-xs font-bold ${s.status === "ACTIVE" ? "bg-emerald-500 text-white" : "bg-zinc-600 text-white"}`}>{s.status}</span>
            </div>
          </div>
        ))}
      </div>

      <h2 className="font-bold mt-8">Payment history</h2>
      <div className="mt-3 space-y-2">
        {pays.length === 0 ? <div className="text-sm text-sd-muted">No payments yet.</div> : pays.map((p) => (
          <div key={p.id} className="bg-sd-card border border-sd-border rounded-xl px-4 py-3 flex justify-between items-center text-sm">
            <div className="truncate">
              <span className="font-mono text-xs">{p.reference}</span> · {formatCurrency(p.amount.toString(), p.currency)} · {p.status}
              {p.countryCode ? <span className="ml-2 text-xs text-sd-muted">({p.countryCode})</span> : null}
            </div>
            <Link href={`/payment/result?ref=${p.reference}`} className="text-sd-green text-xs font-bold">View</Link>
          </div>
        ))}
      </div>
    </div>
  );
}
