import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { canViewPaidPrediction } from "@/lib/subscription";
import { dateRangeInTimezone, todayISOInTimezone } from "@/lib/utils";
import HomeClient from "@/components/HomeClient";
import { cookies, headers } from "next/headers";
import { resolveRegionalContext } from "@/lib/geo/geo.service";
import { getLocalizedPlanPrice } from "@/lib/currency.service";
import {
  getPublicPartners,
  getPublicTestimonials,
  getPublicTrustSeals,
} from "@/lib/website-content";

export const dynamic = "force-dynamic";

async function getMatchesForDate(dateISO: string, hasVip: boolean) {
  try {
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
        matchDate: m.matchDate.toISOString(),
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
  } catch (e: any) {
    console.warn("[page] getMatchesForDate DB unavailable:", e?.message?.slice(0, 300));
    return [];
  }
}

async function getPlansSafe(countryCode: string, symbol: string) {
  try {
    const plans = await prisma.subscriptionPlan.findMany({ where: { isActive: true }, orderBy: { displayOrder: "asc" } });
    return await Promise.all(
      plans.map(async (p: any) => {
        const loc = await getLocalizedPlanPrice({ id: p.id, price: p.price.toString(), currency: p.currency || "KES" }, countryCode);
        return {
          id: p.id,
          name: p.name,
          code: p.code,
          description: p.description,
          price: p.price.toString(),
          currency: p.currency,
          localizedPrice: loc.amount.toString(),
          localizedCurrency: loc.currency,
          localizedSymbol: symbol,
          pricingSource: loc.source,
          durationHours: p.durationHours,
          durationValue: p.durationValue,
          durationUnit: p.durationUnit,
          benefits: p.benefits as any,
          badge: p.badge,
          isPopular: p.isPopular,
          displayOrder: p.displayOrder,
          isActive: p.isActive,
        };
      })
    );
  } catch (e: any) {
    console.warn("[page] getPlans DB unavailable:", e?.message?.slice(0, 300));
    return [];
  }
}

async function getWinningSafe(hasVip: boolean) {
  try {
    const winning = await prisma.match.findMany({
      where: {
        isPublished: true,
        resultStatus: "WON",
        isArchived: false,
        homeTeamScore: { not: null },
        awayTeamScore: { not: null },
      },
      orderBy: [{ matchDate: "desc" }, { kickoffTime: "desc" }],
      take: 24,
      select: {
        id: true,
        homeTeam: true,
        awayTeam: true,
        matchDate: true,
        kickoffTime: true,
        prediction: true,
        odds: true,
        homeTeamScore: true,
        awayTeamScore: true,
        actualResult: true,
        matchType: true,
        resultStatus: true,
      },
    });
    return winning.map((m: any) => {
      const locked = m.matchType === "PAID" && !hasVip;
      return {
        ...m,
        odds: m.odds.toString(),
        matchDate: m.matchDate.toISOString(),
        prediction: locked ? null : m.prediction,
        isLocked: locked,
      };
    }).filter((m: any) => Number.isInteger(m.homeTeamScore) && m.homeTeamScore >= 0 && Number.isInteger(m.awayTeamScore) && m.awayTeamScore >= 0);
  } catch (e: any) {
    console.warn("[page] getWinning DB unavailable:", e?.message?.slice(0, 300));
    return [];
  }
}

async function getTestimonialsSafe() {
  try {
    const testimonials = await getPublicTestimonials();
    return testimonials.map((testimonial) => ({
      ...testimonial,
      submittedAt: testimonial.submittedAt?.toISOString() || null,
    }));
  } catch (e: any) {
    console.warn("[page] getTestimonials DB unavailable:", e?.message?.slice(0, 300));
    return [];
  }
}

async function getTrustSealsSafe() {
  try {
    return await getPublicTrustSeals();
  } catch (e: any) {
    console.warn("[page] getTrustSeals DB unavailable:", e?.message?.slice(0, 300));
    return [];
  }
}

async function getPartnersSafe() {
  try {
    return await getPublicPartners();
  } catch (e: any) {
    console.warn("[page] getPartners DB unavailable:", e?.message?.slice(0, 300));
    return [];
  }
}

export default async function HomePage() {
  let session: Awaited<ReturnType<typeof getSession>> = null;
  let hasVip = false;
  let userCountry: string | null = null;
  let userCountrySource: string | null = null;
  try {
    session = await getSession();
    hasVip = await canViewPaidPrediction(session?.userId || null, (session as any)?.role || null);
    if (session) {
      const u = await prisma.user.findUnique({ where: { id: session.userId }, select: { countryCode: true, countrySource: true } });
      userCountry = u?.countryCode || null;
      userCountrySource = u?.countrySource || null;
    }
  } catch (e: any) {
    console.warn("[page] session/vip DB error:", e?.message?.slice(0, 300));
  }

  const h = headers();
  const c = cookies();
  const { regional } = await resolveRegionalContext({
    headers: h as any,
    cookies: c as any,
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null,
    userCountry,
    userCountrySource,
  });

  const dates = dateRangeInTimezone(3, regional.timezone, 2);
  const active = todayISOInTimezone(regional.timezone);

  // Run DB fetches in parallel but with individual fallbacks
  const [matches, plansPlain, winning, testimonials, trustSeals, partners] = await Promise.all([
    getMatchesForDate(active, hasVip),
    getPlansSafe(regional.countryCode, regional.currencySymbol),
    getWinningSafe(hasVip),
    getTestimonialsSafe(),
    getTrustSealsSafe(),
    getPartnersSafe(),
  ]);

  const dbDown = matches.length === 0 && plansPlain.length === 0 && winning.length === 0;
  // Only treat as down if all are empty and we suspect DB issue (not just empty data)

  return (
    <>
      {dbDown && (
        <div className="mx-auto max-w-6xl px-4 pt-4">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            Matches are temporarily unavailable — database connection failed. Please try again in a moment. If you’re running locally, check that <code>DATABASE_URL</code> is reachable (Railway proxy or local Postgres).
          </div>
        </div>
      )}
      <HomeClient
        initialDates={dates}
        initialActive={active}
        initialMatches={matches as any}
        plans={plansPlain}
        winning={winning as any}
        testimonials={testimonials}
        trustSeals={trustSeals}
        partners={partners}
        isVip={hasVip}
      />
    </>
  );
}
