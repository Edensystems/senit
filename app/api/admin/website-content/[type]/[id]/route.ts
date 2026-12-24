import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import {
  deleteWebsiteContent,
  parseWebsiteContentType,
  updateWebsiteContent,
  WebsiteContentInputError,
} from "@/lib/website-content";

export const dynamic = "force-dynamic";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
  if (error instanceof WebsiteContentInputError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return NextResponse.json({ error: "A record with that name already exists" }, { status: 409 });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    return NextResponse.json({ error: "Website content record not found" }, { status: 404 });
  }
  throw error;
}

export async function PATCH(request: NextRequest, { params }: { params: { type: string; id: string } }) {
  const denied = await authorize();
  if (denied) return denied;
  const type = parseWebsiteContentType(params.type);
  if (!type) return NextResponse.json({ error: "Unknown website content type" }, { status: 404 });
  if (!UUID_PATTERN.test(params.id)) return NextResponse.json({ error: "Website content record not found" }, { status: 404 });

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
  }

  try {
    const item = await updateWebsiteContent(type, params.id, input);
    if (!item) return NextResponse.json({ error: "Website content record not found" }, { status: 404 });
    return NextResponse.json({ item });
  } catch (error) {
    return handleWriteError(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: { type: string; id: string } }) {
  const denied = await authorize();
  if (denied) return denied;
  const type = parseWebsiteContentType(params.type);
  if (!type) return NextResponse.json({ error: "Unknown website content type" }, { status: 404 });
  if (!UUID_PATTERN.test(params.id)) return NextResponse.json({ error: "Website content record not found" }, { status: 404 });

  try {
    await deleteWebsiteContent(type, params.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleWriteError(error);
  }
}
