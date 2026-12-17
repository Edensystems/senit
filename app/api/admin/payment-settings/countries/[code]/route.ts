import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { getCountryPaymentConfig, updateCountryPaymentConfig } from "@/lib/payments/country-config.service";

function assertAdmin(s: any) {
  if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 });
}

const patchSchema = z.object({
  koraEnabled: z.boolean().optional(),
  paystackEnabled: z.boolean().optional(),
  defaultProvider: z.enum(["KORA", "PAYSTACK"]).nullable().optional(),
  koraChannels: z.array(z.string().trim().min(1)).optional(),
  paystackChannels: z.array(z.string().trim().min(1)).optional(),
  supportedCurrencies: z.array(z.string().trim().length(3)).optional(),
  restrictions: z.record(z.unknown()).nullable().optional(),
  confirmDisableAll: z.boolean().optional(),
});

export async function GET(_req: NextRequest, { params }: { params: { code: string } }) {
  const session = await getSession();
  try {
    assertAdmin(session);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: e.status || 403 });
  }

  const cfg = await getCountryPaymentConfig(params.code);
  if (!cfg) return NextResponse.json({ error: "Country not found", code: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ success: true, config: cfg });
}

export async function PATCH(req: NextRequest, { params }: { params: { code: string } }) {
  const session = await getSession();
  try {
    assertAdmin(session);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: e.status || 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.errors[0]?.message || "Invalid payload", code: "VALIDATION_ERROR" },
      { status: 400 }
    );
  }

  const result = await updateCountryPaymentConfig(params.code, parsed.data, session!.userId);
  if (!result.ok) {
    const status = result.code === "CONFIRM_DISABLE_LAST_GATEWAY" ? 409 : 400;
    return NextResponse.json({ success: false, error: result.error, code: result.code }, { status });
  }

  return NextResponse.json({ success: true, config: result.config });
}
