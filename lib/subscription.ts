import { prisma } from "./prisma";

export function addHours(date: Date, hours: number) {
  return new Date(date.getTime() + hours * 3600_000);
}

export function durationHoursFromUnit(value: number, unit: string): number {
  switch (unit) {
    case "HOURS": return value;
    case "DAYS": return value * 24;
    case "WEEKS": return value * 24 * 7;
    case "MONTHS": return value * 24 * 30; // approximate for storage; expiry uses calendar
    case "YEARS": return value * 24 * 365;
    default: return value;
  }
}

// Calendar-aware expiry (UTC) — MONTHS/YEARS use setUTCMonth/FullYear to handle EOM correctly
export function calculateExpiryCalendar(startsAt: Date, value: number, unit: string): Date {
  const d = new Date(startsAt.getTime());
  if (unit === "MONTHS") {
    const month = d.getUTCMonth() + value;
    d.setUTCMonth(month);
    return d;
  }
  if (unit === "YEARS") {
    d.setUTCFullYear(d.getUTCFullYear() + value);
    return d;
  }
  return addHours(d, durationHoursFromUnit(value, unit));
}

// Backwards compat: hours only
export function calculateExpiry(startsAt: Date, durationHours: number) {
  return addHours(startsAt, durationHours);
}

// Unified: prefers durationValue/Unit if present, else durationHours
export function calculateExpiration(startsAt: Date, plan: { durationHours: number; durationValue?: number | null; durationUnit?: string | null }): Date {
  if (plan.durationValue != null && plan.durationUnit) {
    return calculateExpiryCalendar(startsAt, plan.durationValue, plan.durationUnit);
  }
  return calculateExpiry(startsAt, plan.durationHours);
}

/** Renewal policy: queue after existing expiry if still active, else from now */
export function renewalStartsAt(existingExpiresAt: Date | null, now: Date) {
  if (existingExpiresAt && existingExpiresAt > now) return existingExpiresAt;
  return now;
}

// --- Core entitlement service (M6) ---

export async function getActiveSubscription(userId: string) {
  const now = new Date();
  try {
    // Lazy expiry for this user (also see expireSubscriptions for global cron)
    await prisma.subscription.updateMany({
      where: { userId, status: "ACTIVE", expiresAt: { lt: now } },
      data: { status: "EXPIRED" },
    });
    const sub = await prisma.subscription.findFirst({
      where: { userId, status: "ACTIVE", expiresAt: { gt: now }, startsAt: { lte: now } },
      orderBy: { expiresAt: "desc" },
      include: { plan: true },
    });
    // Extra guard: startsAt <= now < expiresAt (even if status ACTIVE but startsAt in future, not yet active)
    if (sub && sub.startsAt > now) return null;
    return sub;
  } catch (e: any) {
    console.warn("[subscription] DB unavailable in getActiveSubscription:", e?.message?.slice(0, 200));
    return null;
  }
}

export async function hasActiveSubscription(userId: string): Promise<boolean> {
  const sub = await getActiveSubscription(userId);
  return !!sub;
}

export async function canViewPaidPrediction(userId: string | null, role: string | null): Promise<boolean> {
  if (role === "ADMIN") return true;
  if (!userId) return false;
  return hasActiveSubscription(userId);
}

export async function isVipActive(userId: string) {
  try {
    const sub = await getActiveSubscription(userId);
    return sub ? { active: true as const, subscription: sub } : { active: false as const, subscription: null };
  } catch (e: any) {
    console.warn("[subscription] isVipActive error:", e?.message?.slice(0, 200));
    return { active: false as const, subscription: null };
  }
}

// Create a subscription record (admin or payment flow) — queues after existing active
export async function createSubscription(params: { userId: string; planId: string; paymentId: string; startsAt?: Date; expiresAt?: Date }) {
  const now = new Date();
  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: params.planId } });
  if (!plan) throw new Error("Plan not found");

  let startsAt = params.startsAt || now;
  let expiresAt = params.expiresAt || null;

  if (!expiresAt) {
    // Queue policy: if active exists, start after it
    const existing = await prisma.subscription.findFirst({
      where: { userId: params.userId, status: "ACTIVE", expiresAt: { gt: now } },
      orderBy: { expiresAt: "desc" },
    });
    startsAt = renewalStartsAt(existing?.expiresAt || null, startsAt);
    expiresAt = calculateExpiration(startsAt, plan as any);
  }

  // Deterministic: never destroy existing, always create new row
  const sub = await prisma.subscription.create({
    data: {
      userId: params.userId,
      planId: params.planId,
      paymentId: params.paymentId,
      startsAt,
      expiresAt: expiresAt!,
      status: "ACTIVE",
    },
  });
  return sub;
}

export async function activateSubscription(subscriptionId: string) {
  return prisma.subscription.update({ where: { id: subscriptionId }, data: { status: "ACTIVE" } });
}

export async function cancelSubscription(subscriptionId: string) {
  return prisma.subscription.update({ where: { id: subscriptionId }, data: { status: "CANCELLED" } });
}

export async function revokeSubscription(subscriptionId: string, reason?: string) {
  // Store reason in providerResponse or log; keep history, set REVOKED
  const sub = await prisma.subscription.update({ where: { id: subscriptionId }, data: { status: "REVOKED" } });
  console.info("[audit] subscription_revoked id=%s reason=%s", subscriptionId, reason || "");
  return sub;
}

// Global cron: mark all stale ACTIVE as EXPIRED (idempotent)
export async function expireSubscriptions(): Promise<number> {
  const now = new Date();
  try {
    const res = await prisma.subscription.updateMany({
      where: { status: "ACTIVE", expiresAt: { lt: now } },
      data: { status: "EXPIRED" },
    });
    if (res.count > 0) console.info("[cron] expireSubscriptions count=%s", res.count);
    return res.count;
  } catch (e: any) {
    console.warn("[cron] expireSubscriptions error:", e?.message?.slice(0, 300));
    return 0;
  }
}
