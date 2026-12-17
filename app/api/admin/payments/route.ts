import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function requireAdmin(s: any) { if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 }); }

export async function GET(req: NextRequest) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }

  const status = req.nextUrl.searchParams.get("status");
  const provider = req.nextUrl.searchParams.get("provider");
  const country = req.nextUrl.searchParams.get("country");
  const currency = req.nextUrl.searchParams.get("currency");
  const q = req.nextUrl.searchParams.get("q");
  const userQ = req.nextUrl.searchParams.get("user");
  const from = req.nextUrl.searchParams.get("from");
  const to = req.nextUrl.searchParams.get("to");

  const where: any = {};
  if (status) where.status = status;
  if (provider && (provider === "KORA" || provider === "PAYSTACK")) where.provider = provider;
  if (country) where.countryCode = country.toUpperCase();
  if (currency) where.currency = currency.toUpperCase();
  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(from);
    if (to) where.createdAt.lte = new Date(to);
  }
  // Search: reference OR user email/phone
  if (q || userQ) {
    const term = (q || userQ || "").trim();
    if (term) {
      where.OR = [
        { reference: { contains: term, mode: "insensitive" } },
        { providerReference: { contains: term, mode: "insensitive" } },
        { user: { email: { contains: term, mode: "insensitive" } } },
        { user: { phoneNumber: { contains: term, mode: "insensitive" } } },
      ];
    }
  }

  try {
    const payments = await prisma.payment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        user: { select: { email: true, phoneNumber: true, firstName: true, lastName: true } },
        plan: { select: { name: true, code: true } },
        subscription: { select: { id: true, status: true, startsAt: true, expiresAt: true } },
      },
    });

    // Fetch webhook events for these references (if table exists)
    let webhookMap: Record<string, any[]> = {};
    try {
      const refs = payments.map((p) => p.reference);
      if (refs.length > 0) {
        const events = await prisma.paymentWebhookEvent.findMany({ where: { paymentReference: { in: refs } }, orderBy: { receivedAt: "desc" } });
        for (const e of events) {
          (webhookMap[e.paymentReference] ||= []).push(e);
        }
      }
    } catch (e: any) {
      // Table may not exist if migration not yet applied — ignore
      if (!String(e?.message || "").includes("payment_webhook_events")) console.warn("[admin/payments] webhook fetch error:", e?.message?.slice(0, 200));
    }

    return NextResponse.json({
      payments: payments.map((p: any) => ({
        ...p,
        amount: p.amount.toString(),
        webhookEvents: webhookMap[p.reference] || [],
      })),
    });
  } catch (e: any) {
    console.error("[admin/payments] DB error:", e?.message);
    return NextResponse.json({ error: "Failed to load payments", code: "DB_ERROR" }, { status: 500 });
  }
}
