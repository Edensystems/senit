import { prisma } from "./prisma";

export function addHours(date: Date, hours: number) {
  return new Date(date.getTime() + hours * 3600_000);
}

export async function getActiveSubscription(userId: string) {
  const now = new Date();
  // lazy expiry: mark stale ACTIVE as EXPIRED
  await prisma.subscription.updateMany({
    where: { userId, status: "ACTIVE", expiresAt: { lt: now } },
    data: { status: "EXPIRED" },
  });
  const sub = await prisma.subscription.findFirst({
    where: { userId, status: "ACTIVE", expiresAt: { gt: now } },
    orderBy: { expiresAt: "desc" },
    include: { plan: true },
  });
  return sub;
}

export async function isVipActive(userId: string) {
  const sub = await getActiveSubscription(userId);
  return sub ? { active: true as const, subscription: sub } : { active: false as const, subscription: null };
}

export function calculateExpiry(startsAt: Date, durationHours: number) {
  return addHours(startsAt, durationHours);
}

/** Renewal policy: extend from existing expiry if still active, else from now */
export function renewalStartsAt(existingExpiresAt: Date | null, now: Date) {
  if (existingExpiresAt && existingExpiresAt > now) return existingExpiresAt;
  return now;
}
