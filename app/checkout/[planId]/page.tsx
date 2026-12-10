import { redirect, notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import CheckoutClient from "./CheckoutClient";

export const dynamic = "force-dynamic";

export default async function CheckoutPlanPage({ params }: { params: { planId: string } }) {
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
    user = await prisma.user.findUnique({ where: { id: session.userId }, select: { id: true, email: true, phoneNumber: true, firstName: true, lastName: true } });
  } catch {}

  const planPlain = {
    id: plan.id,
    name: plan.name,
    code: (plan as any).code,
    description: plan.description,
    price: plan.price.toString(),
    currency: (plan as any).currency || "KES",
    durationHours: plan.durationHours,
    durationValue: (plan as any).durationValue,
    durationUnit: (plan as any).durationUnit,
    benefits: (plan as any).benefits as any,
    badge: (plan as any).badge,
    isPopular: (plan as any).isPopular,
  };

  return <CheckoutClient plan={planPlain} user={user} />;
}
