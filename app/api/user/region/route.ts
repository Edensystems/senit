import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getRegionalConfig } from "@/lib/geo/country-config";
import { prisma } from "@/lib/prisma";
import { resolveRegionalContext } from "@/lib/geo/geo.service";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const code = String(body.countryCode || "").toUpperCase();
  const cfg = getRegionalConfig(code);
  if (!cfg) return NextResponse.json({ error: "Invalid country", code: "VALIDATION_ERROR" }, { status: 400 });

  const currency = typeof body.currency === "string" && body.currency.trim().length === 3 ? body.currency.trim().toUpperCase() : cfg.currency;
  const requestedTimezone = typeof body.timezone === "string" ? body.timezone.trim() : "";
  let timezone = cfg.timezone;
  if (requestedTimezone) {
    try {
      new Intl.DateTimeFormat("en", { timeZone: requestedTimezone }).format();
      timezone = requestedTimezone;
    } catch {
      return NextResponse.json({ error: "Invalid timezone", code: "VALIDATION_ERROR" }, { status: 400 });
    }
  }

  try {
    await prisma.user.update({
      where: { id: session.userId },
      data: {
        countryCode: cfg.countryCode,
        currency,
        timezone,
        countrySource: "preference",
      },
    });
  } catch (e: any) {
    console.warn("[user/region] update failed:", e?.message?.slice(0, 200));
  }

  const res = NextResponse.json({ success: true, countryCode: cfg.countryCode, currency, timezone, regional: cfg });
  res.cookies.set("sd_country", cfg.countryCode, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  res.cookies.set("sd_country_source", "manual", { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  return res;
}

export async function GET(req: NextRequest) {
  const session = await getSession().catch(() => null);
  let user: any = null;
  if (session) {
    user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { countryCode: true, currency: true, timezone: true, countrySource: true },
    }).catch(() => null);
  }
  const ctx = await resolveRegionalContext({
    headers: req.headers as any,
    cookies: req.cookies as any,
    userCountry: user?.countryCode || null,
    userCountrySource: user?.countrySource || null,
  });
  return NextResponse.json({ ok: true, userRegion: user, regional: ctx.regional, source: ctx.source });
}
