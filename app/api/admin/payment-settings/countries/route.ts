import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { listCountryPaymentConfigs } from "@/lib/payments/country-config.service";

function assertAdmin(s: any) {
  if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 });
}

export async function GET() {
  const session = await getSession();
  try {
    assertAdmin(session);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: e.status || 403 });
  }

  const countries = await listCountryPaymentConfigs();
  return NextResponse.json({ success: true, countries });
}
