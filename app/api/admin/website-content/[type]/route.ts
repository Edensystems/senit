import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import {
  createWebsiteContent,
  listAdminWebsiteContent,
  parseWebsiteContentType,
  WebsiteContentInputError,
} from "@/lib/website-content";

export const dynamic = "force-dynamic";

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
  throw error;
}

export async function GET(_request: NextRequest, { params }: { params: { type: string } }) {
  const denied = await authorize();
  if (denied) return denied;
  const type = parseWebsiteContentType(params.type);
  if (!type) return NextResponse.json({ error: "Unknown website content type" }, { status: 404 });

  const items = await listAdminWebsiteContent(type);
  return NextResponse.json({ items });
}

export async function POST(request: NextRequest, { params }: { params: { type: string } }) {
  const denied = await authorize();
  if (denied) return denied;
  const type = parseWebsiteContentType(params.type);
  if (!type) return NextResponse.json({ error: "Unknown website content type" }, { status: 404 });

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
  }

  try {
    const item = await createWebsiteContent(type, input);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return handleWriteError(error);
  }
}
