import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const items = await prisma.match.findMany({
    where: { isPublished: true, resultStatus: "WON", isArchived: false },
    orderBy: { matchDate: "desc" },
    take: 50,
  });
  return NextResponse.json({
    matches: items.map((m) => ({ ...m, odds: m.odds.toString() })),
  });
}
