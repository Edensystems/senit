import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { clearCountryEnabledCache } from "@/lib/geo/geo.service";
function requireAdmin(s: any) { if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 }); }
export async function PATCH(req: NextRequest, { params }: { params: { code: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  const body = await req.json().catch(() => ({}));
  const isEnabled = !!body.isEnabled;
  try {
    const row = await prisma.countryCurrency.update({ where: { countryCode: params.code.toUpperCase() }, data: { isEnabled } });
    clearCountryEnabledCache();
    console.info("[audit] country_currency_toggle admin=%s country=%s enabled=%s", session!.userId, params.code, isEnabled);
    return NextResponse.json({ success: true, country: row });
  } catch (e: any) {
    return NextResponse.json({ error: "Not found", code: "NOT_FOUND" }, { status: 404 });
  }
}
