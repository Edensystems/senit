import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { invalidateRateCache } from "@/lib/currency.service";
import { requireExchangeAdmin, validateRateInput } from "@/lib/exchange-rate-helpers";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireExchangeAdmin();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ success: false, error: "Invalid request body", code: "INVALID_BODY" }, { status: 400 });
  }

  const existing = await prisma.exchangeRate.findUnique({ where: { id: params.id } });
  if (!existing) {
    return NextResponse.json({ success: false, error: "Exchange rate not found", code: "NOT_FOUND" }, { status: 404 });
  }

  let nextRateStr = existing.rate.toString();
  if (body.rate !== undefined) {
    const v = validateRateInput({
      baseCurrency: existing.baseCurrency,
      targetCurrency: existing.targetCurrency,
      rate: body.rate,
      effectiveAt: body.effectiveAt || existing.effectiveAt,
      source: body.source || existing.source,
    });
    if (!v.ok) {
      return NextResponse.json({ success: false, error: v.error, code: "VALIDATION_ERROR" }, { status: 400 });
    }
    nextRateStr = v.rate.toString();
  }

  const nextSource =
    body.source === "MANUAL" || body.source === "AUTOMATIC" ? body.source : existing.source;
  const nextIsActive = body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive;
  const nextDescription =
    typeof body.description === "string" ? body.description.trim().slice(0, 500) : existing.description;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      if (nextIsActive) {
        await tx.exchangeRate.updateMany({
          where: {
            baseCurrency: existing.baseCurrency,
            targetCurrency: existing.targetCurrency,
            isActive: true,
            id: { not: existing.id },
          },
          data: { isActive: false },
        });
      }

      const row = await tx.exchangeRate.update({
        where: { id: existing.id },
        data: {
          rate: nextRateStr as any,
          source: nextSource,
          provider: nextSource === "MANUAL" ? "manual" : existing.provider,
          isActive: nextIsActive,
          description: nextDescription,
          updatedBy: auth.session.userId,
          expiresAt: nextIsActive
            ? new Date(Math.max(existing.expiresAt.getTime(), Date.now() + 1000 * 60 * 60 * 24 * 30))
            : existing.expiresAt,
        },
      });

      await tx.exchangeRateHistory.create({
        data: {
          exchangeRateId: row.id,
          baseCurrency: row.baseCurrency,
          targetCurrency: row.targetCurrency,
          previousRate: existing.rate,
          newRate: nextRateStr as any,
          source: nextSource,
          provider: row.provider,
          updatedBy: auth.session.userId,
          description:
            nextDescription ||
            `Updated status=${nextIsActive ? "active" : "inactive"}, source=${nextSource}`,
        },
      });

      return row;
    });

    invalidateRateCache(existing.baseCurrency, existing.targetCurrency);
    console.info(
      "[audit] exchange_rate_patch admin=%s id=%s pair=%s->%s rate=%s source=%s active=%s",
      auth.session.userId,
      existing.id,
      existing.baseCurrency,
      existing.targetCurrency,
      nextRateStr,
      nextSource,
      nextIsActive
    );

    return NextResponse.json({ success: true, rate: { ...updated, rate: updated.rate.toString() } });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message?.slice(0, 300) || "Update failed", code: "DB_ERROR" }, { status: 500 });
  }
}
