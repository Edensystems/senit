import { redirect, notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import CheckoutClient from "./CheckoutClient";
import { cookies, headers } from "next/headers";
import { resolveRegionalContext } from "@/lib/geo/geo.service";
import { getRegionalConfig } from "@/lib/geo/country-config";
import { getLocalizedPlanPrice } from "@/lib/currency.service";

export const dynamic = "force-dynamic";

export default async function CheckoutPlanPage({
  params,
  searchParams,
}: {
  params: { planId: string };
  searchParams?: { country?: string };
}) {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/checkout/${params.planId}`)}`);

  let plan: any = null;
  try {
    plan = await prisma.subscriptionPlan.findUnique({ where: { id: params.planId } });
  } catch (e: any) {
    console.warn("[checkout/[planId]] DB error:", e?.message);
  }
  if (!plan || !plan.isActive) notFound();

  let user: any = null;
  try {
    user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, email: true, phoneNumber: true, firstName: true, lastName: true, countryCode: true, countrySource: true },
    });
  } catch {}

  const h = headers();
  const c = cookies();
  const geo = await resolveRegionalContext({
    headers: h as any,
    cookies: c as any,
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null,
    userCountry: user?.countryCode || null,
    userCountrySource: user?.countrySource || null,
  });
  const queryCfg = searchParams?.country ? getRegionalConfig(searchParams.country) : null;
  const activeCfg = queryCfg || geo.regional;
  const loc = await getLocalizedPlanPrice(
    { id: plan.id, price: plan.price.toString(), currency: (plan as any).currency || "KES" },
    activeCfg.countryCode
  );

  const planPlain = {
    id: plan.id,
    name: plan.name,
    code: (plan as any).code,
    description: plan.description,
    price: plan.price.toString(),
    currency: (plan as any).currency || "KES",
    localizedPrice: loc.amount.toString(),
    localizedCurrency: loc.currency,
    pricingSource: loc.source,
    durationHours: plan.durationHours,
    durationValue: (plan as any).durationValue,
    durationUnit: (plan as any).durationUnit,
    benefits: (plan as any).benefits as any,
    badge: (plan as any).badge,
    isPopular: (plan as any).isPopular,
  };

  return <CheckoutClient plan={planPlain} user={user} initialCountryCode={activeCfg.countryCode} />;
}
