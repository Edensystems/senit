import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";

const requestSchema = z.object({
  type: z.enum(["ACCESS", "CORRECTION", "DELETION", "WITHDRAW_MARKETING", "OBJECTION", "PORTABILITY"]),
  details: z.string().trim().max(2000).optional(),
});

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const ip = getClientIp(req);
  const rl = rateLimit(`privacy_request:${session.userId}:${ip}`, 5, 60 * 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const body = await req.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors[0]?.message || "Invalid request" }, { status: 400 });
  }

  await prisma.privacyRequest.create({
    data: {
      userId: session.userId,
      type: parsed.data.type,
      details: parsed.data.details || null,
      status: "PENDING",
    },
  });

  console.info("[audit] privacy_request user=%s type=%s", session.userId, parsed.data.type);
  return NextResponse.json({ success: true, message: "Privacy request received. Our team will respond according to applicable law." }, { status: 201 });
}
