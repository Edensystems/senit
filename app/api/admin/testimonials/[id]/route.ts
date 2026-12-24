import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import {
  deleteWebsiteContent,
  updateWebsiteContent,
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

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const denied = await authorize();
  if (denied) return denied;
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
  }
  try {
    const testimonial = await updateWebsiteContent("testimonials", params.id, input);
    if (!testimonial) return NextResponse.json({ error: "Testimonial not found" }, { status: 404 });
    return NextResponse.json({ testimonial });
  } catch (error) {
    return handleWriteError(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  const denied = await authorize();
  if (denied) return denied;
  try {
    await deleteWebsiteContent("testimonials", params.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleWriteError(error);
  }
}
