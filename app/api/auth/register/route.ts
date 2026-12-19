import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { registerSchema } from "@/lib/validation";
import { normalizeInternationalPhone } from "@/lib/phone";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { resolveRegionalContext } from "@/lib/geo/geo.service";
import { getRegionalConfig } from "@/lib/geo/country-config";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rl = rateLimit(`register:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ success: false, error: "Too many attempts, try later", code: "RATE_LIMITED" }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Invalid request body", code: "INVALID_BODY" }, { status: 400 });
    }

    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: parsed.error.errors[0]?.message || "Invalid input", code: "VALIDATION_ERROR" }, { status: 400 });
    }

    const { firstName, lastName, email, phoneNumber, password, countryCode: bodyCountry, currency: bodyCurrency, timezone: bodyTimezone, termsVersion, acceptTerms } = parsed.data;

    if (acceptTerms !== true) {
      return NextResponse.json(
        { success: false, error: "You must accept the Terms and Conditions", code: "TERMS_NOT_ACCEPTED" },
        { status: 400 }
      );
    }

    // Resolve regional context (server-side) and validate any user-selected country
    const geoCtx = await resolveRegionalContext({
      headers: req.headers as any,
      cookies: req.cookies as any,
      ip,
    });

    if (bodyCountry && !getRegionalConfig(bodyCountry)) {
      return NextResponse.json({ success: false, error: "Unsupported country code", code: "INVALID_COUNTRY" }, { status: 400 });
    }
    const chosenConfig = (bodyCountry ? getRegionalConfig(bodyCountry) : null) || geoCtx.regional;
    const countrySource = bodyCountry ? "preference" : geoCtx.source;

    const normalizedPhone = normalizeInternationalPhone(phoneNumber, chosenConfig.countryCode);
    if (!normalizedPhone) {
      return NextResponse.json({ success: false, error: "Invalid phone number for selected region", code: "INVALID_PHONE" }, { status: 400 });
    }

    const emailLower = email.toLowerCase().trim();
    const phoneVariants = Array.from(new Set([normalizedPhone, normalizedPhone.replace(/^\+/, ""), `+${normalizedPhone.replace(/^\+/, "")}`]));

    // Duplicate check (case-insensitive for email via lower, phone via normalized variants)
    const existing = await prisma.user.findFirst({
      where: { OR: [{ email: emailLower }, { phoneNumber: { in: phoneVariants } }] },
    });
    if (existing) {
      const isEmailDup = existing.email.toLowerCase() === emailLower;
      return NextResponse.json(
        { success: false, error: "Account with this email or phone already exists", code: isEmailDup ? "EMAIL_EXISTS" : "PHONE_EXISTS" },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);

    let user;
    try {
      user = await prisma.user.create({
        data: {
          firstName,
          lastName,
          email: emailLower,
          phoneNumber: normalizedPhone,
          passwordHash,
          role: "USER",
          countryCode: chosenConfig.countryCode,
          currency: bodyCurrency || chosenConfig.currency,
          timezone: bodyTimezone || chosenConfig.timezone,
          countrySource,
        },
      });
    } catch (e: any) {
      // Race condition: unique violation between findFirst and create
      if (e?.code === "P2002") {
        const target = e?.meta?.target;
        const isEmail = Array.isArray(target) ? target.includes("email") : String(target || "").includes("email");
        return NextResponse.json(
          { success: false, error: "Account with this email or phone already exists", code: isEmail ? "EMAIL_EXISTS" : "PHONE_EXISTS" },
          { status: 409 }
        );
      }
      // DB connectivity / schema mismatch
      console.error("[register] prisma.create failed:", e?.code, e?.message?.slice(0, 500));
      return NextResponse.json({ success: false, error: "Unable to create account. Please try again.", code: "DB_ERROR" }, { status: 500 });
    }

    // Record auditable Terms acceptance (server-controlled version/date/source)
    try {
      await prisma.legalAcceptance.create({
        data: {
          userId: user.id,
          documentType: "TERMS_AND_CONDITIONS",
          documentVersion: termsVersion || process.env.NEXT_PUBLIC_TERMS_VERSION?.trim() || "1.0",
          effectiveDate: new Date(process.env.NEXT_PUBLIC_LEGAL_EFFECTIVE_DATE?.trim() || "2026-12-19"),
          source: "REGISTRATION",
          sessionReference: ip,
        },
      });
    } catch (e: any) {
      console.error("[register] legal acceptance record failed:", e?.message?.slice(0, 200));
    }

    // Session creation — if this fails, user still exists and can log in; don't orphan
    try {
      await setSessionCookie(user.id, user.role as any);
    } catch (e: any) {
      console.error("[register] setSessionCookie failed (SESSION_SECRET?):", e?.message?.slice(0, 300));
      // Still return success for the account, but indicate session issue — frontend will redirect to login
      const res = NextResponse.json(
        {
          success: true,
          message: "Account created successfully. Please log in.",
          user: { id: user.id, firstName: user.firstName, lastName: user.lastName, email: user.email, role: user.role, countryCode: user.countryCode, currency: user.currency, timezone: user.timezone },
          warning: "SESSION_NOT_SET",
        },
        { status: 201 }
      );
      res.cookies.set("sd_country", chosenConfig.countryCode, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
      return res;
    }

    const res = NextResponse.json(
      {
        success: true,
        message: "Account created successfully",
        user: { id: user.id, firstName: user.firstName, lastName: user.lastName, email: user.email, role: user.role, countryCode: user.countryCode, currency: user.currency, timezone: user.timezone },
      },
      { status: 201 }
    );
    res.cookies.set("sd_country", chosenConfig.countryCode, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    return res;
  } catch (e: any) {
    // Top-level: ensure JSON always, never empty body that causes frontend "Unexpected end of JSON input"
    console.error("[register] unhandled error:", e?.message?.slice(0, 800), e?.stack?.slice(0, 800));
    // Don't leak sensitive details
    const isPrismaConnect = e?.code === "P1001" || String(e?.message || "").includes("Can't reach database");
    if (isPrismaConnect) {
      return NextResponse.json({ success: false, error: "Database unavailable. Please try again in a moment.", code: "DB_UNAVAILABLE" }, { status: 500 });
    }
    return NextResponse.json({ success: false, error: "Internal server error. Please try again.", code: "INTERNAL_ERROR" }, { status: 500 });
  }
}
