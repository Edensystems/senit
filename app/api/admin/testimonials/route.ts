import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import {
  createWebsiteContent,
  listAdminWebsiteContent,
  WebsiteContentInputError,
} from "@/lib/website-content";

async function authorize() {
  try {
    await requireAdmin();
    return null;
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 403;
    return NextResponse.json({ error: "Admin access required" }, { status });
  }
}

function handleWriteError(error: unknown) {
  if (error instanceof WebsiteContentInputError) return NextResponse.json({ error: error.message }, { status: 400 });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    return NextResponse.json({ error: "Testimonial not found" }, { status: 404 });
  }
  throw error;
}

export async function GET() {
  const denied = await authorize();
  if (denied) return denied;
  const testimonials = await listAdminWebsiteContent("testimonials");
  return NextResponse.json({ testimonials });
}

export async function POST(request: NextRequest) {
  const denied = await authorize();
  if (denied) return denied;
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
  }
  try {
    const testimonial = await createWebsiteContent("testimonials", input);
    return NextResponse.json({ testimonial }, { status: 201 });
  } catch (error) {
    return handleWriteError(error);
  }
}
