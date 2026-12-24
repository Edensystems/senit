import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  // Plans — with code, currency, durationValue/Unit, benefits, isPopular (M1)
  const plans = [
    {
      name: "Silver",
      code: "SILVER",
      description: "24 hours VIP access — all paid predictions",
      price: "200",
      currency: "KES",
      durationHours: 24,
      durationValue: 1,
      durationUnit: "DAYS",
      benefits: ["Daily VIP predictions", "Access to premium matches", "Expert football predictions"],
      isPopular: false,
      badge: null,
      displayOrder: 1,
    },
    {
      name: "Gold",
      code: "GOLD",
      description: "7 days VIP access — most popular",
      price: "700",
      currency: "KES",
      durationHours: 168,
      durationValue: 7,
      durationUnit: "DAYS",
      benefits: ["Full weekly VIP access", "Premium match predictions", "Access to all paid predictions during the subscription period"],
      isPopular: true,
      badge: "Most Popular",
      displayOrder: 2,
    },
    {
      name: "Platinum",
      code: "PLATINUM",
      description: "30 days VIP access — best value",
      price: "2000",
      currency: "KES",
      durationHours: 720,
      durationValue: 1,
      durationUnit: "MONTHS",
      benefits: ["Monthly VIP access", "All premium predictions", "Continuous access throughout the subscription period"],
      isPopular: false,
      badge: null,
      displayOrder: 3,
    },
  ];
  for (const p of plans) {
    await prisma.subscriptionPlan.upsert({
      where: { name: p.name },
      update: {},
      create: p as any,
    });
  }
  // Backfill new fields for existing plans that predate M1 (where code is null)
  for (const p of plans) {
    await prisma.subscriptionPlan.updateMany({
      where: { name: p.name, code: null },
      data: {
        code: p.code,
        currency: p.currency,
        durationValue: p.durationValue,
        durationUnit: p.durationUnit,
        benefits: p.benefits as any,
        isPopular: p.isPopular,
        badge: p.badge,
      },
    });
  }

  // Admin — normalized email, password hash refreshed on reseed (fix stale 401)
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@scoredash.local").toLowerCase().trim();
  const adminPassword = process.env.ADMIN_PASSWORD || "Admin123!ChangeMe";
  const hash = await bcrypt.hash(adminPassword, 12);
  // Use upsert with passwordHash in update so re-seeding after ADMIN_PASSWORD change fixes login 401
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: { role: "ADMIN", isActive: true, passwordHash: hash, email: adminEmail },
    create: {
      firstName: "Admin",
      lastName: "ScoreDash",
      email: adminEmail,
      phoneNumber: "254700000000",
      passwordHash: hash,
      role: "ADMIN",
    },
  });

  // Testimonials (sample, unpublished by default — admin publishes)
  const testimonials = [
    { userName: "James K.", testimonial: "ScoreDash predictions have been spot on. Won 4 out of 5 last week!", rating: 5, isPublished: false, displayOrder: 1 },
    { userName: "Amina O.", testimonial: "Best subscription I have made. Gold plan pays for itself.", rating: 5, isPublished: false, displayOrder: 2 },
    { userName: "Brian M.", testimonial: "Transparent history and reliable odds. Highly recommend Platinum.", rating: 4, isPublished: false, displayOrder: 3 },
  ];
  for (const t of testimonials) {
    const exists = await prisma.testimonial.findFirst({ where: { userName: t.userName } });
    if (!exists) await prisma.testimonial.create({ data: t });
  }

  // Sample matches for today and past 5 days (if none exist)
  const count = await prisma.match.count();
  if (count === 0) {
    const admin = await prisma.user.findUnique({ where: { email: adminEmail } });
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const samples = [
      { homeTeam: "Arsenal", awayTeam: "Chelsea", leagueName: "Premier League", prediction: "GG (BTTS)", odds: "1.85", matchType: "FREE" as const, resultStatus: "PENDING" as const },
      { homeTeam: "Gor Mahia", awayTeam: "AFC Leopards", leagueName: "FKF Premier League", prediction: "Over 2.5", odds: "2.10", matchType: "PAID" as const, resultStatus: "PENDING" as const },
      { homeTeam: "Barcelona", awayTeam: "Real Madrid", leagueName: "La Liga", prediction: "W1", odds: "2.40", matchType: "PAID" as const, resultStatus: "PENDING" as const },
      { homeTeam: "Man City", awayTeam: "Liverpool", leagueName: "Premier League", prediction: "Double Chance 1X", odds: "1.55", matchType: "FREE" as const, resultStatus: "WON" as const, homeTeamScore: 2, awayTeamScore: 1 },
    ];
    for (let d = 0; d < 6; d++) {
      const date = new Date(today);
      date.setDate(today.getDate() - d);
      for (const s of samples.slice(0, d === 0 ? 4 : 2)) {
        await prisma.match.create({
          data: {
            homeTeam: s.homeTeam,
            awayTeam: s.awayTeam,
            leagueName: s.leagueName,
            matchDate: date,
            kickoffTime: `${15 + d}:00`,
            prediction: s.prediction,
            odds: s.odds,
            matchType: s.matchType,
            resultStatus: d < 2 ? "PENDING" : s.resultStatus,
            homeTeamScore: (s as any).homeTeamScore,
            awayTeamScore: (s as any).awayTeamScore,
            isPublished: true,
            createdById: admin?.id,
          },
        });
      }
    }
  }

  console.log("Seed complete");
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
