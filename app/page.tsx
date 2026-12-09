import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { isVipActive } from "@/lib/subscription";
import { nairobiDateRange, nairobiTodayISO } from "@/lib/utils";
import HomeClient from "@/components/HomeClient";

export const dynamic = "force-dynamic";

async function getMatchesForDate(dateISO: string, hasVip: boolean) {
  const matches = await prisma.match.findMany({
    where: { matchDate: new Date(dateISO), isPublished: true, isArchived: false },
    orderBy: [{ matchType: "asc" }, { kickoffTime: "asc" }],
  });
  return matches.map((m) => {
    const isPaidLocked = m.matchType === "PAID" && !hasVip;
    return {
      id: m.id,
      homeTeam: m.homeTeam,
      awayTeam: m.awayTeam,
      leagueName: m.leagueName,
      kickoffTime: m.kickoffTime,
      odds: m.odds.toString(),
      matchType: m.matchType as any,
      resultStatus: m.resultStatus as any,
      homeTeamScore: m.homeTeamScore,
      awayTeamScore: m.awayTeamScore,
      prediction: isPaidLocked ? null : m.prediction,
      isLocked: isPaidLocked,
    };
  });
}

export default async function HomePage() {
  const session = await getSession();
  const vip = session ? await isVipActive(session.userId) : { active: false as const };
  const hasVip = !!(vip as any).active;

  const dates = nairobiDateRange(5);
  const active = nairobiTodayISO();
  const matches = await getMatchesForDate(active, hasVip);

  const plans = await prisma.subscriptionPlan.findMany({ where: { isActive: true }, orderBy: { displayOrder: "asc" } });
  const plansPlain = plans.map((p) => ({ id: p.id, name: p.name, description: p.description, price: p.price.toString(), durationHours: p.durationHours }));

  const testimonials = await prisma.testimonial.findMany({ where: { isPublished: true }, orderBy: { displayOrder: "asc" } });
  const winning = await prisma.match.findMany({
    where: { isPublished: true, resultStatus: "WON", isArchived: false },
    orderBy: { matchDate: "desc" },
    take: 24,
  });

  return (
    <HomeClient
      initialDates={dates}
      initialActive={active}
      initialMatches={matches as any}
      plans={plansPlain}
      testimonials={testimonials.map((t) => ({ id: t.id, userName: t.userName, testimonial: t.testimonial, rating: t.rating }))}
      winning={winning.map((m) => ({ ...m, odds: m.odds.toString(), matchDate: m.matchDate.toISOString() }))}
      isVip={hasVip}
    />
  );
}
