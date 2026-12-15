import { NextRequest, NextResponse } from "next/server";
import Decimal from "decimal.js";
import { prisma } from "@/lib/prisma";
import { COUNTRY_CURRENCIES } from "@/lib/country";
import {
  CURRENCY_METADATA,
  convertPrice,
  getExchangeRate,
  getLocalizedPlanPrice,
  isSupportedCurrencyCode,
  roundCurrency,
} from "@/lib/currency.service";
import { requireExchangeAdmin } from "@/lib/exchange-rate-helpers";

export async function GET(req: NextRequest) {
  const auth = await requireExchangeAdmin();
  if (!auth.ok) return auth.response;

  const base = (req.nextUrl.searchParams.get("base") || "KES").trim().toUpperCase();
  const target = (req.nextUrl.searchParams.get("target") || "NGN").trim().toUpperCase();
  const rateParam = req.nextUrl.searchParams.get("rate");
  const modeParam = (req.nextUrl.searchParams.get("source") || "MANUAL").trim().toUpperCase();

  if (!isSupportedCurrencyCode(base) || !isSupportedCurrencyCode(target)) {
    return NextResponse.json({ success: false, error: "Unsupported base or target currency", code: "VALIDATION_ERROR" }, { status: 400 });
  }
  if (base === target) {
    return NextResponse.json({ success: false, error: "Base and target currencies must differ", code: "VALIDATION_ERROR" }, { status: 400 });
  }

  let proposedRate: Decimal | null = null;
  let rateSourceLabel: "manual_rate" | "auto_rate" = modeParam === "AUTOMATIC" ? "auto_rate" : "manual_rate";

  if (rateParam != null && rateParam.trim() !== "") {
    if (!/^-?\d+(\.\d+)?$/.test(rateParam.trim())) {
      return NextResponse.json({ success: false, error: "Invalid rate decimal", code: "VALIDATION_ERROR" }, { status: 400 });
    }
    const dec = new Decimal(rateParam.trim());
    if (!dec.isFinite() || dec.lte(0)) {
      return NextResponse.json({ success: false, error: "Exchange rate must be positive", code: "VALIDATION_ERROR" }, { status: 400 });
    }
    proposedRate = dec;
  } else {
    const existingFx = await getExchangeRate(base, target);
    if (existingFx) {
      proposedRate = existingFx.rate;
      rateSourceLabel = existingFx.source === "AUTOMATIC" ? "auto_rate" : "manual_rate";
    }
  }

  try {
    const plans = await prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: "asc" },
    });

    const countryForTarget =
      Object.values(COUNTRY_CURRENCIES).find((c) => c.currency === target)?.code || null;

    const overrides = await prisma.regionalPlanPrice.findMany({
      where: { currencyCode: target, isActive: true },
    });
    const overrideByPlan = new Map(overrides.map((o) => [o.planId, o]));

    let materialWarning = false;
    const previewPlans = await Promise.all(
      plans.map(async (p) => {
        const basePrice = new Decimal(p.price.toString());
        const override = overrideByPlan.get(p.id);
        const currentLoc = countryForTarget
          ? await getLocalizedPlanPrice({ id: p.id, price: p.price.toString(), currency: p.currency || "KES" }, countryForTarget)
          : null;
        const currentLocalizedPrice = currentLoc ? currentLoc.amount.toString() : null;

        if (override) {
          return {
            id: p.id,
            name: p.name,
            code: p.code,
            basePrice: basePrice.toString(),
            baseCurrency: p.currency || base,
            localizedPrice: override.localizedPrice.toString(),
            currentLocalizedPrice: override.localizedPrice.toString(),
            targetCurrency: target,
            targetSymbol: CURRENCY_METADATA[target]?.symbol || target,
            source: "manual_regional" as const,
            isManualOverride: true,
            deltaPercent: 0,
          };
        }

        if (proposedRate) {
          const localized = roundCurrency(convertPrice(basePrice, proposedRate), target);
          let deltaPercent = 0;
          if (currentLoc && currentLoc.currency === target && currentLoc.amount.gt(0)) {
            deltaPercent = Number(
              localized.minus(currentLoc.amount).div(currentLoc.amount).mul(100).toDecimalPlaces(2).toString()
            );
            if (Math.abs(deltaPercent) >= 5) materialWarning = true;
          } else {
            materialWarning = true;
          }
          return {
            id: p.id,
            name: p.name,
            code: p.code,
            basePrice: basePrice.toString(),
            baseCurrency: p.currency || base,
            localizedPrice: localized.toString(),
            currentLocalizedPrice,
            targetCurrency: target,
            targetSymbol: CURRENCY_METADATA[target]?.symbol || target,
            source: rateSourceLabel,
            isManualOverride: false,
            deltaPercent,
          };
        }

        return {
          id: p.id,
          name: p.name,
          code: p.code,
          basePrice: basePrice.toString(),
          baseCurrency: p.currency || base,
          localizedPrice: basePrice.toString(),
          currentLocalizedPrice,
          targetCurrency: p.currency || base,
          targetSymbol: CURRENCY_METADATA[p.currency || base]?.symbol || base,
          source: "fallback" as const,
          isManualOverride: false,
          deltaPercent: 0,
        };
      })
    );

    return NextResponse.json({
      success: true,
      base,
      target,
      targetSymbol: CURRENCY_METADATA[target]?.symbol || target,
      rate: proposedRate ? proposedRate.toString() : null,
      materialWarning,
      plans: previewPlans,
    });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message?.slice(0, 300) || "Preview failed", code: "DB_ERROR" }, { status: 500 });
  }
}
