import { NextResponse } from "next/server";
import { getPublicTestimonials } from "@/lib/website-content";

export const dynamic = "force-dynamic";

export async function GET() {
  const items = await getPublicTestimonials();
  return NextResponse.json({ testimonials: items });
}
