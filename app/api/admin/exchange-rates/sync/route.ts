import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  fetchExternalExchangeRate,
  getAutoSyncEnabled,
  invalidateRateCache,
  setAutoSyncEnabled,
} from "@/lib/currency.service";
import { requireExchangeAdmin } from "@/lib/exchange-rate-helpers";

const DEFAULT_TARGETS = ["NGN", "GHS", "ZAR", "TZS", "EGP", "XAF", "XOF", "USD"];

export async function POST(req: NextRequest) {
  const auth = await requireExchangeAdmin();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => ({}));

  if (typeof body?.autoSync === "boolean") {
    await setAutoSyncEnabled(body.autoSync);
    console.info("[audit] exchange_rates_autosync_toggle admin=%s enabled=%s", auth.session.userId, body.autoSync);
    if (body.runSync === false) {
      return NextResponse.json({ success: true, autoSync: body.autoSync, synced: [] });
    }
  }

  const autoSync = await getAutoSyncEnabled();
  const targets: string[] = Array.isArray(body?.targets) && body.targets.length
    ? body.targets.map((t: any) => String(t).trim().toUpperCase())
    : DEFAULT_TARGETS;

  const results: any[] = [];
  for (const target of targets) {
    if (!target || target === "KES") continue;
    try {
      // M5: Never overwrite active MANUAL rates during automatic synchronization
      const existingManual = await prisma.exchangeRate.findFirst({
        where: { baseCurrency: "KES", targetCurrency: target, isActive: true, source: "MANUAL" },
        orderBy: { retrievedAt: "desc" },
      });
      if (existingManual) {
        results.push({ target, status: "skipped_manual", rate: existingManual.rate.toString() });
        continue;
      }

      const fetched = await fetchExternalExchangeRate("KES", target);
      if (!fetched) {
        results.push({ target, status: "provider_unavailable" });
        continue;
      }

      const previousAuto = await prisma.exchangeRate.findFirst({
        where: { baseCurrency: "KES", targetCurrency: target, isActive: true, source: "AUTOMATIC" },
        orderBy: { retrievedAt: "desc" },
      });

      const created = await prisma.$transaction(async (tx) => {
        if (previousAuto) {
          await tx.exchangeRate.updateMany({
            where: { baseCurrency: "KES", targetCurrency: target, isActive: true, source: "AUTOMATIC" },
            data: { isActive: false, expiresAt: new Date() },
          });
        }
        const row = await tx.exchangeRate.create({
          data: {
            baseCurrency: "KES",
            targetCurrency: target,
            rate: fetched.rate.toString() as any,
            source: "AUTOMATIC",
            provider: fetched.provider,
            effectiveAt: fetched.retrievedAt,
            retrievedAt: fetched.retrievedAt,
            expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 6),
            isActive: true,
            updatedBy: auth.session.userId,
            description: "Automatic provider synchronization",
          },
        });
        await tx.exchangeRateHistory.create({
          data: {
            exchangeRateId: row.id,
            baseCurrency: "KES",
            targetCurrency: target,
            previousRate: previousAuto ? previousAuto.rate : null,
            newRate: fetched.rate.toString() as any,
            source: "AUTOMATIC",
            provider: fetched.provider,
            updatedBy: auth.session.userId,
            description: "Automatic provider synchronization",
          },
        });
        return row;
      });

      invalidateRateCache("KES", target);
      results.push({ target, status: "synced", rate: created.rate.toString(), provider: fetched.provider });
    } catch (e: any) {
      results.push({ target, status: "error", error: e?.message?.slice(0, 150) });
    }
  }

  console.info("[audit] exchange_rates_sync admin=%s count=%s", auth.session.userId, results.length);
  return NextResponse.json({ success: true, autoSync, synced: results });
}
