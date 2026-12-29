import { NextRequest, NextResponse } from "next/server";
import { resolveRegionalContext } from "@/lib/geo/geo.service";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const session = await getSession().catch(() => null);
  let userCountry: string | null = null;
  let userCountrySource: string | null = null;
  let userTimezone: string | null = null;
  if (session) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: session.userId },
        select: { countryCode: true, countrySource: true, timezone: true },
      });
      userCountry = user?.countryCode || null;
      userCountrySource = user?.countrySource || null;
      userTimezone = user?.timezone || null;
    } catch {}
  }
  const result = await resolveRegionalContext({
    headers: req.headers as any,
    cookies: req.cookies as any,
    ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null,
    userCountry,
    userCountrySource,
    userTimezone,
  });
  const res = NextResponse.json({ regional: result.regional, source: result.source, countryCode: result.regional.countryCode });
  return res;
}
