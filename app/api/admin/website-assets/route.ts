import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSupportedImageUpload, MAX_WEBSITE_IMAGE_BYTES } from "@/lib/website-assets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 403;
    const message = error instanceof Error ? error.message : "Admin access required";
    return NextResponse.json({ error: message }, { status });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBSITE_IMAGE_BYTES + 65536) {
    return NextResponse.json({ error: "Image file is too large (maximum 2 MB)" }, { status: 413 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected a multipart image upload" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "Choose an image file to upload" }, { status: 400 });
  }
  if (file.size === 0) return NextResponse.json({ error: "Image file cannot be empty" }, { status: 400 });
  if (file.size > MAX_WEBSITE_IMAGE_BYTES) return NextResponse.json({ error: "Image file is too large (maximum 2 MB)" }, { status: 413 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isSupportedImageUpload(file.name, file.type, bytes)) {
    return NextResponse.json({ error: "Only valid JPEG, PNG, or WebP images are supported" }, { status: 415 });
  }

  const asset = await prisma.websiteAsset.create({
    data: { mimeType: file.type, data: Buffer.from(bytes) },
    select: { id: true },
  });
  return NextResponse.json({ url: `/api/website-assets/${asset.id}` }, { status: 201 });
}
