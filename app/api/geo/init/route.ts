import { NextRequest, NextResponse } from "next/server";
import { resolveRegionalContext } from "@/lib/geo/geo.service";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const session = await getSession().catch(() => null);
  let userCountry: string | null = null;
  let userCountrySource: string | null = null;
  if (session) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: session.userId },
        select: { countryCode: true, countrySource: true },
      });
      userCountry = user?.countryCode || null;
      userCountrySource = user?.countrySource || null;
    } catch {}
  }
  const result = await resolveRegionalContext({
    headers: req.headers as any,
    cookies: req.cookies as any,
    ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null,
    userCountry,
    userCountrySource,
  });
  const res = NextResponse.json({ regional: result.regional, source: result.source, countryCode: result.regional.countryCode });
  // Ensure cookie is set for next SSR
  if (!req.cookies.get("sd_country")?.value) {
    res.cookies.set("sd_country", result.regional.countryCode, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }
  return res;
}
