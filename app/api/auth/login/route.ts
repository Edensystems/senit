import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { setSessionCookie, verifyPassword } from "@/lib/auth";
import { normalizeKePhone } from "@/lib/phone";
import { rateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`login:${ip}`, 20, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Too many attempts" }, { status: 429 });

  const body = await req.json().catch(() => null);
  const identifier: string = body?.identifier || body?.email || body?.phoneNumber || "";
  const password: string = body?.password || "";
  if (!identifier || !password) return NextResponse.json({ error: "Email/phone and password required" }, { status: 400 });

  let where: any = {};
  if (identifier.includes("@")) where = { email: identifier.toLowerCase() };
  else {
    const n = normalizeKePhone(identifier) || identifier;
    where = { phoneNumber: n };
    // fallback try email as well
    const byEmail = await prisma.user.findUnique({ where: { email: identifier.toLowerCase() } });
    if (byEmail) where = { email: identifier.toLowerCase() };
  }

  const user = await prisma.user.findFirst({ where });
  if (!user || !user.isActive) return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });

  await setSessionCookie(user.id, user.role as any);
  return NextResponse.json({ id: user.id, role: user.role });
}
