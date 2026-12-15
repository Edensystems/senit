import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  CURRENCY_METADATA,
  getAutoSyncEnabled,
  invalidateRateCache,
} from "@/lib/currency.service";
import { getCurrencyDisplayMeta, requireExchangeAdmin, validateRateInput } from "@/lib/exchange-rate-helpers";

export async function GET() {
  const auth = await requireExchangeAdmin();
  if (!auth.ok) return auth.response;

  try {
    const [allRates, autoSync, countries] = await Promise.all([
      prisma.exchangeRate.findMany({
        orderBy: [{ isActive: "desc" }, { retrievedAt: "desc" }],
        take: 100,
      }),
      getAutoSyncEnabled(),
      prisma.countryCurrency.findMany({ orderBy: { countryCode: "asc" } }).catch(() => []),
    ]);

    // Latest row per base->target pair (prefer active, then most recent)
    const pairMap = new Map<string, any>();
    for (const r of allRates) {
      const key = `${r.baseCurrency}->${r.targetCurrency}`;
      const existing = pairMap.get(key);
      if (!existing) {
        pairMap.set(key, r);
      } else if (!existing.isActive && r.isActive) {
        pairMap.set(key, r);
      }
    }

    const rates = Array.from(pairMap.values()).map((r) => {
      const meta = getCurrencyDisplayMeta(r.targetCurrency);
      const dbCountry = countries.find((c) => c.currencyCode === r.targetCurrency);
      return {
        id: r.id,
        baseCurrency: r.baseCurrency,
        targetCurrency: r.targetCurrency,
        rate: r.rate.toString(),
        source: r.source,
        provider: r.provider,
        effectiveAt: r.effectiveAt,
        retrievedAt: r.retrievedAt,
        expiresAt: r.expiresAt,
        isActive: r.isActive,
        description: r.description,
        updatedBy: r.updatedBy,
        country: dbCountry?.countryName || meta.country || r.targetCurrency,
        currencySymbol: dbCountry?.currencySymbol || meta.symbol,
        currencyName: dbCountry?.currencyName || meta.name,
      };
    });

    const lastUpdate = rates.reduce<Date | null>((acc, r) => {
      const d = r.retrievedAt ? new Date(r.retrievedAt) : null;
      if (!d) return acc;
      return !acc || d > acc ? d : acc;
    }, null);

    const activeCount = rates.filter((r) => r.isActive).length;

    return NextResponse.json({
      success: true,
      baseCurrency: "KES",
      supportedCurrencies: Object.keys(CURRENCY_METADATA).length,
      configuredRates: activeCount,
      lastUpdate,
      autoSync,
      rates,
      currencies: Object.entries(CURRENCY_METADATA).map(([code, m]) => ({
        code,
        symbol: m.symbol,
        name: m.name,
        country: m.country || code,
      })),
    });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message?.slice(0, 300) || "Failed to load exchange rates", code: "DB_ERROR" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireExchangeAdmin();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ success: false, error: "Invalid request body", code: "INVALID_BODY" }, { status: 400 });
  }

  const v = validateRateInput({
    baseCurrency: body.baseCurrency || "KES",
    targetCurrency: body.targetCurrency,
    rate: body.rate,
    effectiveAt: body.effectiveAt,
    source: body.source || "MANUAL",
  });
  if (!v.ok) {
    return NextResponse.json({ success: false, error: v.error, code: "VALIDATION_ERROR" }, { status: 400 });
  }

  const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 500) : null;
  const effectiveDay = v.effectiveAt.toISOString().slice(0, 10);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existingActive = await tx.exchangeRate.findFirst({
        where: { baseCurrency: v.base, targetCurrency: v.target, isActive: true },
        orderBy: { retrievedAt: "desc" },
      });

      // Duplicate submission protection: same pair, same effective date, same rate, already active
      if (
        isActive &&
        existingActive &&
        existingActive.rate.toString() === v.rate.toString() &&
        existingActive.source === v.source &&
        (existingActive.effectiveAt ? existingActive.effectiveAt.toISOString().slice(0, 10) : existingActive.retrievedAt.toISOString().slice(0, 10)) === effectiveDay
      ) {
        throw Object.assign(new Error(`Duplicate active rate for ${v.base}→${v.target} on ${effectiveDay}`), { status: 409, code: "DUPLICATE_RATE" });
      }

      // Deactivate prior active rates for this currency pair while keeping historical records
      if (isActive) {
        await tx.exchangeRate.updateMany({
          where: { baseCurrency: v.base, targetCurrency: v.target, isActive: true },
          data: { isActive: false, expiresAt: new Date() },
        });
      }

      const now = new Date();
      const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 365); // 365d for explicit admin rate
      const created = await tx.exchangeRate.create({
        data: {
          baseCurrency: v.base,
          targetCurrency: v.target,
          rate: v.rate.toString() as any,
          source: v.source,
          provider: v.source === "MANUAL" ? "manual" : "exchangerate.host",
          effectiveAt: v.effectiveAt,
          retrievedAt: now,
          expiresAt,
          isActive,
          description,
          updatedBy: auth.session.userId,
        },
      });

      await tx.exchangeRateHistory.create({
        data: {
          exchangeRateId: created.id,
          baseCurrency: v.base,
          targetCurrency: v.target,
          previousRate: existingActive ? existingActive.rate : null,
          newRate: v.rate.toString() as any,
          source: v.source,
          provider: created.provider,
          updatedBy: auth.session.userId,
          description: description || `${v.source} exchange rate update`,
        },
      });

      return created;
    });

    invalidateRateCache(v.base, v.target);
    console.info("[audit] exchange_rate_set admin=%s pair=%s->%s rate=%s source=%s", auth.session.userId, v.base, v.target, v.rate.toString(), v.source);

    return NextResponse.json(
      {
        success: true,
        rate: { ...result, rate: result.rate.toString() },
      },
      { status: 201 }
    );
  } catch (e: any) {
    if (e?.status === 409) {
      return NextResponse.json({ success: false, error: e.message, code: e.code || "DUPLICATE_RATE" }, { status: 409 });
    }
    return NextResponse.json({ success: false, error: e?.message?.slice(0, 300) || "Failed to save exchange rate", code: "DB_ERROR" }, { status: 500 });
  }
}
