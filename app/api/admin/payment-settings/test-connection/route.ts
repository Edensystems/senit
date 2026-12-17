import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getProviderAdapter } from "@/lib/payments/orchestrator";

function assertAdmin(s: any) {
  if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  try {
    assertAdmin(session);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: e.status || 403 });
  }

  const body = await req.json().catch(() => ({}));
  const provider = String(body?.provider || "PAYSTACK").toUpperCase();
  if (provider !== "KORA" && provider !== "PAYSTACK") {
    return NextResponse.json({ success: false, error: "Invalid provider" }, { status: 400 });
  }

  const adapter = getProviderAdapter(provider);
  const res = await adapter.testConnection();
  return NextResponse.json({ success: res.ok, provider, ...res }, { status: res.ok ? 200 : 502 });
}
