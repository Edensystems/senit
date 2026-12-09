import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { registerSchema } from "@/lib/validation";
import { normalizeKePhone } from "@/lib/phone";
import { rateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`register:${ip}`, 10, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Too many attempts, try later" }, { status: 429 });

  const body = await req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0]?.message || "Invalid input" }, { status: 400 });

  const { firstName, lastName, email, phoneNumber, password } = parsed.data;
  const normalizedPhone = normalizeKePhone(phoneNumber);
  if (!normalizedPhone) return NextResponse.json({ error: "Invalid Kenyan phone number" }, { status: 400 });

  const existing = await prisma.user.findFirst({ where: { OR: [{ email }, { phoneNumber: normalizedPhone }] } });
  if (existing) return NextResponse.json({ error: "Account with this email or phone already exists" }, { status: 409 });

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: { firstName, lastName, email: email.toLowerCase(), phoneNumber: normalizedPhone, passwordHash, role: "USER" },
  });

  await setSessionCookie(user.id, user.role as any);

  return NextResponse.json({ id: user.id, email: user.email });
}
